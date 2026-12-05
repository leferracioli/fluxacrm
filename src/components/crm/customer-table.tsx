import { Link } from '@tanstack/react-router'
import { ArrowUpRight, MessageCircle, Users } from 'lucide-react'
import { Badge } from '#/components/ui/badge'
import { Button } from '#/components/ui/button'
import { Skeleton } from '#/components/ui/skeleton'
import { formatBRL, formatDate, initials, whatsappHref } from '#/lib/format'
import type { CustomerWithLTV } from '#/types/crm'

export function CustomerTable({
  customers,
  loading,
  onNewCustomer,
  onLogWhatsApp,
  demo = false,
}: {
  customers: CustomerWithLTV[]
  loading: boolean
  onNewCustomer: () => void
  onLogWhatsApp: (customer: CustomerWithLTV) => void
  demo?: boolean
}) {
  if (loading) {
    return (
      <div className="overflow-hidden rounded-xl border border-border bg-white">
        {[0, 1, 2, 3, 4, 5].map((row) => (
          <div key={row} className="flex items-center gap-4 border-b border-border px-5 py-5 last:border-0">
            <Skeleton className="size-10 shrink-0 rounded-full" />
            <div className="grid flex-1 grid-cols-2 gap-4 sm:grid-cols-4">
              <Skeleton className="h-4 w-32" />
              <Skeleton className="h-4 w-28" />
              <Skeleton className="h-4 w-24" />
              <Skeleton className="h-4 w-20" />
            </div>
          </div>
        ))}
      </div>
    )
  }

  if (customers.length === 0) {
    return (
      <div className="rounded-xl border border-dashed border-violet-200 bg-white px-6 py-16 text-center">
        <div className="mx-auto mb-4 flex size-14 items-center justify-center rounded-2xl bg-secondary text-primary">
          <Users className="size-6" />
        </div>
        <h3 className="text-base font-semibold">Sua carteira começa aqui</h3>
        <p className="mx-auto mt-2 max-w-sm text-sm text-muted-foreground">Cadastre o primeiro cliente e reúna contatos, histórico e valor gerado em um só lugar.</p>
        <Button className="mt-5" onClick={onNewCustomer}>Cadastrar primeiro cliente</Button>
      </div>
    )
  }

  return (
    <div className="overflow-hidden rounded-xl border border-border bg-white shadow-sm">
      <div className="overflow-x-auto">
        <table className="w-full min-w-[810px] border-collapse text-left">
          <thead>
            <tr className="border-b border-border bg-[#fbfaff] text-[11px] font-semibold uppercase tracking-[0.08em] text-muted-foreground">
              <th className="px-5 py-3.5">Cliente</th>
              <th className="px-5 py-3.5">WhatsApp</th>
              <th className="px-5 py-3.5">Tags</th>
              <th className="px-5 py-3.5">Última interação</th>
              <th className="px-5 py-3.5 text-right">LTV</th>
              <th className="w-10 px-4 py-3.5" aria-label="Abrir detalhe" />
            </tr>
          </thead>
          <tbody>
            {customers.map((customer, index) => (
              <tr key={customer.id} className="group border-b border-border/80 last:border-0 hover:bg-[#fcfbff]">
                <td className="px-5 py-4">
                  <Link to="/app/clientes/$id" params={{ id: customer.id }} className="flex items-center gap-3 no-underline">
                    <span className={`flex size-10 shrink-0 items-center justify-center rounded-full text-xs font-bold text-white ${avatarColors[index % avatarColors.length]}`}>
                      {initials(customer.name)}
                    </span>
                    <span className="min-w-0">
                      <span className="block truncate text-sm font-semibold text-foreground group-hover:text-primary">{customer.name}</span>
                      <span className="mt-0.5 block truncate text-xs text-muted-foreground">{customer.email || 'Sem e-mail'}</span>
                    </span>
                  </Link>
                </td>
                <td className="px-5 py-4">
                  <a className="inline-flex items-center gap-1.5 text-sm font-medium text-emerald-700 no-underline hover:text-emerald-800" href={demo ? undefined : whatsappHref(customer.phone)} target={demo ? undefined : '_blank'} rel={demo ? undefined : 'noreferrer'} onClick={(event) => { if (demo) event.preventDefault(); else onLogWhatsApp(customer) }} aria-label={demo ? `WhatsApp de ${customer.name} (indisponível na demonstração)` : `Abrir WhatsApp de ${customer.name}`}>
                    <MessageCircle className="size-4" />{customer.phone}
                  </a>
                </td>
                <td className="px-5 py-4">
                  <div className="flex max-w-[240px] flex-wrap gap-1.5">
                    {customer.tags.length ? customer.tags.slice(0, 3).map((tag) => <Badge key={tag}>{tag}</Badge>) : <span className="text-xs text-muted-foreground">—</span>}
                    {customer.tags.length > 3 ? <Badge variant="outline">+{customer.tags.length - 3}</Badge> : null}
                  </div>
                </td>
                <td className="px-5 py-4 text-sm text-muted-foreground">{formatDate(customer.ltv?.last_interaction_at)}</td>
                <td className="px-5 py-4 text-right text-sm font-semibold tabular-nums text-foreground">{formatBRL(customer.ltv?.lifetime_value)}</td>
                <td className="px-4 py-4">
                  <Link to="/app/clientes/$id" params={{ id: customer.id }} aria-label={`Ver detalhes de ${customer.name}`} className="flex size-8 items-center justify-center rounded-lg text-muted-foreground hover:bg-secondary hover:text-primary">
                    <ArrowUpRight className="size-4" />
                  </Link>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  )
}

const avatarColors = [
  'bg-gradient-to-br from-violet-500 to-fuchsia-500',
  'bg-gradient-to-br from-sky-500 to-indigo-500',
  'bg-gradient-to-br from-emerald-500 to-teal-500',
  'bg-gradient-to-br from-amber-500 to-orange-500',
  'bg-gradient-to-br from-pink-500 to-rose-500',
]
