export type InteractionType =
  | 'whatsapp'
  | 'call'
  | 'email'
  | 'note'
  | 'os_created'
  | 'os_completed'

export interface Customer {
  id: string
  org_id: string
  name: string
  phone: string
  email: string | null
  document: string | null
  tags: string[]
  source: string | null
  notes: string | null
  pipeline_stage: BasicPipelineStage
  created_at: string
  updated_at: string
}

export type BasicPipelineStage = 'new' | 'active' | 'waiting' | 'closed'
export const BASIC_PIPELINE_STAGES: { key: BasicPipelineStage; label: string }[] = [
  { key: 'new', label: 'Novo' },
  { key: 'active', label: 'Em andamento' },
  { key: 'waiting', label: 'Aguardando' },
  { key: 'closed', label: 'Concluído' },
]

export interface Task {
  id: string
  org_id: string
  customer_id: string | null
  title: string
  description: string | null
  status: 'open' | 'completed' | 'canceled'
  priority: 'low' | 'normal' | 'high'
  due_at: string | null
  created_by: string | null
  created_at: string
  updated_at: string
}

export interface CustomerLTV {
  customer_id: string
  org_id: string
  lifetime_value: number | string
  completed_os: number
  avg_ticket: number | string
  last_interaction_at: string | null
}

export type CustomerWithLTV = Customer & { ltv: CustomerLTV | null }

export interface Interaction {
  id: string
  org_id: string
  customer_id: string
  type: InteractionType
  content: string | null
  author_id: string | null
  metadata: Record<string, unknown>
  created_at: string
}

export interface ServiceOrder {
  id: string
  org_id: string
  customer_id: string
  status: 'open' | 'in_progress' | 'waiting' | 'completed' | string
  total: number
  description: string | null
  created_at: string
  updated_at: string
}

export interface CustomerFormValues {
  name: string
  phone: string
  email: string
  document: string
  tags: string
  source: string
}

export type ConversationStatus = 'open' | 'pending' | 'resolved'

export interface WhatsAppConversation {
  id: string
  org_id: string
  customer_id: string
  status: ConversationStatus
  assigned_to: string | null
  unread_count: number
  last_message_at: string | null
  last_message_preview: string | null
  last_direction: 'inbound' | 'outbound' | null
  created_at: string
  updated_at: string
}
