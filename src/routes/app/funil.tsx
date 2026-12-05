import { createFileRoute, Link } from '@tanstack/react-router'
import { ArrowLeft, ArrowRight } from 'lucide-react'
import { useAuth } from '#/lib/auth-context'
import { useBasicFunnel, useMoveFunnelCustomer } from '#/lib/crm/operations'
import { BASIC_PIPELINE_STAGES } from '#/types/crm'

export const Route = createFileRoute('/app/funil')({ component: BasicFunnelPage })

function BasicFunnelPage() {
  const { orgId, demo } = useAuth()
  const customers = useBasicFunnel(orgId)
  const moveCustomer = useMoveFunnelCustomer(orgId)

  return (
    <div className="mx-auto max-w-[1440px] space-y-7">
      <header><p className="text-xs font-bold uppercase tracking-[0.16em] text-primary">CRM padrão</p><h1 className="mt-2 text-3xl font-semibold tracking-tight">Funil básico</h1><p className="mt-2 text-sm text-muted-foreground">Acompanhe cada contato em um fluxo simples. Etapas personalizadas e múltiplas jornadas ficam no módulo de Funis personalizados.</p></header>
      {customers.isError ? <p className="rounded-xl border border-rose-200 bg-rose-50 p-4 text-sm text-rose-800">Não foi possível carregar o funil. Aplique as migrations do núcleo e confira a conexão Supabase.</p> : null}
      {customers.isLoading ? <p className="text-sm text-muted-foreground">Carregando funil…</p> : <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-4">{BASIC_PIPELINE_STAGES.map((stage, stageIndex) => {
        const items = customers.data?.filter((customer) => customer.pipeline_stage === stage.key) ?? []
        return <section key={stage.key} className="min-h-72 rounded-xl border border-border bg-[#f8f7fb] p-3" aria-label={`${stage.label}, ${items.length} contatos`}>
          <header className="mb-3 flex items-center justify-between rounded-lg bg-white p-3"><h2 className="text-sm font-semibold">{stage.label}</h2><span className="rounded-full bg-secondary px-2 py-0.5 text-xs font-semibold text-primary">{items.length}</span></header>
          <div className="space-y-2">{items.map((customer) => <article key={customer.id} className="rounded-lg border border-border bg-white p-3 shadow-sm">
            <Link to="/app/clientes/$id" params={{ id: customer.id }} className="text-sm font-semibold text-foreground hover:text-primary">{customer.name}</Link><p className="mt-1 text-xs text-muted-foreground">{customer.phone}</p>
            <div className="mt-3 flex justify-between"><button type="button" disabled={demo || stageIndex === 0 || moveCustomer.isPending} onClick={() => moveCustomer.mutate({ customerId: customer.id, stage: BASIC_PIPELINE_STAGES[stageIndex - 1].key })} aria-label={`Mover ${customer.name} para etapa anterior`} className="rounded-md p-1.5 text-muted-foreground hover:bg-muted disabled:opacity-40"><ArrowLeft className="size-4" /></button><button type="button" disabled={demo || stageIndex === BASIC_PIPELINE_STAGES.length - 1 || moveCustomer.isPending} onClick={() => moveCustomer.mutate({ customerId: customer.id, stage: BASIC_PIPELINE_STAGES[stageIndex + 1].key })} aria-label={`Mover ${customer.name} para próxima etapa`} className="rounded-md p-1.5 text-muted-foreground hover:bg-muted disabled:opacity-40"><ArrowRight className="size-4" /></button></div>
          </article>)}{!items.length ? <p className="px-2 py-5 text-center text-xs text-muted-foreground">Nenhum contato nesta etapa.</p> : null}</div>
        </section>
      })}</div>}
    </div>
  )
}
