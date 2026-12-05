import { createFileRoute, Link } from '@tanstack/react-router'
import { ArrowRight, ArrowUpRight, MessageCircle, Plus, Sparkles, Users, Wallet } from 'lucide-react'
import { useState } from 'react'
import { CustomerDrawer } from '#/components/crm/customer-drawer'
import { AvatarMark } from '#/components/crm/customer-visuals'
import { Button } from '#/components/ui/button'
import { Card, CardContent, CardHeader, CardTitle } from '#/components/ui/card'
import { Skeleton } from '#/components/ui/skeleton'
import { useAuth } from '#/lib/auth-context'
import { formatBRL, formatDate, relativeTime, whatsappHref } from '#/lib/format'
import { useCustomers, useLogContactInteraction } from '#/lib/crm/queries'
import type { CustomerWithLTV } from '#/types/crm'

export const Route = createFileRoute('/app/')({ component: DashboardPage })

function DashboardPage() {
  const { orgId, user, demo } = useAuth()
  const query = useCustomers(orgId)
  const logContactInteraction = useLogContactInteraction(orgId, user?.id ?? null)
  const customers = query.data ?? []
  const [drawerOpen, setDrawerOpen] = useState(false)
  const topFive = [...customers]
    .sort((a, b) => Number(b.ltv?.lifetime_value ?? 0) - Number(a.ltv?.lifetime_value ?? 0))
    .slice(0, 5)
  const inactiveCustomers = customers
    .filter((customer) => {
      const lastInteraction = customer.ltv?.last_interaction_at
      return !lastInteraction || new Date(lastInteraction).getTime() <= Date.now() - 30 * 86_400_000
    })
    .sort((a, b) => {
      const dateA = a.ltv?.last_interaction_at ? new Date(a.ltv.last_interaction_at).getTime() : 0
      const dateB = b.ltv?.last_interaction_at ? new Date(b.ltv.last_interaction_at).getTime() : 0
      return dateA - dateB
    })
  const inactive = inactiveCustomers.slice(0, 6)


  return (
    <div className="mx-auto max-w-[1440px] space-y-8">
      <section className="relative overflow-hidden rounded-2xl bg-gradient-to-br from-[#211d38] via-[#332568] to-[#5942a8] px-6 py-7 text-white shadow-pop sm:px-9 sm:py-9">
        <div className="absolute -right-10 -top-28 size-80 rounded-full border border-white/10" />
        <div className="absolute -right-1 top-10 size-52 rounded-full border border-white/10" />
        <div className="relative flex flex-col justify-between gap-6 sm:flex-row sm:items-end">
          <div>
            <div className="mb-3 inline-flex items-center gap-2 rounded-full border border-white/15 bg-white/10 px-3 py-1.5 text-[11px] font-medium text-violet-100"><Sparkles className="size-3.5" /> Sua operação, mais próxima</div>
            <h1 className="text-2xl font-semibold tracking-tight sm:text-[32px]">Olá, {String(user?.user_metadata?.name ?? user?.email?.split('@')[0] ?? 'bem-vindo')}.</h1>
            <p className="mt-2 max-w-xl text-sm leading-6 text-violet-100/80">Acompanhe os relacionamentos e mantenha cada atendimento conectado ao histórico do cliente.</p>
          </div>
          <Button onClick={() => setDrawerOpen(true)} disabled={demo} className="border border-white/15 bg-white/10 text-white shadow-none hover:bg-white/20"><Plus className="size-4" /> Adicionar cliente</Button>
        </div>
        <div className="relative mt-7 flex flex-wrap gap-x-6 gap-y-3 border-t border-white/15 pt-5 text-xs text-violet-100/80">
          <span className="inline-flex items-center gap-2"><Users className="size-4" /> {query.isLoading ? '…' : customers.length} {customers.length === 1 ? 'cliente na carteira' : 'clientes na carteira'}</span>
          <span className="inline-flex items-center gap-2"><Wallet className="size-4" /> {demo ? 'Métricas fictícias para demonstração' : 'Indicadores sincronizados com o Supabase'}</span>
        </div>
      </section>

      <div className="grid items-start gap-6 xl:grid-cols-[1.08fr_0.92fr]">
        <Card className="overflow-hidden">
          <CardHeader className="flex-row items-start justify-between gap-4 pb-4">
            <div><p className="text-[11px] font-bold uppercase tracking-[0.15em] text-primary">Valor ao longo do tempo</p><CardTitle className="mt-1.5 text-lg">Top 5 clientes por LTV</CardTitle><p className="mt-1 text-xs text-muted-foreground">Receita de ordens concluídas, fornecida pela view do banco.</p></div>
            <span className="flex size-10 items-center justify-center rounded-xl bg-secondary text-primary"><Wallet className="size-5" /></span>
          </CardHeader>
          <CardContent className="pt-0">
            {query.isLoading ? <RankingSkeleton /> : topFive.length ? (
              <div className="divide-y divide-border">
                {topFive.map((customer, index) => <TopCustomer key={customer.id} customer={customer} rank={index + 1} />)}
              </div>
            ) : <EmptyWidget title="Sem clientes para classificar" description="Cadastre clientes e registre OS concluídas para consultar o LTV." />}
            <Link to="/app/clientes" className="mt-4 inline-flex items-center gap-2 text-xs font-semibold text-primary no-underline hover:underline">Ver todos os clientes <ArrowRight className="size-3.5" /></Link>
          </CardContent>
        </Card>

        <Card className="overflow-hidden">
          <CardHeader className="flex-row items-start justify-between gap-4 pb-4">
            <div><p className="text-[11px] font-bold uppercase tracking-[0.15em] text-amber-600">Hora de se reconectar</p><CardTitle className="mt-1.5 text-lg">Sem interação há 30 dias</CardTitle><p className="mt-1 text-xs text-muted-foreground">Retome a conversa com um toque no WhatsApp.</p></div>
            <span className="flex size-10 items-center justify-center rounded-xl bg-amber-50 text-amber-600"><MessageCircle className="size-5" /></span>
          </CardHeader>
          <CardContent className="pt-0">
            {query.isLoading ? <InactiveSkeleton /> : inactive.length ? (
              <div className="space-y-1">
                {inactive.map((customer) => <InactiveCustomer key={customer.id} customer={customer} demo={demo} onOpenWhatsApp={() => logContactInteraction.mutate({ customerId: customer.id, type: 'whatsapp', content: 'WhatsApp aberto pelo CRM.' })} />)}
              </div>
            ) : <EmptyWidget title="Tudo em dia" description="Nenhum cliente está há mais de 30 dias sem interação." />}
            {inactiveCustomers.length > 6 ? <Link to="/app/clientes" className="mt-4 inline-flex items-center gap-2 text-xs font-semibold text-primary no-underline hover:underline">Ver carteira completa <ArrowRight className="size-3.5" /></Link> : null}
          </CardContent>
        </Card>
      </div>

      <CustomerDrawer orgId={orgId} open={drawerOpen} onOpenChange={setDrawerOpen} />
    </div>
  )
}

function TopCustomer({ customer, rank }: { customer: CustomerWithLTV; rank: number }) {
  return (
    <Link to="/app/clientes/$id" params={{ id: customer.id }} className="group flex items-center gap-3 py-3.5 no-underline first:pt-1 last:pb-1">
      <span className={`flex size-8 shrink-0 items-center justify-center rounded-lg text-xs font-bold ${rank === 1 ? 'bg-gradient-brand text-white shadow-glow' : 'bg-muted text-muted-foreground'}`}>{String(rank).padStart(2, '0')}</span>
      <AvatarMark name={customer.name} />
      <span className="min-w-0 flex-1"><span className="block truncate text-sm font-semibold text-foreground group-hover:text-primary">{customer.name}</span><span className="mt-0.5 block truncate text-xs text-muted-foreground">{customer.ltv?.completed_os ?? 0} OS concluídas</span></span>
      <span className="text-right"><span className="block text-sm font-bold tabular-nums text-foreground">{formatBRL(customer.ltv?.lifetime_value)}</span><span className="mt-0.5 block text-[10px] text-muted-foreground">LTV</span></span>
    </Link>
  )
}

function InactiveCustomer({ customer, onOpenWhatsApp, demo }: { customer: CustomerWithLTV; onOpenWhatsApp: () => void; demo?: boolean }) {
  return (
    <div className="flex items-center gap-3 rounded-lg px-1 py-3 hover:bg-muted/70">
      <Link to="/app/clientes/$id" params={{ id: customer.id }} className="min-w-0 flex-1 no-underline"><span className="block truncate text-sm font-semibold text-foreground hover:text-primary">{customer.name}</span><span className="mt-1 block text-xs text-muted-foreground" title={formatDate(customer.ltv?.last_interaction_at)}>{relativeTime(customer.ltv?.last_interaction_at)}</span></Link>
      <Button asChild size="sm" variant="whatsapp" className="h-8 px-2.5 text-xs">
        <a href={demo ? undefined : whatsappHref(customer.phone)} target={demo ? undefined : '_blank'} rel={demo ? undefined : 'noreferrer'} onClick={(event) => { if (demo) event.preventDefault(); else onOpenWhatsApp() }} aria-label={demo ? `WhatsApp de ${customer.name} indisponível na demonstração` : `Reativar conversa com ${customer.name}`}><MessageCircle className="size-3.5" /><span className="hidden sm:inline">{demo ? 'Demo' : 'Reativar'}</span><ArrowUpRight className="size-3" /></a>
      </Button>
    </div>
  )
}

function EmptyWidget({ title, description }: { title: string; description: string }) {
  return <div className="rounded-lg border border-dashed border-border bg-[#fbfaff] px-4 py-8 text-center"><p className="text-sm font-semibold">{title}</p><p className="mx-auto mt-1 max-w-xs text-xs leading-5 text-muted-foreground">{description}</p></div>
}

function RankingSkeleton() {
  return <div className="space-y-4 py-2">{[1, 2, 3, 4, 5].map((item) => <div key={item} className="flex items-center gap-3"><div className="size-8 animate-pulse rounded-lg bg-muted" /><Skeleton className="size-9 rounded-full" /><div className="flex-1"><Skeleton className="h-3 w-36" /><Skeleton className="mt-2 h-3 w-20" /></div><Skeleton className="h-4 w-20" /></div>)}</div>
}

function InactiveSkeleton() {
  return <div className="space-y-3 py-2">{[1, 2, 3].map((item) => <div key={item} className="flex items-center gap-3"><div className="flex-1"><Skeleton className="h-3 w-32" /><Skeleton className="mt-2 h-3 w-20" /></div><Skeleton className="h-8 w-20 rounded-lg" /></div>)}</div>
}
