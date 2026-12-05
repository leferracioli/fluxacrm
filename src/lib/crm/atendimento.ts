import { useEffect } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useAuth } from '#/lib/auth-context'
import { requireSupabase, supabase } from '#/lib/supabase'
import { DEMO_ORG_ID } from '#/lib/crm/demo-config'
import type { ConversationStatus, Interaction, WhatsAppConversation } from '#/types/crm'

export const atendimentoKeys = {
  conversations: (orgId: string) => ['crm', orgId, 'whatsapp-conversations'] as const,
  thread: (orgId: string, customerId: string) => ['crm', orgId, 'whatsapp-thread', customerId] as const,
}

function isDemo(demo: boolean, orgId: string | null) {
  return import.meta.env.DEV && demo && orgId === DEMO_ORG_ID
}

/** Fila de atendimento: uma conversa por cliente, mantida pelo banco a cada mensagem do WhatsApp. */
export function useConversations(orgId: string | null) {
  const { demo } = useAuth()
  return useQuery({
    queryKey: atendimentoKeys.conversations(orgId ?? ''),
    enabled: Boolean(orgId),
    queryFn: async (): Promise<WhatsAppConversation[]> => {
      if (!orgId) return []
      if (isDemo(demo, orgId)) {
        const { demoInteractions } = await import('#/lib/crm/demo-data')
        return demoInteractions
          .filter((item) => item.type === 'whatsapp')
          .map((item) => ({
            id: `demo-${item.customer_id}`,
            org_id: orgId,
            customer_id: item.customer_id,
            status: 'open' as const,
            assigned_to: null,
            unread_count: 0,
            last_message_at: item.created_at,
            last_message_preview: item.content,
            last_direction: 'outbound' as const,
            created_at: item.created_at,
            updated_at: item.created_at,
          }))
      }
      const { data, error } = await requireSupabase()
        .from('whatsapp_conversations')
        .select('*')
        .eq('org_id', orgId)
        .order('last_message_at', { ascending: false, nullsFirst: false })
        .limit(500)
      if (error) throw error
      return data as WhatsAppConversation[]
    },
  })
}

/** Mensagens WhatsApp de um cliente, em ordem cronológica. */
export function useThread(orgId: string | null, customerId: string | null) {
  const { demo } = useAuth()
  return useQuery({
    queryKey: atendimentoKeys.thread(orgId ?? '', customerId ?? ''),
    enabled: Boolean(orgId && customerId),
    queryFn: async (): Promise<Interaction[]> => {
      if (!orgId || !customerId) return []
      if (isDemo(demo, orgId)) {
        const { demoInteractions } = await import('#/lib/crm/demo-data')
        return demoInteractions.filter((item) => item.type === 'whatsapp' && item.customer_id === customerId)
      }
      const { data, error } = await requireSupabase()
        .from('interactions')
        .select('*')
        .eq('org_id', orgId)
        .eq('customer_id', customerId)
        .eq('type', 'whatsapp')
        .order('created_at', { ascending: false })
        .limit(300)
      if (error) throw error
      return (data as Interaction[]).reverse()
    },
  })
}

type ConversationPatch = Partial<Pick<WhatsAppConversation, 'status' | 'assigned_to' | 'unread_count'>>

export function useUpdateConversation(orgId: string | null) {
  const { demo } = useAuth()
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: async ({ customerId, patch }: { customerId: string; patch: ConversationPatch }) => {
      if (!orgId) throw new Error('A organização do usuário não foi identificada.')
      if (isDemo(demo, orgId)) throw new Error('A demonstração é somente leitura.')
      const client = requireSupabase()
      const { data, error } = await client
        .from('whatsapp_conversations')
        .update({ ...patch, updated_at: new Date().toISOString() })
        .eq('org_id', orgId)
        .eq('customer_id', customerId)
        .select('id')
      if (error) throw error
      // Conversa iniciada pelo atendente ainda sem mensagens: cria o registro.
      if (!data?.length) {
        const { error: insertError } = await client.from('whatsapp_conversations').insert({
          org_id: orgId,
          customer_id: customerId,
          status: (patch.status ?? 'open') as ConversationStatus,
          assigned_to: patch.assigned_to ?? null,
        })
        if (insertError && insertError.code !== '23505') throw insertError
      }
    },
    onMutate: async ({ customerId, patch }) => {
      const key = atendimentoKeys.conversations(orgId ?? '')
      await queryClient.cancelQueries({ queryKey: key })
      const previous = queryClient.getQueryData<WhatsAppConversation[]>(key)
      queryClient.setQueryData<WhatsAppConversation[]>(key, (current) =>
        current?.map((item) => (item.customer_id === customerId ? { ...item, ...patch } : item)))
      return { previous }
    },
    onError: (_error, _input, context) => {
      if (context?.previous) queryClient.setQueryData(atendimentoKeys.conversations(orgId ?? ''), context.previous)
    },
    onSettled: () => queryClient.invalidateQueries({ queryKey: atendimentoKeys.conversations(orgId ?? '') }),
  })
}

/** Atualiza fila e conversa aberta em tempo real (Supabase Realtime). */
export function useAtendimentoRealtime(orgId: string | null) {
  const { demo } = useAuth()
  const queryClient = useQueryClient()
  useEffect(() => {
    if (!orgId || demo || !supabase) return
    const client = supabase
    const filter = `org_id=eq.${orgId}`
    const channel = client
      .channel(`fluxa-atendimento-${orgId}`)
      .on('postgres_changes', { event: '*', schema: 'public', table: 'whatsapp_conversations', filter }, () => {
        void queryClient.invalidateQueries({ queryKey: atendimentoKeys.conversations(orgId) })
      })
      .on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'interactions', filter }, (payload) => {
        const row = payload.new as Partial<Interaction>
        if (row.customer_id) void queryClient.invalidateQueries({ queryKey: atendimentoKeys.thread(orgId, row.customer_id) })
        void queryClient.invalidateQueries({ queryKey: atendimentoKeys.conversations(orgId) })
        void queryClient.invalidateQueries({ queryKey: ['crm', orgId, 'customers'] })
      })
      .subscribe()
    // Rede de segurança caso o Realtime caia: revalida a fila periodicamente.
    const timer = window.setInterval(() => {
      void queryClient.invalidateQueries({ queryKey: atendimentoKeys.conversations(orgId) })
    }, 30_000)
    return () => {
      window.clearInterval(timer)
      void client.removeChannel(channel)
    }
  }, [demo, orgId, queryClient])
}
