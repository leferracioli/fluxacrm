export type WhatsAppServiceStatus = {
  configured?: boolean
  status: 'connected' | 'qr_required' | 'connecting' | 'disconnected' | string
  connected: boolean
  phone: string | null
}

const configuredServiceBaseUrl = import.meta.env.VITE_WHATSAPP_SERVICE_URL?.trim().replace(/\/+$/, '') ?? ''
const serviceBaseUrl = import.meta.env.DEV && configuredServiceBaseUrl
  ? '/__whatsapp-service'
  : configuredServiceBaseUrl

export function isWhatsAppServiceConfigured() {
  return Boolean(serviceBaseUrl)
}

export async function whatsappServiceRequest<T>(
  path: string,
  options: { method?: 'GET' | 'POST'; body?: unknown; signal?: AbortSignal } = {},
): Promise<T> {
  if (!serviceBaseUrl) throw new Error('Configure VITE_WHATSAPP_SERVICE_URL para conectar o microserviço Baileys.')

  let response: Response
  try {
    response = await fetch(`${serviceBaseUrl}${path}`, {
      method: options.method ?? 'GET',
      headers: options.body === undefined ? undefined : { 'Content-Type': 'application/json' },
      body: options.body === undefined ? undefined : JSON.stringify(options.body),
      signal: options.signal,
    })
  } catch {
    throw new Error('Não foi possível alcançar o serviço local. Confirme se ele está rodando e abra o Fluxa no mesmo computador.')
  }

  let payload: unknown = null
  try { payload = await response.json() as unknown } catch { /* resposta vazia */ }
  if (!response.ok) {
    const message = typeof payload === 'object' && payload !== null && 'error' in payload
      ? String((payload as { error: unknown }).error)
      : 'O serviço WhatsApp retornou um erro.'
    throw new Error(message)
  }
  return payload as T
}
