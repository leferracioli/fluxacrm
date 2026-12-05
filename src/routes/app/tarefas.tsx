import { createFileRoute, Link } from '@tanstack/react-router'
import { Check, Circle, Plus } from 'lucide-react'
import { useState } from 'react'
import { Button } from '#/components/ui/button'
import { Input } from '#/components/ui/input'
import { useAuth } from '#/lib/auth-context'
import { useCustomers } from '#/lib/crm/queries'
import { useCompleteTask, useCreateTask, useTasks } from '#/lib/crm/operations'

export const Route = createFileRoute('/app/tarefas')({ component: TasksPage })

function TasksPage() {
  const { orgId, user, demo } = useAuth()
  const [showCompleted, setShowCompleted] = useState(false)
  const [title, setTitle] = useState('')
  const [customerId, setCustomerId] = useState('')
  const [dueAt, setDueAt] = useState('')
  const customers = useCustomers(orgId)
  const tasks = useTasks(orgId, showCompleted ? 'completed' : 'open')
  const createTask = useCreateTask(orgId, user?.id ?? null)
  const completeTask = useCompleteTask(orgId)

  async function handleCreate(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (!title.trim()) return
    await createTask.mutateAsync({
      title: title.trim(),
      description: null,
      customer_id: customerId || null,
      due_at: dueAt ? new Date(dueAt).toISOString() : null,
      priority: 'normal',
    })
    setTitle('')
    setCustomerId('')
    setDueAt('')
  }

  return (
    <div className="mx-auto max-w-5xl space-y-7">
      <header className="flex flex-col justify-between gap-4 sm:flex-row sm:items-end">
        <div><p className="text-xs font-bold uppercase tracking-[0.16em] text-primary">CRM padrão</p><h1 className="mt-2 text-3xl font-semibold tracking-tight">Tarefas</h1><p className="mt-2 text-sm text-muted-foreground">Acompanhe retornos e próximos passos da operação.</p></div>
        <div className="flex gap-2"><Button variant={showCompleted ? 'outline' : 'secondary'} onClick={() => setShowCompleted(false)}>Em aberto</Button><Button variant={showCompleted ? 'secondary' : 'outline'} onClick={() => setShowCompleted(true)}>Concluídas</Button></div>
      </header>

      {!showCompleted ? <form onSubmit={(event) => void handleCreate(event)} className="grid gap-3 rounded-xl border border-border bg-white p-4 shadow-sm md:grid-cols-[1.4fr_1fr_1fr_auto] md:items-end">
        <label className="space-y-1.5 text-xs font-medium text-muted-foreground">Nova tarefa<Input value={title} onChange={(event) => setTitle(event.target.value)} placeholder="Ex.: retornar para a cliente" maxLength={180} required /></label>
        <label className="space-y-1.5 text-xs font-medium text-muted-foreground">Contato relacionado<select value={customerId} onChange={(event) => setCustomerId(event.target.value)} className="h-10 w-full rounded-lg border border-input bg-white px-3 text-sm text-foreground"><option value="">Sem contato</option>{customers.data?.map((customer) => <option key={customer.id} value={customer.id}>{customer.name}</option>)}</select></label>
        <label className="space-y-1.5 text-xs font-medium text-muted-foreground">Prazo<input type="datetime-local" value={dueAt} onChange={(event) => setDueAt(event.target.value)} className="h-10 w-full rounded-lg border border-input bg-white px-3 text-sm text-foreground" /></label>
        <Button type="submit" disabled={demo || createTask.isPending || !title.trim()}><Plus className="size-4" /> Adicionar</Button>
      </form> : null}

      {tasks.isError ? <p className="rounded-xl border border-rose-200 bg-rose-50 p-4 text-sm text-rose-800">Não foi possível carregar tarefas. Aplique a migration do núcleo e confira a conexão Supabase.</p> : null}
      {tasks.isLoading ? <p className="text-sm text-muted-foreground">Carregando tarefas…</p> : tasks.data?.length ? <div className="space-y-2">{tasks.data.map((task) => {
        const customer = customers.data?.find((item) => item.id === task.customer_id)
        const overdue = task.status === 'open' && task.due_at && new Date(task.due_at).getTime() < Date.now()
        return <article key={task.id} className="flex items-center gap-3 rounded-xl border border-border bg-white p-4 shadow-sm">
          {!showCompleted ? <button type="button" disabled={demo || completeTask.isPending} onClick={() => completeTask.mutate(task.id)} aria-label={`Concluir: ${task.title}`} className="text-muted-foreground hover:text-primary"><Circle className="size-5" /></button> : <Check className="size-5 text-emerald-600" />}
          <div className="min-w-0 flex-1"><p className={`truncate text-sm font-semibold ${showCompleted ? 'text-muted-foreground line-through' : 'text-foreground'}`}>{task.title}</p><div className="mt-1 flex flex-wrap gap-x-3 gap-y-1 text-xs text-muted-foreground">{customer ? <Link to="/app/clientes/$id" params={{ id: customer.id }} className="text-primary">{customer.name}</Link> : null}{task.due_at ? <span className={overdue ? 'font-semibold text-rose-600' : ''}>{overdue ? 'Atrasada · ' : ''}{new Date(task.due_at).toLocaleString('pt-BR', { dateStyle: 'short', timeStyle: 'short' })}</span> : <span>Sem prazo</span>}</div></div>
        </article>
      })}</div> : <div className="rounded-xl border border-dashed border-border bg-white px-6 py-14 text-center"><h2 className="font-semibold">{showCompleted ? 'Nenhuma tarefa concluída ainda' : 'Tudo em dia'}</h2><p className="mt-1 text-sm text-muted-foreground">{showCompleted ? 'As tarefas concluídas aparecerão aqui.' : 'Adicione um próximo passo para não perder um retorno.'}</p></div>}
    </div>
  )
}
