import { createFileRoute } from '@tanstack/react-router'
import { useEffect, useMemo, useRef, useState, type FormEvent, type KeyboardEvent } from 'react'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import {
  ArrowUpRight, CheckCheck, CheckCircle2, Clock3, LoaderCircle, MessageCircle, MessageSquarePlus,
  RotateCcw, Search, Send, UserCheck, Wifi, X,
} from 'lucide-react'
import { toast } from 'sonner'
import { AvatarMark } from '#/components/crm/customer-visuals'
import { Button } from '#/components/ui/button'
import { Card } from '#/components/ui/card'
import { Textarea } from '#/components/ui/textarea'
import { useAuth } from '#/lib/auth-context'
import { useCustomers } from '#/lib/crm/queries'
import { atendimentoKeys, useAtendimentoRealtime, useConversations, useThread, useUpdateConversation } from '#/lib/crm/atendimento'
import { formatBRL } from '#/lib/format'
import { whatsappServiceRequest, isWhatsAppServiceConfigured, type WhatsAppServiceStatus } from '#/lib/whatsapp-service'
import type { ConversationStatus, CustomerWithLTV, Interaction, WhatsAppConversation } from '#/types/crm'

export const Route = createFileRoute('/app/inbox')({ component: InboxPage })

type QueueFilter = 'abertas' | 'minhas' | 'nao-lidas' | 'resolvidas'

const FILTERS: { id: QueueFilter; label: string }[] = [
  { id: 'abertas', label: 'Abertas' },
  { id: 'minhas', label: 'Minhas' },
  { id: 'nao-lidas', label: 'Não lidas' },
  { id: 'resolvidas', label: 'Resolvidas' },
]

const STATUS_LABEL: Record<ConversationStatus, string> = { open: 'Aberta', pending: 'Pendente', resolved: 'Resolvida' }
const STATUS_STYLE: Record<ConversationStatus, string> = {
  open: 'border-emerald-200 bg-emerald-50 text-emerald-800',
  pending: 'border-amber-200 bg-amber-50 text-amber-800',
  resolved: 'border-border bg-muted text-muted-foreground',
}

function InboxPage() {
  const { orgId, demo, user } = useAuth()
  const userId = demo ? null : user?.id ?? null
  const queryClient = useQueryClient()
  const customersQuery = useCustomers(orgId)
  const conversationsQuery = useConversations(orgId)
  const updateConversation = useUpdateConversation(orgId)
  useAtendimentoRealtime(orgId)

  const [selectedId, setSelectedId] = useState<string | null>(null)
  const [filter, setFilter] = useState<QueueFilter>('abertas')
  const [search, setSearch] = useState('')
  const [picking, setPicking] = useState(false)
  const [draft, setDraft] = useState('')
  const [sending, setSending] = useState(false)
  const bottomRef = useRef<HTMLDivElement>(null)

  const serviceConfigured = isWhatsAppServiceConfigured()
  const serviceStatusQuery = useQuery<WhatsAppServiceStatus>({
    queryKey: ['whatsapp-service-status'],
    enabled: Boolean(orgId && !demo && serviceConfigured),
    queryFn: () => whatsappServiceRequest<WhatsAppServiceStatus>('/status'),
    refetchInterval: 5000,
    retry: false,
  })
  const serviceConnected = !demo && !serviceStatusQuery.isError && serviceStatusQuery.data?.connected === true

  const customers = customersQuery.data ?? []
  const customersById = useMemo(() => new Map(customers.map((customer) => [customer.id, customer])), [customers])
  const conversations = conversationsQuery.data ?? []
  const conversationByCustomer = useMemo(() => new Map(conversations.map((item) => [item.customer_id, item])), [conversations])

  const counts = useMemo(() => ({
    abertas: conversations.filter((item) => item.status !== 'resolved').length,
    minhas: conversations.filter((item) => item.status !== 'resolved' && userId && item.assigned_to === userId).length,
    'nao-lidas': conversations.filter((item) => item.unread_count > 0).length,
    resolvidas: conversations.filter((item) => item.status === 'resolved').length,
  }), [conversations, userId])
  const totalUnread = useMemo(() => conversations.reduce((sum, item) => sum + item.unread_count, 0), [conversations])

  const term = search.trim().toLocaleLowerCase('pt-BR')
  const matches = (customer: CustomerWithLTV | undefined) =>
    !term || (customer ? `${customer.name} ${customer.phone}`.toLocaleLowerCase('pt-BR').includes(term) : false)

  const queue = useMemo(() => conversations.filter((item) => {
    if (filter === 'abertas' && item.status === 'resolved') return false
    if (filter === 'minhas' && (item.status === 'resolved' || !userId || item.assigned_to !== userId)) return false
    if (filter === 'nao-lidas' && item.unread_count === 0) return false
    if (filter === 'resolvidas' && item.status !== 'resolved') return false
    return matches(customersById.get(item.customer_id))
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }), [conversations, filter, userId, customersById, term])

  const pickable = useMemo(() => customers.filter((customer) => matches(customer)).slice(0, 50),
  // eslint-disable-next-line react-hooks/exhaustive-deps
  [customers, term])

  // Não abre conversa automaticamente: abrir marca como lida, e isso só deve acontecer
  // quando o atendente escolhe a conversa.

  const selectedCustomer = selectedId ? customersById.get(selectedId) ?? null : null
  const selectedConversation = selectedId ? conversationByCustomer.get(selectedId) ?? null : null
  const threadQuery = useThread(orgId, selectedId)
  const thread = threadQuery.data ?? []

  // Abrir a conversa marca as mensagens como lidas.
  useEffect(() => {
    if (!selectedConversation || selectedConversation.unread_count === 0 || demo) return
    updateConversation.mutate({ customerId: selectedConversation.customer_id, patch: { unread_count: 0 } })
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [selectedConversation?.customer_id, selectedConversation?.unread_count, demo])

  useEffect(() => {
    document.title = totalUnread ? `(${totalUnread}) Atendimento · Fluxa` : 'Atendimento · Fluxa'
    return () => { document.title = 'Fluxa' }
  }, [totalUnread])

  useEffect(() => { bottomRef.current?.scrollIntoView({ behavior: 'smooth', block: 'end' }) }, [thread.length, selectedId])

  function selectConversation(customerId: string) {
    setSelectedId(customerId)
    // A busca usada para escolher o cliente não deve continuar filtrando a fila.
    if (picking) setSearch('')
    setPicking(false)
    setDraft('')
  }

  function changeStatus(status: ConversationStatus) {
    if (!selectedId) return
    const patch: { status: ConversationStatus; assigned_to?: string | null } = { status }
    if (status !== 'resolved' && !selectedConversation?.assigned_to && userId) patch.assigned_to = userId
    updateConversation.mutate(
      { customerId: selectedId, patch },
      {
        onSuccess: () => toast.success(status === 'resolved' ? 'Atendimento resolvido.' : status === 'pending' ? 'Marcado como pendente.' : 'Atendimento reaberto.'),
        onError: (cause) => toast.error(cause instanceof Error ? cause.message : 'Não foi possível atualizar o atendimento.'),
      },
    )
  }

  function assignToMe() {
    if (!selectedId || !userId) return
    updateConversation.mutate(
      { customerId: selectedId, patch: { assigned_to: userId, status: selectedConversation?.status === 'resolved' ? 'open' : selectedConversation?.status ?? 'open' } },
      {
        onSuccess: () => toast.success('Você assumiu este atendimento.'),
        onError: (cause) => toast.error(cause instanceof Error ? cause.message : 'Não foi possível assumir o atendimento.'),
      },
    )
  }

  async function sendMessage(event?: FormEvent<HTMLFormElement>) {
    event?.preventDefault()
    const text = draft.trim()
    if (!selectedCustomer || !text || sending || demo) return
    if (!serviceConnected) {
      toast.error('Conecte o WhatsApp em Configurações antes de enviar.')
      return
    }
    setSending(true)
    try {
      await whatsappServiceRequest('/send', { method: 'POST', body: { phone: selectedCustomer.phone, text } })
      setDraft('')
      // Quem responde assume o atendimento, se ninguém assumiu ainda.
      if (userId && !selectedConversation?.assigned_to) {
        updateConversation.mutate({ customerId: selectedCustomer.id, patch: { assigned_to: userId } })
      }
      window.setTimeout(() => {
        void queryClient.invalidateQueries({ queryKey: atendimentoKeys.thread(orgId ?? '', selectedCustomer.id) })
        void queryClient.invalidateQueries({ queryKey: atendimentoKeys.conversations(orgId ?? '') })
      }, 800)
    } catch (cause) {
      toast.error(cause instanceof Error ? cause.message : 'Não foi possível enviar a mensagem.')
    } finally {
      setSending(false)
    }
  }

  function handleComposerKey(event: KeyboardEvent<HTMLTextAreaElement>) {
    if (event.key === 'Enter' && !event.shiftKey && !event.nativeEvent.isComposing) {
      event.preventDefault()
      void sendMessage()
    }
  }

  const statusText = demo ? 'WhatsApp indisponível na demonstração'
    : !serviceConfigured ? 'Serviço não configurado'
      : serviceStatusQuery.isLoading ? 'Verificando WhatsApp…'
        : serviceStatusQuery.isError ? 'Serviço indisponível'
          : serviceConnected ? `WhatsApp conectado${serviceStatusQuery.data?.phone ? ` · +${serviceStatusQuery.data.phone}` : ''}` : 'WhatsApp desconectado'

  return (
    <div className="mx-auto max-w-[1440px] space-y-6">
      <section className="flex flex-col justify-between gap-3 sm:flex-row sm:items-end">
        <div>
          <p className="text-[11px] font-bold uppercase tracking-[0.16em] text-primary">Atendimento em tempo real</p>
          <h1 className="mt-2 text-3xl font-semibold tracking-tight">Atendimento</h1>
          <p className="mt-2 text-sm text-muted-foreground">Fila de conversas do WhatsApp conectado. Cada mensagem também fica na timeline do cliente.</p>
        </div>
        <span className={`inline-flex items-center gap-2 self-start rounded-full border px-3 py-2 text-xs font-medium sm:self-auto ${serviceConnected ? 'border-emerald-200 bg-emerald-50 text-emerald-800' : 'border-amber-200 bg-amber-50 text-amber-800'}`}>
          {serviceConnected ? <CheckCircle2 className="size-3.5" /> : <Wifi className="size-3.5" />}
          {statusText}
        </span>
      </section>

      {!serviceConfigured ? <div role="alert" className="rounded-xl border border-amber-200 bg-amber-50 p-4 text-sm text-amber-900">Defina <code>VITE_WHATSAPP_SERVICE_URL</code> e inicie o microserviço local antes de enviar mensagens.</div> : null}
      {serviceConfigured && !demo && serviceStatusQuery.isError ? <div role="alert" className="rounded-xl border border-rose-200 bg-rose-50 p-4 text-sm text-rose-800">Não foi possível consultar o serviço local. Confira a conexão na <a href="/app/configuracoes/whatsapp" className="font-semibold underline">configuração do WhatsApp</a>.</div> : null}
      {serviceConfigured && !demo && serviceStatusQuery.data && !serviceConnected && !serviceStatusQuery.isError ? <div role="status" className="rounded-xl border border-amber-200 bg-amber-50 p-4 text-sm text-amber-900">O WhatsApp está desconectado. Abra <a href="/app/configuracoes/whatsapp" className="font-semibold underline">Configurações do WhatsApp</a> para reconectar.</div> : null}
      {serviceConnected && serviceStatusQuery.data?.configured === false ? <div role="status" className="rounded-xl border border-amber-200 bg-amber-50 p-4 text-sm text-amber-900">O serviço está conectado, mas ainda não sabe para onde entregar as mensagens recebidas. Clique em <a href="/app/configuracoes/whatsapp" className="font-semibold underline">Conectar WhatsApp</a> uma vez (não precisa ler o QR de novo).</div> : null}
      {demo ? <div role="status" className="rounded-xl border border-amber-200 bg-amber-50 p-4 text-sm text-amber-900">A demonstração é somente leitura; entre com sua conta para atender pelo WhatsApp.</div> : null}

      <Card className="grid min-h-[640px] overflow-hidden lg:grid-cols-[340px_minmax(0,1fr)] xl:grid-cols-[320px_minmax(0,1fr)_270px]">
        {/* Fila */}
        <aside className="flex min-h-[280px] flex-col border-b border-border bg-white lg:border-b-0 lg:border-r">
          <div className="space-y-3 border-b border-border p-4">
            <div className="flex gap-2">
              <div className="relative flex-1">
                <Search className="absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
                <input value={search} onChange={(event) => setSearch(event.target.value)} placeholder={picking ? 'Buscar cliente para iniciar' : 'Buscar conversa'} aria-label="Buscar" className="focus-ring h-10 w-full rounded-lg border border-input bg-[#fbfaff] pl-9 pr-3 text-sm" />
              </div>
              <Button type="button" variant={picking ? 'secondary' : 'outline'} size="icon" aria-label={picking ? 'Voltar para a fila' : 'Iniciar nova conversa'} title={picking ? 'Voltar para a fila' : 'Nova conversa'} onClick={() => { setPicking((value) => !value); setSearch('') }}>
                {picking ? <X /> : <MessageSquarePlus />}
              </Button>
            </div>
            {!picking ? (
              <div className="flex flex-wrap gap-1.5" role="tablist" aria-label="Filtrar fila">
                {FILTERS.map((item) => (
                  <button key={item.id} type="button" role="tab" aria-selected={filter === item.id} onClick={() => setFilter(item.id)} className={`rounded-full px-2.5 py-1 text-[11px] font-semibold transition-colors ${filter === item.id ? 'bg-primary text-primary-foreground' : 'bg-muted text-muted-foreground hover:bg-secondary'}`}>
                    {item.label} <span className="opacity-75">{counts[item.id]}</span>
                  </button>
                ))}
              </div>
            ) : <p className="text-xs text-muted-foreground">Escolha um cliente do CRM para iniciar uma conversa.</p>}
          </div>

          <div className="max-h-[360px] flex-1 overflow-y-auto lg:max-h-none">
            {picking ? (
              customersQuery.isLoading ? <ListSkeleton /> : pickable.length ? pickable.map((customer) => (
                <button key={customer.id} type="button" onClick={() => selectConversation(customer.id)} className="flex w-full items-center gap-3 border-b border-border/70 px-4 py-3 text-left hover:bg-muted/60">
                  <AvatarMark name={customer.name} />
                  <span className="min-w-0 flex-1"><span className="block truncate text-sm font-semibold">{customer.name}</span><span className="mt-0.5 block truncate text-xs text-muted-foreground">{customer.phone}</span></span>
                  {conversationByCustomer.has(customer.id) ? <span className="text-[10px] text-muted-foreground">Já tem conversa</span> : null}
                </button>
              )) : <EmptyList text="Nenhum cliente encontrado." />
            ) : conversationsQuery.isLoading || customersQuery.isLoading ? <ListSkeleton /> : queue.length ? queue.map((item) => (
              <QueueItem key={item.id} conversation={item} customer={customersById.get(item.customer_id)} active={item.customer_id === selectedId} mine={Boolean(userId && item.assigned_to === userId)} onSelect={() => selectConversation(item.customer_id)} />
            )) : <EmptyList text={conversations.length ? 'Nenhuma conversa neste filtro.' : 'Nenhuma conversa ainda. Quando um cliente escrever para o WhatsApp conectado, ela aparece aqui.'} />}
            {conversationsQuery.isError ? <p role="alert" className="m-3 rounded-lg bg-rose-50 p-3 text-xs text-rose-800">Não foi possível carregar a fila de atendimento.</p> : null}
          </div>
        </aside>

        {/* Conversa */}
        <section className="flex min-h-[540px] flex-col bg-[#f8f7fb]">
          {selectedCustomer ? <>
            <header className="flex flex-wrap items-center gap-3 border-b border-border bg-white px-5 py-3.5">
              <AvatarMark name={selectedCustomer.name} />
              <div className="min-w-0 flex-1">
                <p className="truncate text-sm font-semibold">{selectedCustomer.name}</p>
                <p className="mt-0.5 flex flex-wrap items-center gap-2 text-xs text-muted-foreground">
                  {selectedCustomer.phone}
                  {selectedConversation ? <span className={`rounded-full border px-2 py-0.5 text-[10px] font-semibold ${STATUS_STYLE[selectedConversation.status]}`}>{STATUS_LABEL[selectedConversation.status]}</span> : <span className="rounded-full border border-border px-2 py-0.5 text-[10px]">Nova conversa</span>}
                  {selectedConversation?.assigned_to ? <span className="inline-flex items-center gap-1 text-[10px]"><UserCheck className="size-3" />{selectedConversation.assigned_to === userId ? 'Com você' : 'Com outro atendente'}</span> : null}
                </p>
              </div>
              {!demo && selectedConversation ? (
                <div className="flex flex-wrap gap-2">
                  {userId && selectedConversation.assigned_to !== userId ? <Button type="button" variant="outline" size="sm" onClick={assignToMe} disabled={updateConversation.isPending}><UserCheck /> Assumir</Button> : null}
                  {selectedConversation.status === 'open' ? <Button type="button" variant="outline" size="sm" onClick={() => changeStatus('pending')} disabled={updateConversation.isPending}><Clock3 /> Pendente</Button> : null}
                  {selectedConversation.status !== 'resolved'
                    ? <Button type="button" variant="whatsapp" size="sm" onClick={() => changeStatus('resolved')} disabled={updateConversation.isPending}><CheckCheck /> Resolver</Button>
                    : <Button type="button" variant="outline" size="sm" onClick={() => changeStatus('open')} disabled={updateConversation.isPending}><RotateCcw /> Reabrir</Button>}
                </div>
              ) : null}
            </header>

            <div className="flex-1 space-y-3 overflow-y-auto p-4 sm:p-6" aria-live="polite">
              {threadQuery.isLoading ? <div className="flex h-full items-center justify-center text-sm text-muted-foreground"><LoaderCircle className="mr-2 size-4 animate-spin" /> Carregando mensagens…</div>
                : thread.length ? thread.map((message, index) => <MessageBubble key={message.id} message={message} previous={thread[index - 1]} />)
                  : <div className="flex h-full min-h-[300px] flex-col items-center justify-center text-center"><span className="flex size-14 items-center justify-center rounded-2xl bg-white text-primary shadow-sm"><MessageCircle className="size-6" /></span><p className="mt-4 text-sm font-semibold">Ainda sem mensagens</p><p className="mt-1 max-w-xs text-xs leading-5 text-muted-foreground">Envie a primeira mensagem para {selectedCustomer.name}.</p></div>}
              {threadQuery.isError ? <p role="alert" className="rounded-lg bg-rose-50 p-3 text-xs text-rose-800">Não foi possível carregar as mensagens.</p> : null}
              <div ref={bottomRef} />
            </div>

            <form onSubmit={(event) => void sendMessage(event)} className="border-t border-border bg-white p-4 sm:p-5">
              <div className="flex items-end gap-3">
                <Textarea rows={2} className="min-h-12 resize-none" placeholder={serviceConnected ? `Escreva para ${selectedCustomer.name}… (Enter envia, Shift+Enter quebra linha)` : 'Conecte o WhatsApp para responder'} value={draft} onChange={(event) => setDraft(event.target.value)} onKeyDown={handleComposerKey} disabled={!serviceConnected || demo || sending} aria-label="Mensagem" />
                <Button type="submit" variant="whatsapp" size="icon" aria-label="Enviar mensagem" disabled={!draft.trim() || !serviceConnected || demo || sending}>{sending ? <LoaderCircle className="animate-spin" /> : <Send />}</Button>
              </div>
            </form>
          </> : <div className="grid flex-1 place-items-center p-8 text-center"><div><MessageCircle className="mx-auto size-10 text-muted-foreground/50" /><p className="mt-3 text-sm font-semibold">Selecione uma conversa</p><p className="mt-1 text-xs text-muted-foreground">Escolha um atendimento na fila ou inicie uma nova conversa.</p></div></div>}
        </section>

        {/* Contexto CRM */}
        <aside className="hidden border-l border-border bg-white p-5 xl:block">
          {selectedCustomer ? <CustomerContext customer={selectedCustomer} conversation={selectedConversation} /> : <p className="text-sm text-muted-foreground">Selecione uma conversa para ver o contexto do CRM.</p>}
        </aside>
      </Card>
    </div>
  )
}

function QueueItem({ conversation, customer, active, mine, onSelect }: { conversation: WhatsAppConversation; customer: CustomerWithLTV | undefined; active: boolean; mine: boolean; onSelect: () => void }) {
  const name = customer?.name ?? 'Cliente'
  const unread = conversation.unread_count > 0
  return (
    <button type="button" onClick={onSelect} className={`flex w-full items-center gap-3 border-b border-border/70 px-4 py-3 text-left transition-colors ${active ? 'bg-secondary/70' : 'hover:bg-muted/60'}`}>
      <AvatarMark name={name} />
      <span className="min-w-0 flex-1">
        <span className="flex items-center gap-1.5">
          <span className={`truncate text-sm ${unread ? 'font-bold text-foreground' : 'font-semibold text-foreground'}`}>{name}</span>
          {conversation.status === 'pending' ? <Clock3 className="size-3 shrink-0 text-amber-600" aria-label="Pendente" /> : null}
          {mine ? <UserCheck className="size-3 shrink-0 text-primary" aria-label="Com você" /> : null}
        </span>
        <span className={`mt-1 block truncate text-xs ${unread ? 'font-medium text-foreground' : 'text-muted-foreground'}`}>
          {conversation.last_direction === 'outbound' ? 'Você: ' : ''}{conversation.last_message_preview ?? customer?.phone ?? ''}
        </span>
      </span>
      <span className="flex shrink-0 flex-col items-end gap-1">
        {conversation.last_message_at ? <time className={`text-[10px] ${unread ? 'font-semibold text-[#169b72]' : 'text-muted-foreground'}`}>{formatQueueTime(conversation.last_message_at)}</time> : null}
        {unread ? <span className="min-w-5 rounded-full bg-[#169b72] px-1.5 py-0.5 text-center text-[10px] font-bold text-white">{conversation.unread_count > 99 ? '99+' : conversation.unread_count}</span> : null}
      </span>
    </button>
  )
}

function MessageBubble({ message, previous }: { message: Interaction; previous?: Interaction }) {
  const direction = message.metadata.direction
  const showDay = !previous || new Date(previous.created_at).toDateString() !== new Date(message.created_at).toDateString()
  const day = showDay ? <div className="flex justify-center py-1"><span className="rounded-full bg-white px-3 py-1 text-[10px] font-medium text-muted-foreground shadow-sm">{formatDay(message.created_at)}</span></div> : null

  // Registros manuais (botão "Abrir WhatsApp") não têm direção: mostrar como evento.
  if (direction !== 'inbound' && direction !== 'outbound') {
    return <>{day}<div className="flex justify-center"><span className="rounded-lg border border-dashed border-border bg-white/70 px-3 py-1.5 text-[11px] text-muted-foreground">{message.content} · {formatTime(message.created_at)}</span></div></>
  }
  const outbound = direction === 'outbound'
  return (
    <>
      {day}
      <div className={`flex ${outbound ? 'justify-end' : 'justify-start'}`}>
        <div className={`max-w-[85%] rounded-2xl px-4 py-2.5 shadow-sm sm:max-w-[70%] ${outbound ? 'rounded-br-md bg-gradient-to-br from-violet-600 to-fuchsia-600 text-white' : 'rounded-bl-md border border-border bg-white text-foreground'}`}>
          <p className="whitespace-pre-wrap break-words text-sm leading-6">{message.content}</p>
          <time className={`mt-1 block text-right text-[10px] ${outbound ? 'text-white/70' : 'text-muted-foreground'}`}>{formatTime(message.created_at)}</time>
        </div>
      </div>
    </>
  )
}

function CustomerContext({ customer, conversation }: { customer: CustomerWithLTV; conversation: WhatsAppConversation | null }) {
  return (
    <div className="space-y-5">
      <div>
        <p className="text-[11px] font-bold uppercase tracking-[0.14em] text-primary">Contexto CRM</p>
        <h2 className="mt-2 break-words text-base font-semibold">{customer.name}</h2>
        <p className="mt-1 break-all text-xs text-muted-foreground">{customer.phone}</p>
        {customer.email ? <p className="mt-0.5 break-all text-xs text-muted-foreground">{customer.email}</p> : null}
        <a href={`/app/clientes/${customer.id}`} className="mt-3 inline-flex items-center gap-1 text-xs font-semibold text-primary no-underline hover:underline">Abrir ficha completa <ArrowUpRight className="size-3.5" /></a>
      </div>
      <div className="grid grid-cols-2 gap-2">
        <Stat label="LTV" value={formatBRL(customer.ltv?.lifetime_value ?? 0)} />
        <Stat label="OS concluídas" value={String(customer.ltv?.completed_os ?? 0)} />
        <Stat label="Ticket médio" value={formatBRL(customer.ltv?.avg_ticket ?? 0)} />
        <Stat label="Origem" value={customer.source || '—'} />
      </div>
      <div>
        <p className="text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">Tags</p>
        {customer.tags.length ? <div className="mt-2 flex flex-wrap gap-1.5">{customer.tags.map((tag) => <span key={tag} className="rounded-full bg-secondary px-2 py-1 text-[10px] font-semibold text-secondary-foreground">{tag}</span>)}</div> : <p className="mt-1 text-xs text-muted-foreground">Nenhuma tag cadastrada.</p>}
      </div>
      {conversation ? <p className="border-t border-border pt-4 text-[11px] leading-5 text-muted-foreground">Atendimento iniciado em {new Date(conversation.created_at).toLocaleDateString('pt-BR')}. As mensagens ficam salvas na timeline do cliente.</p> : null}
    </div>
  )
}

function Stat({ label, value }: { label: string; value: string }) {
  return <div className="rounded-xl bg-[#f8f7fc] p-3"><p className="text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">{label}</p><p className="mt-1 truncate text-sm font-semibold">{value}</p></div>
}

function ListSkeleton() {
  return <div className="space-y-3 p-4">{[1, 2, 3].map((item) => <div key={item} className="h-14 animate-pulse rounded-lg bg-muted" />)}</div>
}

function EmptyList({ text }: { text: string }) {
  return <div className="p-6 text-center text-sm leading-6 text-muted-foreground">{text}</div>
}

function formatTime(value: string) {
  return new Date(value).toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' })
}

function formatQueueTime(value: string) {
  const date = new Date(value)
  const today = new Date()
  if (date.toDateString() === today.toDateString()) return formatTime(value)
  const yesterday = new Date(today.getTime() - 86_400_000)
  if (date.toDateString() === yesterday.toDateString()) return 'Ontem'
  return date.toLocaleDateString('pt-BR', { day: '2-digit', month: '2-digit' })
}

function formatDay(value: string) {
  const date = new Date(value)
  const today = new Date()
  if (date.toDateString() === today.toDateString()) return 'Hoje'
  if (date.toDateString() === new Date(today.getTime() - 86_400_000).toDateString()) return 'Ontem'
  return date.toLocaleDateString('pt-BR', { day: '2-digit', month: 'long', year: date.getFullYear() === today.getFullYear() ? undefined : 'numeric' })
}
