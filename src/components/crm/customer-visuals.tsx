import { initials } from '#/lib/format'

const palette = [
  'from-violet-500 to-fuchsia-500',
  'from-sky-500 to-indigo-500',
  'from-emerald-500 to-teal-500',
  'from-amber-500 to-orange-500',
  'from-pink-500 to-rose-500',
]

export function AvatarMark({ name, className = '' }: { name: string; className?: string }) {
  const index = name.length % palette.length
  return <span className={`flex size-9 shrink-0 items-center justify-center rounded-full bg-gradient-to-br ${palette[index]} text-[11px] font-bold text-white ${className}`}>{initials(name)}</span>
}
