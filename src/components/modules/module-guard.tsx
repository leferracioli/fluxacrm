import type { ReactNode } from 'react'
import { LockKeyhole } from 'lucide-react'
import { useAuth } from '#/lib/auth-context'
import { organizationHasModule, useOrganizationModules } from '#/lib/modules/access'
import type { ModuleKey } from '#/lib/modules/catalog'

export function ModuleGuard({ moduleKey, children }: { moduleKey: ModuleKey; children: ReactNode }) {
  const { orgId, demo } = useAuth()
  const modules = useOrganizationModules(orgId, demo)

  if (modules.isLoading) {
    return <div className="mx-auto max-w-3xl rounded-xl border border-border bg-white p-6 text-sm text-muted-foreground">Verificando módulos da organização…</div>
  }

  if (modules.isError || !organizationHasModule(modules.data, moduleKey)) {
    return (
      <section className="mx-auto max-w-3xl rounded-2xl border border-border bg-white p-8 text-center shadow-sm">
        <span className="mx-auto flex size-12 items-center justify-center rounded-2xl bg-secondary text-primary"><LockKeyhole className="size-5" /></span>
        <h1 className="mt-4 text-xl font-semibold">Módulo indisponível</h1>
        <p className="mt-2 text-sm leading-6 text-muted-foreground">Este módulo não está ativo para sua organização ou não foi possível confirmar o acesso. Fale com a administração do Fluxa para habilitá-lo.</p>
      </section>
    )
  }

  return <>{children}</>
}
