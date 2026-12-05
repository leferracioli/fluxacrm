import { createFileRoute, Link } from '@tanstack/react-router'
import { useEffect, useState } from 'react'
import { useForm } from 'react-hook-form'
import { zodResolver } from '@hookform/resolvers/zod'
import { toast } from 'sonner'
import { ArrowLeft, ArrowUpRight, AtSign, Check, Clock3, FileText, MessageCircle, Pencil, Phone, Plus, Send, Tag, X } from 'lucide-react'
import { CustomerDrawer } from '#/components/crm/customer-drawer'
import { Timeline } from '#/components/crm/timeline'
import { AvatarMark } from '#/components/crm/customer-visuals'
import { Badge } from '#/components/ui/badge'
import { Button } from '#/components/ui/button'
import { Card, CardContent, CardHeader, CardTitle } from '#/components/ui/card'
import { Input } from '#/components/ui/input'
import { Skeleton } from '#/components/ui/skeleton'
import { Textarea } from '#/components/ui/textarea'
import { useAuth } from '#/lib/auth-context'
import { useCreateNote, useCustomerDetail, useLogContactInteraction, useUpdateCustomerTags } from '#/lib/crm/queries'
import { noteSchema } from '#/lib/crm/validation'
import { formatBRL, formatDate, whatsappHref } from '#/lib/format'
import type { z } from 'zod'

export const Route = createFileRoute('/app/clientes/$id')({ component: CustomerDetailPage })
type NoteValues = z.infer<typeof noteSchema>

function CustomerDetailPage() {
  const { id } = Route.useParams()
  const { orgId, user, demo } = useAuth()
  const query = useCustomerDetail(orgId, id)
  const addNote = useCreateNote(orgId, id, user?.id ?? null)
  const logContactInteraction = useLogContactInteraction(orgId, user?.id ?? null)
  const updateTags = useUpdateCustomerTags(orgId, id)
  const [editingTags, setEditingTags] = useState(false)
  const [tagsValue, setTagsValue] = useState('')
  const [drawerOpen, setDrawerOpen] = useState(false)
  const noteForm = useForm<NoteValues>({ resolver: zodResolver(noteSchema), defaultValues: { content: '' } })
  const customer = query.data?.customer ?? null
  const stats = query.data?.ltv ?? null

  useEffect(() => {
    setTagsValue(customer?.tags.join(', ') ?? '')
  }, [customer?.id, customer?.tags])

  async function submitNote(values: NoteValues) {
    try {
      await addNote.mutateAsync(values.content)
      noteForm.reset({ content: '' })
      toast.success('Nota adicionada à timeline.')
    } catch {
      toast.error('Não foi possível adicionar a nota. Verifique sua conexão e tente novamente.')
    }
  }

  async function saveTags() {
    const tags = [...new Set(tagsValue.split(',').map((tag) => tag.trim()).filter(Boolean))]
    try {
      await updateTags.mutateAsync(tags)
      setEditingTags(false)
      toast.success('Tags atualizadas.')
    } catch {
      toast.error('Não foi possível atualizar as tags.')
    }
  }

  if (query.isLoading) return <CustomerDetailSkeleton />
  if (query.error || !customer) {
    return <div className="mx-auto max-w-xl py-14 text-center"><div className="mx-auto flex size-12 items-center justify-center rounded-full bg-secondary text-primary"><FileText className="size-5" /></div><h1 className="mt-4 text-xl font-semibold">Cliente não encontrado</h1><p className="mt-2 text-sm text-muted-foreground">Este registro não existe ou não está disponível para sua organização.</p><Button asChild variant="outline" className="mt-5"><Link to="/app/clientes">Voltar para clientes</Link></Button></div>
  }

  return (
    <div className="mx-auto max-w-[1400px] space-y-6">
      <Button asChild variant="ghost" size="sm" className="-ml-3"><Link to="/app/clientes"><ArrowLeft className="size-4" /> Voltar para clientes</Link></Button>
      <section className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
        <div className="flex min-w-0 items-center gap-4">
          <AvatarMark name={customer.name} className="size-14 text-base" />
          <div className="min-w-0"><p className="text-[11px] font-bold uppercase tracking-[0.15em] text-primary">Perfil do cliente</p><h1 className="mt-1 truncate text-2xl font-semibold tracking-tight sm:text-3xl">{customer.name}</h1><p className="mt-1 text-sm text-muted-foreground">Cliente desde {formatDate(customer.created_at)}</p></div>
        </div>
        <div className="flex flex-wrap gap-2">
          <Button asChild variant="whatsapp"><a href={demo ? undefined : whatsappHref(customer.phone)} target={demo ? undefined : '_blank'} rel={demo ? undefined : 'noreferrer'} onClick={(event) => { if (demo) event.preventDefault(); else logContactInteraction.mutate({ customerId: customer.id, type: 'whatsapp', content: 'WhatsApp aberto pelo CRM.' }) }}><MessageCircle className="size-4" /> {demo ? 'Demo' : 'Abrir WhatsApp'} <ArrowUpRight className="size-3.5" /></a></Button>
          <Button variant="outline" onClick={() => setDrawerOpen(true)} disabled={demo}><Plus className="size-4" /> Novo cliente</Button>
        </div>
      </section>

      <div className="grid items-start gap-6 lg:grid-cols-[1.6fr_1fr]">
        <div className="space-y-6">
          <Card>
            <CardHeader className="pb-3"><div className="flex items-center justify-between gap-3"><div><p className="text-[11px] font-bold uppercase tracking-[0.14em] text-primary">Adicionar ao histórico</p><CardTitle className="mt-1 text-base">Registrar uma nota</CardTitle></div><span className="flex size-9 items-center justify-center rounded-lg bg-secondary text-primary"><Pencil className="size-4" /></span></div></CardHeader>
            <CardContent>
              <form onSubmit={noteForm.handleSubmit(submitNote)}>
                <Textarea placeholder="O que é importante lembrar sobre este cliente?" rows={3} {...noteForm.register('content')} aria-label="Registrar nota" />
                {noteForm.formState.errors.content?.message ? <p className="mt-1.5 text-xs text-destructive">{noteForm.formState.errors.content.message}</p> : null}
                <div className="mt-3 flex items-center justify-between gap-3"><span className="text-[11px] text-muted-foreground">{demo ? 'Demonstração somente leitura.' : 'A nota ficará visível na timeline do cliente.'}</span><Button type="submit" size="sm" disabled={demo || addNote.isPending}>{addNote.isPending ? 'Salvando…' : <>Adicionar à timeline <Send className="size-3.5" /></>}</Button></div>
              </form>
            </CardContent>
          </Card>

          <Card>
            <CardHeader className="pb-3"><div className="flex items-center justify-between"><div><p className="text-[11px] font-bold uppercase tracking-[0.14em] text-muted-foreground">Histórico unificado</p><CardTitle className="mt-1 text-base">Timeline</CardTitle></div><Badge variant="outline">{query.data?.interactions.length ?? 0} registros</Badge></div></CardHeader>
            <CardContent className="pt-1"><Timeline interactions={query.data?.interactions ?? []} /></CardContent>
          </Card>
        </div>

        <aside className="space-y-5">
          <Card className="overflow-hidden">
            <div className="bg-gradient-brand px-5 py-5 text-white">
              <p className="text-xs font-medium text-white/80">Lifetime value</p>
              <p className="mt-1 text-3xl font-bold tracking-tight tabular-nums">{formatBRL(stats?.lifetime_value)}</p>
              <p className="mt-1 text-xs text-white/75">{demo ? 'Valor fictício de demonstração' : 'Calculado no banco a partir das OS concluídas'}</p>
            </div>
            <CardContent className="grid grid-cols-2 gap-3 pt-5">
              <Metric label="OS concluídas" value={String(stats?.completed_os ?? 0)} />
              <Metric label="Ticket médio" value={formatBRL(stats?.avg_ticket)} />
              <Metric label="Última interação" value={stats?.last_interaction_at ? formatDate(stats.last_interaction_at) : 'Sem registros'} className="col-span-2" />
            </CardContent>
          </Card>

          <Card>
            <CardHeader className="flex-row items-center justify-between pb-4"><CardTitle className="text-sm">Dados de contato</CardTitle><span className="flex size-8 items-center justify-center rounded-lg bg-muted text-muted-foreground"><Phone className="size-4" /></span></CardHeader>
            <CardContent className="space-y-4">
              <ContactRow Icon={MessageCircle} label="WhatsApp" value={customer.phone} href={demo ? undefined : whatsappHref(customer.phone)} onActivate={() => logContactInteraction.mutate({ customerId: customer.id, type: 'whatsapp', content: 'WhatsApp aberto pelo CRM.' })} />
              <ContactRow Icon={Phone} label="Ligação" value={customer.phone} href={demo ? undefined : `tel:${customer.phone}`} onActivate={() => logContactInteraction.mutate({ customerId: customer.id, type: 'call', content: 'Ligação iniciada pelo CRM.' })} />
              <ContactRow Icon={AtSign} label="E-mail" value={customer.email || 'Não informado'} href={customer.email ? `mailto:${customer.email}` : undefined} />
              <ContactRow Icon={FileText} label="Documento" value={customer.document || 'Não informado'} />
              <ContactRow Icon={Clock3} label="Origem" value={customer.source || 'Não informada'} />
            </CardContent>
          </Card>

          <Card>
            <CardHeader className="flex-row items-center justify-between pb-3"><div className="flex items-center gap-2"><Tag className="size-4 text-primary" /><CardTitle className="text-sm">Tags do cliente</CardTitle></div>{!editingTags ? <Button variant="ghost" size="icon" className="size-8" onClick={() => setEditingTags(true)} disabled={demo} aria-label="Editar tags"><Pencil className="size-3.5" /></Button> : null}</CardHeader>
            <CardContent className="pt-0">
              {editingTags ? (
                <div className="space-y-3"><Input autoFocus value={tagsValue} onChange={(event) => setTagsValue(event.target.value)} placeholder="vip, recorrente" aria-label="Editar tags, separadas por vírgula" /><div className="flex justify-end gap-2"><Button size="sm" variant="ghost" onClick={() => { setEditingTags(false); setTagsValue(customer.tags.join(', ')) }}><X className="size-3.5" /> Cancelar</Button><Button size="sm" onClick={() => void saveTags()} disabled={demo || updateTags.isPending}><Check className="size-3.5" /> Salvar</Button></div></div>
              ) : customer.tags.length ? <div className="flex flex-wrap gap-2">{customer.tags.map((tag) => <Badge key={tag}>{tag}</Badge>)}</div> : <p className="text-xs text-muted-foreground">Nenhuma tag adicionada.</p>}
            </CardContent>
          </Card>
        </aside>
      </div>
      <CustomerDrawer orgId={orgId} open={drawerOpen} onOpenChange={setDrawerOpen} />
    </div>
  )
}

function ContactRow({ Icon, label, value, href, onActivate }: { Icon: typeof MessageCircle; label: string; value: string; href?: string; onActivate?: () => void }) {
  const contents = <><span className="flex size-8 shrink-0 items-center justify-center rounded-lg bg-muted text-muted-foreground"><Icon className="size-4" /></span><span className="min-w-0 flex-1"><span className="block text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">{label}</span><span className="mt-0.5 block break-all text-sm font-medium text-foreground">{value}</span></span>{href ? <ArrowUpRight className="size-3.5 shrink-0 text-muted-foreground" /> : null}</>
  return href ? <a href={href} target={href.startsWith('https://') ? '_blank' : undefined} rel={href.startsWith('https://') ? 'noreferrer' : undefined} onClick={onActivate} className="flex items-center gap-3 no-underline hover:text-primary">{contents}</a> : <div className="flex items-center gap-3">{contents}</div>
}

function Metric({ label, value, className = '' }: { label: string; value: string; className?: string }) {
  return <div className={`rounded-lg bg-[#f8f7fc] px-3.5 py-3 ${className}`}><p className="text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">{label}</p><p className="mt-1.5 text-sm font-semibold text-foreground">{value}</p></div>
}

function CustomerDetailSkeleton() {
  return <div className="mx-auto max-w-[1400px] space-y-6"><Skeleton className="h-8 w-40" /><Skeleton className="h-16 w-80" /><div className="grid gap-6 lg:grid-cols-[1.6fr_1fr]"><div className="space-y-6"><Skeleton className="h-52 rounded-xl" /><Skeleton className="h-80 rounded-xl" /></div><div className="space-y-5"><Skeleton className="h-56 rounded-xl" /><Skeleton className="h-48 rounded-xl" /></div></div></div>
}
