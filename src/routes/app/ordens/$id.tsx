import { createFileRoute, Link } from '@tanstack/react-router'
import { ArrowLeft, ClipboardList } from 'lucide-react'
import { Badge } from '#/components/ui/badge'
import { Button } from '#/components/ui/button'
import { Card, CardContent, CardHeader } from '#/components/ui/card'
import { Skeleton } from '#/components/ui/skeleton'
import { useServiceOrder } from '#/lib/crm/queries'
import { useAuth } from '#/lib/auth-context'
import { formatBRL, formatDate } from '#/lib/format'

export const Route = createFileRoute('/app/ordens/$id')({ component: ServiceOrderDetailPage })

function ServiceOrderDetailPage() {
  const { id } = Route.useParams()
  const { orgId } = useAuth()
  const order = useServiceOrder(orgId, id)

  if (order.isLoading) return <div className="mx-auto max-w-3xl space-y-4"><Skeleton className="h-8 w-56" /><Skeleton className="h-56 w-full rounded-xl" /></div>
  if (order.error || !order.data) {
    return <div className="mx-auto max-w-xl py-12 text-center"><h1 className="text-xl font-semibold">Ordem não encontrada</h1><p className="mt-2 text-sm text-muted-foreground">Esta OS não existe ou não está disponível para sua organização.</p><Button asChild variant="outline" className="mt-5"><Link to="/app">Voltar ao painel</Link></Button></div>
  }

  return (
    <div className="mx-auto max-w-3xl space-y-6">
      <Button asChild variant="ghost" className="-ml-3"><Link to="/app/clientes/$id" params={{ id: order.data.customer_id }}><ArrowLeft /> Voltar ao cliente</Link></Button>
      <div>
        <p className="text-xs font-bold uppercase tracking-[0.15em] text-primary">Ordem de serviço</p>
        <h1 className="mt-2 text-3xl font-semibold tracking-tight">OS #{order.data.id.slice(0, 8)}</h1>
      </div>
      <Card>
        <CardHeader className="flex-row items-center justify-between">
          <span className="flex size-12 items-center justify-center rounded-xl bg-secondary text-primary"><ClipboardList className="size-6" /></span>
          <Badge variant={order.data.status === 'completed' ? 'success' : 'warning'}>{order.data.status === 'completed' ? 'Concluída' : order.data.status === 'in_progress' ? 'Em andamento' : order.data.status === 'waiting' ? 'Aguardando' : 'Aberta'}</Badge>
        </CardHeader>
        <CardContent className="grid gap-5 sm:grid-cols-2">
          <div><p className="text-xs text-muted-foreground">Valor total</p><p className="mt-1 text-xl font-semibold">{formatBRL(order.data.total)}</p></div>
          <div><p className="text-xs text-muted-foreground">Criada em</p><p className="mt-1 text-sm font-medium">{formatDate(order.data.created_at, true)}</p></div>
          <div className="sm:col-span-2"><p className="text-xs text-muted-foreground">Descrição</p><p className="mt-1 text-sm">{order.data.description || 'Sem descrição registrada.'}</p></div>
        </CardContent>
      </Card>
    </div>
  )
}
