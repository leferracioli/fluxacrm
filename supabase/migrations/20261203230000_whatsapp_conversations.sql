-- Fluxa CRM — Atendimento WhatsApp: uma conversa por cliente, com status, responsável e não lidas.
-- Mensagens continuam em public.interactions (timeline). Esta tabela é o "estado" do atendimento,
-- mantido por trigger a cada mensagem Baileys gravada pelo webhook.

create table if not exists public.whatsapp_conversations (
  id uuid primary key default gen_random_uuid(),
  org_id uuid not null references public.organizations(id) on delete cascade,
  customer_id uuid not null,
  status text not null default 'open' check (status in ('open', 'pending', 'resolved')),
  assigned_to uuid references auth.users(id) on delete set null,
  unread_count integer not null default 0 check (unread_count >= 0),
  last_message_at timestamptz,
  last_message_preview text,
  last_direction text check (last_direction in ('inbound', 'outbound')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint whatsapp_conversations_org_customer_unique unique (org_id, customer_id),
  constraint whatsapp_conversations_customer_fkey
    foreign key (org_id, customer_id) references public.customers (org_id, id) on delete cascade
);

create index if not exists idx_whatsapp_conversations_org_last
  on public.whatsapp_conversations (org_id, last_message_at desc nulls last);

-- Estado do atendimento atualizado a partir das mensagens (somente mensagens reais do Baileys,
-- não os registros manuais do botão "Abrir WhatsApp").
create or replace function public.sync_whatsapp_conversation()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  v_direction text := coalesce(new.metadata ->> 'direction', 'inbound');
begin
  if new.type <> 'whatsapp' or coalesce(new.metadata ->> 'provider', '') <> 'baileys' then
    return new;
  end if;

  insert into public.whatsapp_conversations as c
    (org_id, customer_id, status, unread_count, last_message_at, last_message_preview, last_direction)
  values
    (new.org_id, new.customer_id, 'open',
     case when v_direction = 'inbound' then 1 else 0 end,
     new.created_at, left(new.content, 280), v_direction)
  on conflict (org_id, customer_id) do update set
    unread_count = case when v_direction = 'inbound' then c.unread_count + 1 else 0 end,
    -- Cliente que escreve de novo reabre um atendimento resolvido.
    status = case when v_direction = 'inbound' and c.status = 'resolved' then 'open' else c.status end,
    last_message_at = greatest(coalesce(c.last_message_at, new.created_at), new.created_at),
    last_message_preview = case when new.created_at >= coalesce(c.last_message_at, new.created_at)
      then left(new.content, 280) else c.last_message_preview end,
    last_direction = case when new.created_at >= coalesce(c.last_message_at, new.created_at)
      then v_direction else c.last_direction end,
    updated_at = now();
  return new;
end;
$$;

revoke all on function public.sync_whatsapp_conversation() from public, anon, authenticated;

drop trigger if exists trg_sync_whatsapp_conversation on public.interactions;
create trigger trg_sync_whatsapp_conversation
after insert on public.interactions
for each row execute function public.sync_whatsapp_conversation();

-- RLS: membros da organização leem e atualizam somente status, responsável e não lidas.
alter table public.whatsapp_conversations enable row level security;

drop policy if exists "org members read whatsapp_conversations" on public.whatsapp_conversations;
create policy "org members read whatsapp_conversations" on public.whatsapp_conversations
  for select to authenticated
  using (org_id::text = (auth.jwt() -> 'app_metadata' ->> 'org_id'));

drop policy if exists "org members insert whatsapp_conversations" on public.whatsapp_conversations;
create policy "org members insert whatsapp_conversations" on public.whatsapp_conversations
  for insert to authenticated
  with check (org_id::text = (auth.jwt() -> 'app_metadata' ->> 'org_id'));

drop policy if exists "org members update whatsapp_conversations" on public.whatsapp_conversations;
create policy "org members update whatsapp_conversations" on public.whatsapp_conversations
  for update to authenticated
  using (org_id::text = (auth.jwt() -> 'app_metadata' ->> 'org_id'))
  with check (org_id::text = (auth.jwt() -> 'app_metadata' ->> 'org_id'));

revoke all on public.whatsapp_conversations from anon, authenticated;
grant select on public.whatsapp_conversations to authenticated;
grant insert (org_id, customer_id, status, assigned_to) on public.whatsapp_conversations to authenticated;
grant update (status, assigned_to, unread_count, updated_at) on public.whatsapp_conversations to authenticated;
grant select, insert, update on public.whatsapp_conversations to service_role;

-- Backfill: conversas para mensagens Baileys já gravadas.
insert into public.whatsapp_conversations
  (org_id, customer_id, status, unread_count, last_message_at, last_message_preview, last_direction)
select distinct on (i.org_id, i.customer_id)
  i.org_id, i.customer_id, 'open', 0, i.created_at, left(i.content, 280),
  coalesce(i.metadata ->> 'direction', 'inbound')
from public.interactions i
where i.type = 'whatsapp' and i.metadata ->> 'provider' = 'baileys'
order by i.org_id, i.customer_id, i.created_at desc
on conflict (org_id, customer_id) do nothing;

-- Realtime para a lista de conversas.
do $$
begin
  if exists (select 1 from pg_publication where pubname = 'supabase_realtime')
    and not exists (
      select 1 from pg_publication_tables
      where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = 'whatsapp_conversations'
    ) then
    execute 'alter publication supabase_realtime add table public.whatsapp_conversations';
  end if;
end $$;
