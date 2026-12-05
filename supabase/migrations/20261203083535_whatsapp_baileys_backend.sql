-- Fluxa CRM — backend da integração local Baileys.
-- Aplicar no Supabase SQL Editor como administrador, após o schema base do CRM.
-- Esta migration não conecta ao WhatsApp nem concede acesso browser às credenciais.

create extension if not exists "pgcrypto";

-- O webhook faz upsert por (org_id, phone); resolver duplicatas antigas antes da migration.
do $$
begin
  if exists (
    select 1 from public.customers
    group by org_id, phone
    having count(*) > 1
  ) then
    raise exception 'Há telefones duplicados em customers por organização. Resolva-os antes de aplicar a migration WhatsApp.';
  end if;
end $$;

create unique index if not exists customers_org_phone_unique
  on public.customers (org_id, phone);

-- Torna retries do webhook idempotentes pelo ID de mensagem gerado pelo Baileys.
create unique index if not exists interactions_whatsapp_baileys_message_unique
  on public.interactions (org_id, (metadata ->> 'baileys_message_id'))
  where type = 'whatsapp' and metadata ? 'baileys_message_id';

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

-- Migração segura se a tabela tiver sido criada anteriormente sem segredo.
alter table public.whatsapp_instances
  add column if not exists webhook_secret text;

update public.whatsapp_instances
set webhook_secret = encode(gen_random_bytes(32), 'hex')
where webhook_secret is null or webhook_secret = '';

alter table public.whatsapp_instances
  alter column webhook_secret set default encode(gen_random_bytes(32), 'hex'),
  alter column webhook_secret set not null;

create unique index if not exists whatsapp_instances_org_unique
  on public.whatsapp_instances (org_id);
create unique index if not exists whatsapp_instances_instance_name_unique
  on public.whatsapp_instances (instance_name);

-- Ativa deny-by-default para browser; somente backend autenticado usa service_role.
alter table public.whatsapp_instances enable row level security;
revoke all on public.whatsapp_instances from anon, authenticated;
grant select, insert, update on public.whatsapp_instances to service_role;
grant select, insert, update on public.customers to service_role;
grant select, insert on public.interactions to service_role;

-- Supabase Realtime é opcional: inclui interações na publication se existir e ainda não incluir.
do $$
begin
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
