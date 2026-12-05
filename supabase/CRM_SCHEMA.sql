-- CRM FLUXA — Schema completo e endurecido para Supabase/Postgres 15+
-- Aplicar no SQL Editor do Supabase como administrador.
-- Entidades CRM e integração: organizations, customers, service_orders,
-- interactions e whatsapp_instances (privada, somente backend).

create extension if not exists "pgcrypto";

-- ORGANIZATIONS
create table if not exists public.organizations (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  created_at timestamptz not null default now()
);

-- CUSTOMERS
create table if not exists public.customers (
  id uuid primary key default gen_random_uuid(),
  org_id uuid not null references public.organizations(id) on delete cascade,
  name text not null,
  phone text not null,
  email text,
  document text,
  tags text[] not null default '{}',
  source text,
  notes text,
  pipeline_stage text not null default 'new'
    check (pipeline_stage in ('new', 'active', 'waiting', 'closed')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint customers_phone_e164_check check (phone ~ '^[+][1-9][0-9]{7,14}$'),
  constraint customers_org_id_id_key unique (org_id, id)
);
alter table public.customers
  add column if not exists pipeline_stage text not null default 'new';
do $$ begin
  if not exists (
    select 1 from pg_constraint
    where conrelid = 'public.customers'::regclass
      and conname = 'customers_pipeline_stage_check'
  ) then
    alter table public.customers
      add constraint customers_pipeline_stage_check
      check (pipeline_stage in ('new', 'active', 'waiting', 'closed'));
  end if;
end $$;
create index if not exists idx_customers_org on public.customers (org_id);
create index if not exists idx_customers_phone on public.customers (org_id, phone);
create index if not exists idx_customers_tags on public.customers using gin (tags);
create index if not exists idx_customers_org_pipeline_stage
  on public.customers (org_id, pipeline_stage);
do $$
begin
  if exists (
    select 1 from public.customers
    group by org_id, phone
    having count(*) > 1
  ) then
    raise exception 'Há telefones duplicados em customers por organização. Resolva-os antes de criar a restrição da integração WhatsApp.';
  end if;
end $$;
create unique index if not exists customers_org_phone_unique
  on public.customers (org_id, phone);

-- Mantém compatibilidade de atualização caso customers já exista pelo schema inicial.
do $$ begin
  if not exists (
    select 1 from pg_constraint
    where conrelid = 'public.customers'::regclass
      and conname = 'customers_org_id_id_key'
  ) then
    alter table public.customers
      add constraint customers_org_id_id_key unique (org_id, id);
  end if;
  if not exists (
    select 1 from pg_constraint
    where conrelid = 'public.customers'::regclass
      and conname = 'customers_phone_e164_check'
  ) then
    alter table public.customers
      add constraint customers_phone_e164_check
      check (phone ~ '^[+][1-9][0-9]{7,14}$') not valid;
  end if;
end $$;

-- ORDENS DE SERVIÇO (mínima, integrada por customer_id)
create table if not exists public.service_orders (
  id uuid primary key default gen_random_uuid(),
  org_id uuid not null references public.organizations(id) on delete cascade,
  customer_id uuid not null references public.customers(id) on delete cascade,
  status text not null default 'open',
  total numeric(12,2) not null default 0,
  description text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- CORE CRM TASKS
create table if not exists public.tasks (
  id uuid primary key default gen_random_uuid(),
  org_id uuid not null references public.organizations(id) on delete cascade,
  customer_id uuid,
  title text not null check (length(trim(title)) between 1 and 180),
  description text,
  status text not null default 'open' check (status in ('open', 'completed', 'canceled')),
  priority text not null default 'normal' check (priority in ('low', 'normal', 'high')),
  due_at timestamptz,
  created_by uuid references auth.users(id),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint tasks_org_id_id_key unique (org_id, id),
  constraint tasks_org_customer_fkey foreign key (org_id, customer_id)
    references public.customers (org_id, id) on delete cascade
);
create index if not exists idx_tasks_org_status_due on public.tasks (org_id, status, due_at);
create index if not exists idx_tasks_customer_due on public.tasks (org_id, customer_id, due_at);
create index if not exists idx_os_org on public.service_orders (org_id);
create index if not exists idx_os_customer on public.service_orders (customer_id);

do $$ begin
  if not exists (
    select 1 from pg_constraint
    where conrelid = 'public.service_orders'::regclass
      and conname = 'service_orders_org_customer_fkey'
  ) then
    alter table public.service_orders
      add constraint service_orders_org_customer_fkey
      foreign key (org_id, customer_id)
      references public.customers (org_id, id) on delete cascade;
  end if;
end $$;

-- INTERACTIONS (timeline)
do $$ begin
  create type public.interaction_type as enum
    ('whatsapp','call','email','note','os_created','os_completed');
exception when duplicate_object then null; end $$;

create table if not exists public.interactions (
  id uuid primary key default gen_random_uuid(),
  org_id uuid not null references public.organizations(id) on delete cascade,
  customer_id uuid not null references public.customers(id) on delete cascade,
  type public.interaction_type not null,
  content text,
  author_id uuid references auth.users(id),
  metadata jsonb not null default '{}',
  created_at timestamptz not null default now()
);
create index if not exists idx_interactions_customer
  on public.interactions (customer_id, created_at desc);
create unique index if not exists interactions_whatsapp_baileys_message_unique
  on public.interactions (org_id, (metadata ->> 'baileys_message_id'))
  where type = 'whatsapp' and metadata ? 'baileys_message_id';

do $$ begin
  if not exists (
    select 1 from pg_constraint
    where conrelid = 'public.interactions'::regclass
      and conname = 'interactions_org_customer_fkey'
  ) then
    alter table public.interactions
      add constraint interactions_org_customer_fkey
      foreign key (org_id, customer_id)
      references public.customers (org_id, id) on delete cascade;
  end if;
end $$;

-- INSTÂNCIAS WHATSAPP — segredo de webhook privado, sem acesso direto do browser.
create table if not exists public.whatsapp_instances (
  id uuid primary key default gen_random_uuid(),
  org_id uuid not null references public.organizations(id) on delete cascade,
  instance_name text not null,
  status text not null default 'disconnected'
    check (status in ('disconnected', 'connecting', 'connected', 'error')),
  qr_code_base64 text,
  connected_at timestamptz,
  webhook_secret text not null default encode(gen_random_bytes(32), 'hex')
);
create unique index if not exists whatsapp_instances_org_unique
  on public.whatsapp_instances (org_id);
create unique index if not exists whatsapp_instances_instance_name_unique
  on public.whatsapp_instances (instance_name);

-- VIEW: LTV sempre lido do banco e respeitando RLS do usuário chamador.
create or replace view public.customer_ltv
with (security_invoker = true) as
select
  c.id as customer_id,
  c.org_id,
  coalesce(sum(os.total) filter (where os.status = 'completed'), 0) as lifetime_value,
  count(os.id) filter (where os.status = 'completed') as completed_os,
  coalesce(avg(os.total) filter (where os.status = 'completed'), 0) as avg_ticket,
  (
    select max(i.created_at)
    from public.interactions i
    where i.customer_id = c.id and i.org_id = c.org_id
  ) as last_interaction_at
from public.customers c
left join public.service_orders os
  on os.customer_id = c.id and os.org_id = c.org_id
group by c.id, c.org_id;

-- TRIGGER: registra OS na timeline automaticamente.
create or replace function public.log_os_interaction()
returns trigger
language plpgsql
set search_path = public, pg_temp
as $$
begin
  if tg_op = 'INSERT' then
    insert into public.interactions (org_id, customer_id, type, content, metadata)
    values (
      new.org_id,
      new.customer_id,
      'os_created',
      'OS #' || left(new.id::text, 8) || ' criada',
      jsonb_build_object('os_id', new.id)
    );
  elsif tg_op = 'UPDATE'
    and new.status = 'completed'
    and old.status is distinct from 'completed' then
    insert into public.interactions (org_id, customer_id, type, content, metadata)
    values (
      new.org_id,
      new.customer_id,
      'os_completed',
      'OS #' || left(new.id::text, 8) || ' concluída',
      jsonb_build_object('os_id', new.id)
    );
  end if;
  return new;
end;
$$;

drop trigger if exists trg_log_os on public.service_orders;
create trigger trg_log_os
after insert or update on public.service_orders
for each row execute function public.log_os_interaction();

-- RLS: app_metadata é administrada pelo servidor e não pode ser alterada
-- pelo usuário final como user_metadata. Ausência do claim implica deny-by-default.
alter table public.organizations enable row level security;
alter table public.customers enable row level security;
alter table public.interactions enable row level security;
alter table public.service_orders enable row level security;
alter table public.tasks enable row level security;
alter table public.whatsapp_instances enable row level security;

drop policy if exists "org members read org" on public.organizations;
create policy "org members read org" on public.organizations
  for select to authenticated
  using (id::text = (auth.jwt() -> 'app_metadata' ->> 'org_id'));

drop policy if exists "org members rw customers" on public.customers;
drop policy if exists "org members read customers" on public.customers;
drop policy if exists "org members insert customers" on public.customers;
drop policy if exists "org members update customers" on public.customers;
create policy "org members read customers" on public.customers
  for select to authenticated
  using (org_id::text = (auth.jwt() -> 'app_metadata' ->> 'org_id'));
create policy "org members insert customers" on public.customers
  for insert to authenticated
  with check (org_id::text = (auth.jwt() -> 'app_metadata' ->> 'org_id'));
create policy "org members update customers" on public.customers
  for update to authenticated
  using (org_id::text = (auth.jwt() -> 'app_metadata' ->> 'org_id'))
  with check (org_id::text = (auth.jwt() -> 'app_metadata' ->> 'org_id'));

drop policy if exists "org members rw interactions" on public.interactions;
drop policy if exists "org members read interactions" on public.interactions;
drop policy if exists "org members insert interactions" on public.interactions;
create policy "org members read interactions" on public.interactions
  for select to authenticated
  using (org_id::text = (auth.jwt() -> 'app_metadata' ->> 'org_id'));
create policy "org members insert interactions" on public.interactions
  for insert to authenticated
  with check (org_id::text = (auth.jwt() -> 'app_metadata' ->> 'org_id')
    and (author_id is null or author_id = auth.uid()));

drop policy if exists "org members rw service_orders" on public.service_orders;
drop policy if exists "org members read service_orders" on public.service_orders;
drop policy if exists "org members insert service_orders" on public.service_orders;
drop policy if exists "org members update service_orders" on public.service_orders;
create policy "org members read service_orders" on public.service_orders
  for select to authenticated
  using (org_id::text = (auth.jwt() -> 'app_metadata' ->> 'org_id'));
create policy "org members insert service_orders" on public.service_orders
  for insert to authenticated
  with check (org_id::text = (auth.jwt() -> 'app_metadata' ->> 'org_id'));
create policy "org members update service_orders" on public.service_orders
  for update to authenticated
  using (org_id::text = (auth.jwt() -> 'app_metadata' ->> 'org_id'))
  with check (org_id::text = (auth.jwt() -> 'app_metadata' ->> 'org_id'));

drop policy if exists "org members read tasks" on public.tasks;
create policy "org members read tasks" on public.tasks
  for select to authenticated
  using (org_id::text = (auth.jwt() -> 'app_metadata' ->> 'org_id'));
drop policy if exists "org members insert tasks" on public.tasks;
create policy "org members insert tasks" on public.tasks
  for insert to authenticated
  with check (org_id::text = (auth.jwt() -> 'app_metadata' ->> 'org_id')
    and (created_by is null or created_by = auth.uid()));
drop policy if exists "org members update tasks" on public.tasks;
create policy "org members update tasks" on public.tasks
  for update to authenticated
  using (org_id::text = (auth.jwt() -> 'app_metadata' ->> 'org_id'))
  with check (org_id::text = (auth.jwt() -> 'app_metadata' ->> 'org_id'));
drop policy if exists "org members delete tasks" on public.tasks;
create policy "org members delete tasks" on public.tasks
  for delete to authenticated
  using (org_id::text = (auth.jwt() -> 'app_metadata' ->> 'org_id'));

-- Privilégios mínimos; RLS continua sendo aplicada às operações autenticadas.
revoke all on public.organizations, public.customers,
  public.interactions, public.service_orders, public.tasks, public.customer_ltv
  from anon, authenticated;
revoke all on public.whatsapp_instances from anon, authenticated;
grant select, insert, update on public.whatsapp_instances to service_role;
grant select, insert, update on public.customers to service_role;
grant select, insert on public.interactions to service_role;
grant select, insert, update, delete on public.tasks to service_role;
grant select on public.organizations to authenticated;
grant select, insert, update on public.customers to authenticated;
grant select, insert on public.interactions to authenticated;
grant select, insert, update on public.service_orders to authenticated;
grant select, insert, update, delete on public.tasks to authenticated;
grant select on public.customer_ltv to authenticated;

-- Habilita Postgres Changes do Supabase Realtime para o Inbox quando disponível.
do $$ begin
  if exists (select 1 from pg_publication where pubname = 'supabase_realtime')
    and not exists (
      select 1 from pg_publication_tables
      where pubname = 'supabase_realtime'
        and schemaname = 'public'
        and tablename = 'interactions'
    ) then
    execute 'alter publication supabase_realtime add table public.interactions';
  end if;
end $$;

-- SEED DEMO (1 organização, 5 clientes, 3 OS, 2 contatos antigos para o widget de reativação)
insert into public.organizations (id, name)
values ('00000000-0000-0000-0000-000000000001', 'Fluxa Demo')
on conflict (id) do nothing;

insert into public.customers (id, org_id, name, phone, email, tags, source) values
  ('11111111-0000-0000-0000-000000000001', '00000000-0000-0000-0000-000000000001', 'Carlos Menezes', '+5511999990001', 'carlos@autocenter.com', array['vip','recorrente'], 'indicacao'),
  ('11111111-0000-0000-0000-000000000002', '00000000-0000-0000-0000-000000000001', 'Renata Lopes', '+5511999990002', 'renata@estetica.com', array['vip'], 'instagram'),
  ('11111111-0000-0000-0000-000000000003', '00000000-0000-0000-0000-000000000001', 'Diego Araújo', '+5511999990003', 'diego@tecnofix.com', array['recorrente'], 'portal'),
  ('11111111-0000-0000-0000-000000000004', '00000000-0000-0000-0000-000000000001', 'Marina Silva', '+5511999990004', 'marina@email.com', array[]::text[], 'indicacao'),
  ('11111111-0000-0000-0000-000000000005', '00000000-0000-0000-0000-000000000001', 'Paulo Santos', '+5511999990005', 'paulo@email.com', array['inadimplente'], 'instagram')
on conflict (id) do nothing;

-- OSs usam IDs fixos para permitir reaplicar o seed sem duplicar eventos de OS.
insert into public.service_orders (id, org_id, customer_id, status, total, description) values
  ('22222222-0000-0000-0000-000000000001', '00000000-0000-0000-0000-000000000001', '11111111-0000-0000-0000-000000000001', 'open', 1500.00, 'Revisão completa'),
  ('22222222-0000-0000-0000-000000000002', '00000000-0000-0000-0000-000000000001', '11111111-0000-0000-0000-000000000001', 'open', 850.00, 'Troca de óleo'),
  ('22222222-0000-0000-0000-000000000003', '00000000-0000-0000-0000-000000000001', '11111111-0000-0000-0000-000000000002', 'open', 3200.00, 'Harmonização facial')
on conflict (id) do nothing;

update public.service_orders
set status = 'completed', updated_at = now()
where org_id = '00000000-0000-0000-0000-000000000001'
  and id in (
    '22222222-0000-0000-0000-000000000001',
    '22222222-0000-0000-0000-000000000002',
    '22222222-0000-0000-0000-000000000003'
  )
  and status is distinct from 'completed';

insert into public.interactions (id, org_id, customer_id, type, content, metadata, created_at) values
  ('33333333-0000-0000-0000-000000000001', '00000000-0000-0000-0000-000000000001', '11111111-0000-0000-0000-000000000004', 'note', 'Último contato registrado. Vale retomar a conversa.', '{}'::jsonb, now() - interval '42 days'),
  ('33333333-0000-0000-0000-000000000002', '00000000-0000-0000-0000-000000000001', '11111111-0000-0000-0000-000000000005', 'note', 'Cliente sem contato recente.', '{}'::jsonb, now() - interval '55 days')
on conflict (id) do nothing;
