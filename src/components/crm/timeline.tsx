import { Link } from '@tanstack/react-router'
import { CheckCircle2, ClipboardList, Mail, MessageCircle, PhoneCall, StickyNote } from 'lucide-react'
import { Badge } from '#/components/ui/badge'
import { formatDate } from '#/lib/format'
import type { Interaction } from '#/types/crm'

const interactionStyle = {
  note: { label: 'Nota', Icon: StickyNote, color: 'border-l-violet-400', icon: 'bg-violet-50 text-violet-600' },
  whatsapp: { label: 'WhatsApp', Icon: MessageCircle, color: 'border-l-emerald-400', icon: 'bg-emerald-50 text-emerald-600' },
  call: { label: 'Ligação', Icon: PhoneCall, color: 'border-l-blue-400', icon: 'bg-blue-50 text-blue-600' },
  email: { label: 'E-mail', Icon: Mail, color: 'border-l-cyan-400', icon: 'bg-cyan-50 text-cyan-700' },
  os_created: { label: 'OS criada', Icon: ClipboardList, color: 'border-l-amber-400', icon: 'bg-amber-50 text-amber-700' },
  os_completed: { label: 'OS concluída', Icon: CheckCircle2, color: 'border-l-emerald-500', icon: 'bg-emerald-50 text-emerald-700' },
} satisfies Record<Interaction['type'], { label: string; Icon: typeof StickyNote; color: string; icon: string }>

export function Timeline({ interactions }: { interactions: Interaction[] }) {
  if (!interactions.length) {
    return (
      <div className="rounded-xl border border-dashed border-border px-5 py-10 text-center">
        <div className="mx-auto mb-3 flex size-11 items-center justify-center rounded-full bg-secondary text-primary"><StickyNote className="size-5" /></div>
        <p className="text-sm font-medium text-foreground">Ainda não há interações</p>
        <p className="mt-1 text-xs text-muted-foreground">Registre uma nota para iniciar o histórico deste cliente.</p>
      </div>
    )
  }

  return (
    <ol className="space-y-0">
      {interactions.map((interaction, index) => {
        const config = interactionStyle[interaction.type]
        const Icon = config.Icon
        const osId = typeof interaction.metadata?.os_id === 'string' ? interaction.metadata.os_id : null
        return (
          <li key={interaction.id} className={`relative pb-6 pl-12 ${index === interactions.length - 1 ? '' : 'border-l-2'} ${config.color}`}>
            <span className={`absolute -left-[18px] top-0 flex size-9 items-center justify-center rounded-full border-4 border-white ${config.icon}`}>
              <Icon className="size-4" />
            </span>
            <div className="flex flex-wrap items-center gap-2">
              <span className="text-sm font-semibold text-foreground">{config.label}</span>
              <span className="text-xs text-muted-foreground">{formatDate(interaction.created_at, true)}</span>
              {interaction.type === 'os_completed' ? <Badge variant="success">Concluída</Badge> : null}
            </div>
            {interaction.content ? <p className="mt-2 whitespace-pre-wrap text-sm leading-6 text-muted-foreground">{interaction.content}</p> : null}
            {osId ? (
              <Link to="/app/ordens/$id" params={{ id: osId }} className="mt-2 inline-flex text-xs font-semibold text-primary no-underline hover:underline">
                Ver ordem de serviço
              </Link>
            ) : null}
          </li>
        )
      })}
    </ol>
  )
}
