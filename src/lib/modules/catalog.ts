export type ModuleKey = 'agenda' | 'courses' | 'custom_funnels'

export interface ProductModule {
  key: ModuleKey
  name: string
  description: string
  status: 'planned' | 'in_development' | 'available'
}

/** Product-owned catalog. Entitlements control access; this catalog does not grant it. */
export const MODULE_CATALOG: Record<ModuleKey, ProductModule> = {
  agenda: {
    key: 'agenda',
    name: 'Agenda',
    description: 'Organize horários, atendimentos e disponibilidade da equipe.',
    status: 'planned',
  },
  courses: {
    key: 'courses',
    name: 'Cursos',
    description: 'Gerencie turmas, datas, vagas e progresso de captação.',
    status: 'planned',
  },
  custom_funnels: {
    key: 'custom_funnels',
    name: 'Funis personalizados',
    description: 'Configure jornadas e etapas diferentes para cada público.',
    status: 'planned',
  },
}

export const BASE_CAPABILITIES = [
  'crm',
  'customer_service',
  'tasks',
  'basic_funnel',
  'operations_overview',
] as const
