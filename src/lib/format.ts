export const formatBRL = (value: number | string | null | undefined) =>
  new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' }).format(
    Number(value ?? 0),
  )

export const formatDate = (value: string | null | undefined, withTime = false) => {
  if (!value) return 'Sem registros'
  const date = new Date(value)
  if (Number.isNaN(date.getTime())) return 'Sem registros'
  return new Intl.DateTimeFormat('pt-BR', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    ...(withTime ? { hour: '2-digit', minute: '2-digit' } : {}),
  }).format(date)
}

export function normalizeBrazilPhone(value: string) {
  const digits = value.replace(/\D/g, '')
  if (!digits) return ''
  const international = digits.startsWith('55') && digits.length > 11 ? digits : `55${digits}`
  return `+${international}`
}

export function formatBrazilPhoneInput(value: string) {
  let digits = value.replace(/\D/g, '')
  const hasInternationalPrefix = value.trim().startsWith('+') || digits.length > 11
  if (digits.startsWith('55') && hasInternationalPrefix) digits = digits.slice(2)
  digits = digits.slice(0, 11)
  if (!digits) return ''
  const ddd = digits.slice(0, 2)
  const number = digits.slice(2)
  if (!number) return `(${ddd}`
  if (number.length <= 4) return `(${ddd}) ${number}`
  if (number.length <= 8) return `(${ddd}) ${number.slice(0, 4)}-${number.slice(4)}`
  return `(${ddd}) ${number.slice(0, 5)}-${number.slice(5)}`
}

export function whatsappHref(phone: string) {
  const digits = phone.replace(/\D/g, '')
  if (!digits) return '#'
  const international = digits.startsWith('55') && digits.length > 11 ? digits : `55${digits}`
  return `https://wa.me/${international}`
}

export function initials(name: string) {
  return name
    .trim()
    .split(/\s+/)
    .slice(0, 2)
    .map((part) => part[0]?.toLocaleUpperCase('pt-BR') ?? '')
    .join('')
}

export function relativeTime(value: string | null | undefined) {
  if (!value) return 'Sem interações'
  const ageDays = Math.floor((Date.now() - new Date(value).getTime()) / 86_400_000)
  if (ageDays < 1) return 'Hoje'
  if (ageDays === 1) return 'Ontem'
  if (ageDays < 30) return `Há ${ageDays} dias`
  if (ageDays < 60) return 'Há 1 mês'
  return `Há ${Math.floor(ageDays / 30)} meses`
}
