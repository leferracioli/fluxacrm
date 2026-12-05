-- The standard CRM includes one lightweight, fixed contact funnel.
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

create index if not exists idx_customers_org_pipeline_stage
  on public.customers (org_id, pipeline_stage);

-- Shared task list for follow-ups and operational next steps.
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

create index if not exists idx_tasks_org_status_due
  on public.tasks (org_id, status, due_at);
create index if not exists idx_tasks_customer_due
  on public.tasks (org_id, customer_id, due_at);

alter table public.tasks enable row level security;

drop policy if exists "org members read tasks" on public.tasks;
create policy "org members read tasks" on public.tasks
  for select to authenticated
  using (org_id::text = (auth.jwt() -> 'app_metadata' ->> 'org_id'));

drop policy if exists "org members insert tasks" on public.tasks;
create policy "org members insert tasks" on public.tasks
  for insert to authenticated
  with check (
    org_id::text = (auth.jwt() -> 'app_metadata' ->> 'org_id')
    and (created_by is null or created_by = auth.uid())
  );

drop policy if exists "org members update tasks" on public.tasks;
create policy "org members update tasks" on public.tasks
  for update to authenticated
  using (org_id::text = (auth.jwt() -> 'app_metadata' ->> 'org_id'))
  with check (org_id::text = (auth.jwt() -> 'app_metadata' ->> 'org_id'));

drop policy if exists "org members delete tasks" on public.tasks;
create policy "org members delete tasks" on public.tasks
  for delete to authenticated
  using (org_id::text = (auth.jwt() -> 'app_metadata' ->> 'org_id'));

revoke all on public.tasks from anon, authenticated;
grant select, insert, update, delete on public.tasks to authenticated;
grant select, insert, update, delete on public.tasks to service_role;
