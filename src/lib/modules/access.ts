import { useQuery } from '@tanstack/react-query'
import { MODULE_CATALOG, type ModuleKey } from '#/lib/modules/catalog'
import { requireSupabase } from '#/lib/supabase'

export interface OrganizationModuleEntitlement {
  module_key: string
  status: 'active' | 'suspended' | 'revoked'
  ends_at: string | null
}

export function useOrganizationModules(orgId: string | null, demo = false) {
  return useQuery({
    queryKey: ['organization-modules', orgId],
    enabled: Boolean(orgId),
    staleTime: 60_000,
    queryFn: async (): Promise<OrganizationModuleEntitlement[]> => {
      if (demo || !orgId) return []

      const { data, error } = await requireSupabase()
        .from('organization_modules')
        .select('module_key,status,ends_at')
        .eq('org_id', orgId)
        .eq('status', 'active')

      if (error) throw error
      const now = Date.now()
      return (data ?? []).filter((item) => !item.ends_at || new Date(item.ends_at).getTime() > now)
    },
  })
}

export function organizationHasModule(entitlements: OrganizationModuleEntitlement[] | undefined, moduleKey: ModuleKey) {
  return Boolean(entitlements?.some((entitlement) => entitlement.module_key === moduleKey && entitlement.status === 'active'))
}

export function moduleName(moduleKey: string) {
  return moduleKey in MODULE_CATALOG
    ? MODULE_CATALOG[moduleKey as ModuleKey].name
    : moduleKey.replaceAll('_', ' ')
}
