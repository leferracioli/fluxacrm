import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { toast } from 'sonner'
import { useAuth } from '#/lib/auth-context'
import { requireSupabase } from '#/lib/supabase'
import { DEMO_ORG_ID } from '#/lib/crm/demo-config'
import type { Customer, CustomerLTV, CustomerWithLTV, Interaction, ServiceOrder } from '#/types/crm'

export const crmKeys = {
  customers: (orgId: string) => ['crm', orgId, 'customers'] as const,
  customer: (orgId: string, customerId: string) => ['crm', orgId, 'customer', customerId] as const,
  interactions: (orgId: string, customerId: string) => ['crm', orgId, 'interactions', customerId] as const,
  serviceOrder: (orgId: string, orderId: string) => ['crm', orgId, 'service-order', orderId] as const,
}

export function useCustomers(orgId: string | null) {
  const { demo } = useAuth()
  return useQuery({
    queryKey: ['crm', orgId, 'customers'],
    enabled: Boolean(orgId),
    queryFn: async (): Promise<CustomerWithLTV[]> => {
      if (!orgId) return []
      if (import.meta.env.DEV && demo && orgId === DEMO_ORG_ID) {
        const { demoCustomers, demoLtv } = await import('#/lib/crm/demo-data')
        const stats = new Map<string, CustomerLTV>(demoLtv.map((row) => [row.customer_id, row]))
        return demoCustomers.map((customer) => ({ ...customer, ltv: stats.get(customer.id) ?? null }))
      }
      const client = requireSupabase()
      const [customerResponse, ltvResponse] = await Promise.all([
        client.from('customers').select('*').eq('org_id', orgId).order('name'),
        client.from('customer_ltv').select('*').eq('org_id', orgId),
      ])
      if (customerResponse.error) throw customerResponse.error
      if (ltvResponse.error) throw ltvResponse.error
      const stats = new Map<string, CustomerLTV>(
        (ltvResponse.data as CustomerLTV[]).map((row) => [row.customer_id, row]),
      )
      return (customerResponse.data as Customer[]).map((customer) => ({
        ...customer,
        ltv: stats.get(customer.id) ?? null,
      }))
    },
  })
}

export function useCustomerDetail(orgId: string | null, customerId: string) {
  const { demo } = useAuth()
  return useQuery({
    queryKey: crmKeys.customer(orgId ?? '', customerId),
    enabled: Boolean(orgId && customerId),
    queryFn: async () => {
      if (!orgId) throw new Error('A organização do usuário não foi identificada.')
      if (import.meta.env.DEV && demo && orgId === DEMO_ORG_ID) {
        const { demoCustomers, demoInteractions, demoLtv } = await import('#/lib/crm/demo-data')
        return {
          customer: demoCustomers.find((item) => item.id === customerId) ?? null,
          ltv: demoLtv.find((item) => item.customer_id === customerId) ?? null,
          interactions: demoInteractions.filter((item) => item.customer_id === customerId).sort((a, b) => b.created_at.localeCompare(a.created_at)),
        }
      }
      const client = requireSupabase()
      const [customerResponse, ltvResponse, interactionsResponse] = await Promise.all([
        client.from('customers').select('*').eq('org_id', orgId).eq('id', customerId).maybeSingle(),
        client.from('customer_ltv').select('*').eq('org_id', orgId).eq('customer_id', customerId).maybeSingle(),
        client.from('interactions').select('*').eq('org_id', orgId).eq('customer_id', customerId).order('created_at', { ascending: false }),
      ])
      if (customerResponse.error) throw customerResponse.error
      if (ltvResponse.error) throw ltvResponse.error
      if (interactionsResponse.error) throw interactionsResponse.error
      return {
        customer: customerResponse.data as Customer | null,
        ltv: ltvResponse.data as CustomerLTV | null,
        interactions: interactionsResponse.data as Interaction[],
      }
    },
  })
}

export function useCreateCustomer(orgId: string | null) {
  const { demo } = useAuth()
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: async (input: Omit<Customer, 'id' | 'created_at' | 'updated_at' | 'pipeline_stage'> & { pipeline_stage?: Customer['pipeline_stage'] }) => {
      if (!orgId) throw new Error('A organização do usuário não foi identificada.')
      if (import.meta.env.DEV && demo && orgId === DEMO_ORG_ID) throw new Error('Esta demonstração é somente leitura; nenhum dado foi salvo.')
      const { data, error } = await requireSupabase()
        .from('customers')
        .insert({ ...input, org_id: orgId })
        .select('id')
        .single()
      if (error) throw error
      return data as { id: string }
    },
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: ['crm', orgId, 'customers'] })
    },
  })
}

export function useCreateNote(orgId: string | null, customerId: string, authorId: string | null) {
  const { demo } = useAuth()
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: async (content: string) => {
      if (!orgId) throw new Error('A organização do usuário não foi identificada.')
      if (import.meta.env.DEV && demo && orgId === DEMO_ORG_ID) throw new Error('Esta demonstração é somente leitura; nenhum dado foi salvo.')
      const { error } = await requireSupabase().from('interactions').insert({
        org_id: orgId,
        customer_id: customerId,
        type: 'note',
        content,
        author_id: authorId,
        metadata: {},
      })
      if (error) throw error
    },
    onSuccess: async () => {
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: crmKeys.interactions(orgId ?? '', customerId) }),
        queryClient.invalidateQueries({ queryKey: crmKeys.customer(orgId ?? '', customerId) }),
        queryClient.invalidateQueries({ queryKey: ['crm', orgId, 'customers'] }),
      ])
    },
  })
}

export function useLogContactInteraction(orgId: string | null, authorId: string | null) {
  const { demo } = useAuth()
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: async (input: { customerId: string; type: 'whatsapp' | 'call'; content: string }) => {
      if (!orgId) throw new Error('A organização do usuário não foi identificada.')
      if (import.meta.env.DEV && demo && orgId === DEMO_ORG_ID) return
      const { error } = await requireSupabase().from('interactions').insert({
        org_id: orgId,
        customer_id: input.customerId,
        type: input.type,
        content: input.content,
        author_id: authorId,
        metadata: {},
      })
      if (error) throw error
    },
    onSuccess: async (_data, input) => {
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: crmKeys.interactions(orgId ?? '', input.customerId) }),
        queryClient.invalidateQueries({ queryKey: crmKeys.customer(orgId ?? '', input.customerId) }),
        queryClient.invalidateQueries({ queryKey: ['crm', orgId, 'customers'] }),
      ])
    },
    onError: () => toast.error('Não foi possível registrar a interação; o link continuará disponível.'),
  })
}

export function useUpdateCustomerTags(orgId: string | null, customerId: string) {
  const { demo } = useAuth()
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: async (tags: string[]) => {
      if (!orgId) throw new Error('A organização do usuário não foi identificada.')
      if (import.meta.env.DEV && demo && orgId === DEMO_ORG_ID) throw new Error('Esta demonstração é somente leitura; nenhuma alteração foi salva.')
      const { error } = await requireSupabase()
        .from('customers')
        .update({ tags, updated_at: new Date().toISOString() })
        .eq('org_id', orgId)
        .eq('id', customerId)
      if (error) throw error
    },
    onSuccess: async () => {
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: crmKeys.customer(orgId ?? '', customerId) }),
        queryClient.invalidateQueries({ queryKey: ['crm', orgId, 'customers'] }),
      ])
    },
  })
}

export function useServiceOrder(orgId: string | null, orderId: string) {
  const { demo } = useAuth()
  return useQuery({
    queryKey: crmKeys.serviceOrder(orgId ?? '', orderId),
    enabled: Boolean(orgId && orderId),
    queryFn: async () => {
      if (!orgId) throw new Error('A organização do usuário não foi identificada.')
      if (import.meta.env.DEV && demo && orgId === DEMO_ORG_ID) {
        const { demoServiceOrders } = await import('#/lib/crm/demo-data')
        return demoServiceOrders.find((item) => item.id === orderId) ?? null
      }
      const { data, error } = await requireSupabase()
        .from('service_orders')
        .select('*')
        .eq('org_id', orgId)
        .eq('id', orderId)
        .maybeSingle()
      if (error) throw error
      return data as ServiceOrder | null
    },
  })
}
