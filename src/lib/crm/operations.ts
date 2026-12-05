import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { toast } from 'sonner'
import { useAuth } from '#/lib/auth-context'
import { requireSupabase } from '#/lib/supabase'
import type { BasicPipelineStage, Customer, Task } from '#/types/crm'

export function useTasks(orgId: string | null, status: 'open' | 'completed' = 'open') {
  const { demo } = useAuth()
  return useQuery({
    queryKey: ['crm', orgId, 'tasks', status],
    enabled: Boolean(orgId),
    queryFn: async (): Promise<Task[]> => {
      if (!orgId) return []
      if (demo) return []
      const { data, error } = await requireSupabase()
        .from('tasks')
        .select('*')
        .eq('org_id', orgId)
        .eq('status', status)
        .order('due_at', { ascending: true, nullsFirst: false })
        .order('created_at', { ascending: false })
      if (error) throw error
      return (data ?? []) as Task[]
    },
  })
}

export function useCreateTask(orgId: string | null, userId: string | null) {
  const { demo } = useAuth()
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: async (input: Pick<Task, 'title' | 'description' | 'customer_id' | 'due_at' | 'priority'>) => {
      if (!orgId) throw new Error('A organização do usuário não foi identificada.')
      if (demo) throw new Error('A demonstração é somente leitura.')
      const { error } = await requireSupabase().from('tasks').insert({
        ...input,
        org_id: orgId,
        created_by: userId,
      })
      if (error) throw error
    },
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: ['crm', orgId, 'tasks'] })
    },
    onError: () => toast.error('Não foi possível criar a tarefa.'),
  })
}

export function useCompleteTask(orgId: string | null) {
  const { demo } = useAuth()
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: async (taskId: string) => {
      if (!orgId) throw new Error('A organização do usuário não foi identificada.')
      if (demo) throw new Error('A demonstração é somente leitura.')
      const { error } = await requireSupabase().from('tasks')
        .update({ status: 'completed', updated_at: new Date().toISOString() })
        .eq('org_id', orgId)
        .eq('id', taskId)
      if (error) throw error
    },
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: ['crm', orgId, 'tasks'] })
    },
    onError: () => toast.error('Não foi possível concluir a tarefa.'),
  })
}

export function useBasicFunnel(orgId: string | null) {
  const { demo } = useAuth()
  return useQuery({
    queryKey: ['crm', orgId, 'basic-funnel'],
    enabled: Boolean(orgId),
    queryFn: async (): Promise<Customer[]> => {
      if (!orgId) return []
      if (demo) {
        const { demoCustomers } = await import('#/lib/crm/demo-data')
        return demoCustomers.map((customer, index) => ({
          ...customer,
          pipeline_stage: (['new', 'active', 'waiting', 'closed'] as const)[index % 4],
        })) as Customer[]
      }
      const { data, error } = await requireSupabase()
        .from('customers')
        .select('*')
        .eq('org_id', orgId)
        .order('updated_at', { ascending: false })
      if (error) throw error
      return (data ?? []) as Customer[]
    },
  })
}

export function useMoveFunnelCustomer(orgId: string | null) {
  const { demo } = useAuth()
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: async ({ customerId, stage }: { customerId: string; stage: BasicPipelineStage }) => {
      if (!orgId) throw new Error('A organização do usuário não foi identificada.')
      if (demo) throw new Error('A demonstração é somente leitura.')
      const { error } = await requireSupabase().from('customers')
        .update({ pipeline_stage: stage, updated_at: new Date().toISOString() })
        .eq('org_id', orgId)
        .eq('id', customerId)
      if (error) throw error
    },
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: ['crm', orgId, 'basic-funnel'] })
      await queryClient.invalidateQueries({ queryKey: ['crm', orgId, 'customers'] })
    },
    onError: () => toast.error('Não foi possível mover o contato no funil.'),
  })
}
