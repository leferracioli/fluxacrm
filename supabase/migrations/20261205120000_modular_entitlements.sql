-- Add organization-level module entitlements. Core CRM capabilities are not
-- stored here; this table records only optional modules granted to an org.
create table if not exists public.organization_modules (
  id uuid primary key default gen_random_uuid(),
  org_id uuid not null references public.organizations(id) on delete cascade,
  module_key text not null check (module_key ~ '^[a-z][a-z0-9_]*$'),
  status text not null default 'active'
    check (status in ('active', 'suspended', 'revoked')),
  grant_source text not null default 'manual'
    check (grant_source in ('manual', 'subscription', 'promotion')),
  granted_at timestamptz not null default now(),
  ends_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint organization_modules_org_module_key unique (org_id, module_key)
);

create index if not exists idx_organization_modules_org_active
  on public.organization_modules (org_id, module_key)
  where status = 'active';

alter table public.organization_modules enable row level security;

drop policy if exists "org members read module entitlements" on public.organization_modules;
create policy "org members read module entitlements"
  on public.organization_modules
  for select to authenticated
  using (org_id::text = (auth.jwt() -> 'app_metadata' ->> 'org_id'));

revoke all on public.organization_modules from anon, authenticated;
grant select on public.organization_modules to authenticated;
grant select, insert, update, delete on public.organization_modules to service_role;

comment on table public.organization_modules is
  'Optional module access granted to an organization. Core CRM capabilities are always part of the base product.';

-- RLS policies on future module tables can call this helper. It binds the
-- lookup to the organization claim so callers cannot check another org's access.
create or replace function public.organization_has_module(_module_key text)
returns boolean
language sql
stable
security definer
set search_path = public, pg_temp
as $$
  select exists (
    select 1
    from public.organization_modules om
    where om.org_id::text = (auth.jwt() -> 'app_metadata' ->> 'org_id')
      and om.module_key = _module_key
      and om.status = 'active'
      and (om.ends_at is null or om.ends_at > now())
  );
$$;

revoke all on function public.organization_has_module(text) from public, anon;
grant execute on function public.organization_has_module(text) to authenticated;
