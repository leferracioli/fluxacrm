import type { Customer, CustomerLTV, Interaction, ServiceOrder } from '#/types/crm'
import { DEMO_ORG_ID } from '#/lib/crm/demo-config'

const now = Date.now()
const daysAgo = (days: number) => new Date(now - days * 86_400_000).toISOString()

export const demoCustomers: Customer[] = [
  {
    id: '11111111-0000-0000-0000-000000000001', org_id: DEMO_ORG_ID,
    name: 'Carlos Menezes', phone: '+5511999990001', email: 'carlos@autocenter.com', document: null,
    tags: ['vip', 'recorrente'], source: 'indicação', notes: null, pipeline_stage: 'new',
    created_at: daysAgo(180), updated_at: daysAgo(4),
  },
  {
    id: '11111111-0000-0000-0000-000000000002', org_id: DEMO_ORG_ID,
    name: 'Renata Lopes', phone: '+5511999990002', email: 'renata@estetica.com', document: null,
    tags: ['vip'], source: 'Instagram', notes: null, pipeline_stage: 'active',
    created_at: daysAgo(140), updated_at: daysAgo(12),
  },
  {
    id: '11111111-0000-0000-0000-000000000003', org_id: DEMO_ORG_ID,
    name: 'Diego Araújo', phone: '+5511999990003', email: 'diego@tecnofix.com', document: null,
    tags: ['recorrente'], source: 'portal', notes: null, pipeline_stage: 'waiting',
    created_at: daysAgo(95), updated_at: daysAgo(60),
  },
  {
    id: '11111111-0000-0000-0000-000000000004', org_id: DEMO_ORG_ID,
    name: 'Marina Silva', phone: '+5511999990004', email: 'marina@email.com', document: null,
    tags: [], source: 'indicação', notes: null, pipeline_stage: 'closed',
    created_at: daysAgo(80), updated_at: daysAgo(42),
  },
  {
    id: '11111111-0000-0000-0000-000000000005', org_id: DEMO_ORG_ID,
    name: 'Paulo Santos', phone: '+5511999990005', email: 'paulo@email.com', document: null,
    tags: ['inadimplente'], source: 'Instagram', notes: null, pipeline_stage: 'new',
    created_at: daysAgo(55), updated_at: daysAgo(55),
  },
]

export const demoLtv: CustomerLTV[] = [
  { customer_id: demoCustomers[0].id, org_id: DEMO_ORG_ID, lifetime_value: 2350, completed_os: 2, avg_ticket: 1175, last_interaction_at: daysAgo(4) },
  { customer_id: demoCustomers[1].id, org_id: DEMO_ORG_ID, lifetime_value: 3200, completed_os: 1, avg_ticket: 3200, last_interaction_at: daysAgo(12) },
  { customer_id: demoCustomers[2].id, org_id: DEMO_ORG_ID, lifetime_value: 0, completed_os: 0, avg_ticket: 0, last_interaction_at: daysAgo(60) },
  { customer_id: demoCustomers[3].id, org_id: DEMO_ORG_ID, lifetime_value: 0, completed_os: 0, avg_ticket: 0, last_interaction_at: daysAgo(42) },
  { customer_id: demoCustomers[4].id, org_id: DEMO_ORG_ID, lifetime_value: 0, completed_os: 0, avg_ticket: 0, last_interaction_at: daysAgo(55) },
]

export const demoInteractions: Interaction[] = [
  {
    id: '33333333-0000-0000-0000-000000000001', org_id: DEMO_ORG_ID,
    customer_id: demoCustomers[3].id, type: 'note',
    content: 'Último contato registrado. Vale retomar a conversa.', author_id: null, metadata: {}, created_at: daysAgo(42),
  },
  {
    id: '33333333-0000-0000-0000-000000000002', org_id: DEMO_ORG_ID,
    customer_id: demoCustomers[4].id, type: 'note',
    content: 'Cliente sem contato recente.', author_id: null, metadata: {}, created_at: daysAgo(55),
  },
  {
    id: '33333333-0000-0000-0000-000000000003', org_id: DEMO_ORG_ID,
    customer_id: demoCustomers[0].id, type: 'note',
    content: 'Prefere agendamento pela manhã. Fazer acompanhamento após a revisão.', author_id: null, metadata: {}, created_at: daysAgo(4),
  },
  {
    id: '33333333-0000-0000-0000-000000000004', org_id: DEMO_ORG_ID,
    customer_id: demoCustomers[1].id, type: 'whatsapp',
    content: 'Confirmação do atendimento enviada pelo WhatsApp.', author_id: null, metadata: {}, created_at: daysAgo(12),
  },
]

export const demoServiceOrders: ServiceOrder[] = [
  {
    id: '22222222-0000-0000-0000-000000000001', org_id: DEMO_ORG_ID, customer_id: demoCustomers[0].id,
    status: 'completed', total: 1500, description: 'Revisão completa', created_at: daysAgo(20), updated_at: daysAgo(18),
  },
  {
    id: '22222222-0000-0000-0000-000000000002', org_id: DEMO_ORG_ID, customer_id: demoCustomers[0].id,
    status: 'completed', total: 850, description: 'Troca de óleo', created_at: daysAgo(5), updated_at: daysAgo(4),
  },
  {
    id: '22222222-0000-0000-0000-000000000003', org_id: DEMO_ORG_ID, customer_id: demoCustomers[1].id,
    status: 'completed', total: 3200, description: 'Harmonização facial', created_at: daysAgo(14), updated_at: daysAgo(12),
  },
]
