import { Buffer } from 'node:buffer'
import { randomBytes, timingSafeEqual } from 'node:crypto'
import { env } from 'node:process'
import { createClient, type SupabaseClient, type User } from '@supabase/supabase-js'

const WEBHOOK_SECRET_HEADER = 'x-fluxa-webhook-secret'
const E164_PATTERN = /^\+[1-9][0-9]{7,14}$/
const UUID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i

type JsonRecord = Record<string, unknown>
type SupabaseAdmin = SupabaseClient

type InstanceRecord = {
  id: string
  org_id: string
  instance_name: string
  status: 'disconnected' | 'connecting' | 'connected' | 'error'
  qr_code_base64: string | null
  connected_at: string | null
  webhook_secret: string
}

type AuthContext = { user: User; orgId: string; admin: SupabaseAdmin }

export class WhatsAppApiError extends Error {
  constructor(readonly status: number, readonly code: string, message: string) {
    super(message)
    this.name = 'WhatsAppApiError'
  }
}

export async function runWhatsAppRoute(action: () => Promise<Response>): Promise<Response> {
  try {
    return await action()
  } catch (error) {
    if (error instanceof WhatsAppApiError) {
      return Response.json(
        { error: { code: error.code, message: error.message } },
        { status: error.status, headers: { 'Cache-Control': 'no-store' } },
      )
    }
    console.error('Erro interno em rota WhatsApp:', error instanceof Error ? error.name : 'unknown')
    return Response.json(
      { error: { code: 'INTERNAL_ERROR', message: 'Ocorreu um erro interno no servidor.' } },
      { status: 500, headers: { 'Cache-Control': 'no-store' } },
    )
  }
}

export async function getWhatsAppServiceConfig(request: Request): Promise<Response> {
  const { orgId, admin } = await authenticateWhatsAppRequest(request)
  const webhookUrl = getWebhookUrl(request.url)
  const instanceName = `fluxa-${orgId}`

  const { data: existing, error: lookupError } = await admin
    .from('whatsapp_instances')
    .select('id,org_id,instance_name,status,qr_code_base64,connected_at,webhook_secret')
    .eq('org_id', orgId)
    .maybeSingle()
  if (lookupError) {
    throw new WhatsAppApiError(500, 'DATABASE_ERROR', 'Não foi possível consultar a configuração WhatsApp.')
  }

  let instance: InstanceRecord
  if (existing) {
    const row = existing as InstanceRecord
    if (row.instance_name === instanceName) {
      instance = row
    } else {
      const { data, error } = await admin
        .from('whatsapp_instances')
        .update({ instance_name: instanceName, status: 'disconnected' })
        .eq('id', row.id)
        .eq('org_id', orgId)
        .select('id,org_id,instance_name,status,qr_code_base64,connected_at,webhook_secret')
        .single()
      if (error) throw new WhatsAppApiError(500, 'DATABASE_ERROR', 'Não foi possível atualizar a instância local do WhatsApp.')
      instance = data as InstanceRecord
    }
  } else {
    const { data, error } = await admin
      .from('whatsapp_instances')
      .insert({
        org_id: orgId,
        instance_name: instanceName,
        status: 'disconnected',
        webhook_secret: randomBytes(32).toString('hex'),
      })
      .select('id,org_id,instance_name,status,qr_code_base64,connected_at,webhook_secret')
      .single()
    if (error) {
      if (error.code === '23505') {
        throw new WhatsAppApiError(409, 'INSTANCE_CONFLICT', 'A configuração WhatsApp foi criada em outra sessão. Atualize e tente novamente.')
      }
      throw new WhatsAppApiError(500, 'DATABASE_ERROR', 'Não foi possível criar a configuração WhatsApp.')
    }
    instance = data as InstanceRecord
  }

  return Response.json(
    {
      instanceName: instance.instance_name,
      webhookSecret: instance.webhook_secret,
      webhookUrl,
    },
    { headers: { 'Cache-Control': 'no-store' } },
  )
}

export async function receiveBaileysWebhook(request: Request): Promise<Response> {
  const suppliedSecret = request.headers.get(WEBHOOK_SECRET_HEADER)
  if (!suppliedSecret || suppliedSecret.length > 256) {
    throw new WhatsAppApiError(401, 'INVALID_WEBHOOK_AUTH', 'Autenticação do webhook inválida.')
  }

  const payload = asRecord(await readJsonBody(request, 256 * 1024))
  const instanceName = stringValue(payload?.instance)
  if (!payload || !instanceName || instanceName.length > 128) {
    throw new WhatsAppApiError(400, 'INVALID_WEBHOOK_PAYLOAD', 'O webhook enviado pelo serviço WhatsApp não tem o formato esperado.')
  }

  const { admin } = getAdminClient()
  const { data: instance, error } = await admin
    .from('whatsapp_instances')
    .select('id,org_id,instance_name,status,qr_code_base64,connected_at,webhook_secret')
    .eq('instance_name', instanceName)
    .maybeSingle()
  if (error) throw new WhatsAppApiError(500, 'DATABASE_ERROR', 'Não foi possível autenticar o webhook do serviço WhatsApp.')
  if (!instance || !secureEqual(suppliedSecret, (instance as InstanceRecord).webhook_secret)) {
    throw new WhatsAppApiError(401, 'INVALID_WEBHOOK_AUTH', 'Autenticação do webhook inválida.')
  }

  const event = stringValue(payload.event)?.toUpperCase()
  if (event === 'CONNECTION_UPDATE') {
    await updateInstanceStatus(admin, instance as InstanceRecord, asRecord(payload.data))
    return Response.json({ ok: true }, { headers: { 'Cache-Control': 'no-store' } })
  }
  if (event !== 'MESSAGES_UPSERT' && event !== 'MESSAGE_SENT') {
    return Response.json({ ok: true, ignored: true }, { headers: { 'Cache-Control': 'no-store' } })
  }

  const items = Array.isArray(payload.data) ? payload.data : [payload.data]
  let saved = 0
  let ignored = 0
  for (const item of items) {
    const result = await persistMessage(admin, instance as InstanceRecord, item, event === 'MESSAGE_SENT' ? 'outbound' : 'inbound')
    if (result === 'saved') saved += 1
    else ignored += 1
  }
  return Response.json({ ok: true, saved, ignored }, { headers: { 'Cache-Control': 'no-store' } })
}

async function updateInstanceStatus(admin: SupabaseAdmin, instance: InstanceRecord, data: JsonRecord | null) {
  const status = stringValue(data?.status)
  if (status !== 'connected' && status !== 'connecting' && status !== 'disconnected' && status !== 'error') return
  const { error } = await admin
    .from('whatsapp_instances')
    .update({
      status,
      connected_at: status === 'connected' ? new Date().toISOString() : instance.connected_at,
      qr_code_base64: null,
    })
    .eq('id', instance.id)
    .eq('org_id', instance.org_id)
  if (error) throw new WhatsAppApiError(500, 'DATABASE_ERROR', 'Não foi possível atualizar o status do WhatsApp.')
}

async function authenticateWhatsAppRequest(request: Request): Promise<AuthContext> {
  const token = request.headers.get('authorization')?.match(/^Bearer\s+([^\s]+)$/i)?.[1]
  if (!token) throw new WhatsAppApiError(401, 'UNAUTHENTICATED', 'É necessário entrar no Fluxa para configurar o WhatsApp.')

  const supabaseUrl = getFirstEnv('SUPABASE_URL', 'VITE_SUPABASE_URL')
  const supabaseAnonKey = getFirstEnv('SUPABASE_ANON_KEY', 'VITE_SUPABASE_ANON_KEY')
  const serviceRoleKey = getFirstEnv('SUPABASE_SECRET_KEY', 'SUPABASE_SERVICE_ROLE_KEY')
  if (!supabaseUrl || !supabaseAnonKey || !serviceRoleKey) {
    throw new WhatsAppApiError(503, 'SUPABASE_BACKEND_NOT_CONFIGURED', 'O Supabase do backend ainda não está configurado.')
  }

  let user: User | null
  try {
    const auth = createClient(supabaseUrl, supabaseAnonKey, {
      auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false },
    })
    const result = await auth.auth.getUser(token)
    if (result.error || !result.data.user) throw new WhatsAppApiError(401, 'INVALID_SESSION', 'A sessão do Fluxa expirou ou não é válida.')
    user = result.data.user
  } catch (error) {
    if (error instanceof WhatsAppApiError) throw error
    throw new WhatsAppApiError(503, 'SUPABASE_UNAVAILABLE', 'Não foi possível validar a sessão no Supabase.')
  }

  const orgId = user.app_metadata?.org_id
  if (typeof orgId !== 'string' || !UUID_PATTERN.test(orgId)) {
    throw new WhatsAppApiError(403, 'ORGANIZATION_REQUIRED', 'A conta não tem uma organização ativa no Supabase.')
  }
  const admin = createClient(supabaseUrl, serviceRoleKey, {
    auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false },
  })
  return { user, orgId, admin }
}

function getAdminClient(): { admin: SupabaseAdmin } {
  const url = getFirstEnv('SUPABASE_URL', 'VITE_SUPABASE_URL')
  const key = getFirstEnv('SUPABASE_SECRET_KEY', 'SUPABASE_SERVICE_ROLE_KEY')
  if (!url || !key) throw new WhatsAppApiError(503, 'SUPABASE_BACKEND_NOT_CONFIGURED', 'O Supabase ainda não está configurado para receber mensagens.')
  return {
    admin: createClient(url, key, {
      auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false },
    }),
  }
}

async function persistMessage(
  admin: SupabaseAdmin,
  instance: InstanceRecord,
  value: unknown,
  direction: 'inbound' | 'outbound',
): Promise<'saved' | 'ignored'> {
  const data = asRecord(value)
  const key = asRecord(data?.key)
  const remoteJid = stringValue(key?.remoteJid)
  const messageId = stringValue(key?.id)
  if (direction === 'inbound' && key?.fromMe === true) return 'ignored'
  if (direction === 'outbound' && key?.fromMe !== true) return 'ignored'

  const phone = (remoteJid ? phoneFromRemoteJid(remoteJid) : null) ?? phoneFromDigits(stringValue(data?.phone))
  const message = asRecord(data?.message)
  const content = message ? extractTextContent(message) : null
  if (!phone || !messageId || !content) return 'ignored'

  const pushName = stringValue(data?.pushName)?.trim().slice(0, 120)
  const { data: created, error: upsertError } = await admin
    .from('customers')
    .upsert(
      { org_id: instance.org_id, name: pushName || phone, phone, source: 'whatsapp' },
      { onConflict: 'org_id,phone', ignoreDuplicates: true },
    )
    .select('id')
    .maybeSingle()
  if (upsertError) throw new WhatsAppApiError(500, 'CUSTOMER_SAVE_FAILED', 'Não foi possível localizar ou criar o cliente da mensagem recebida.')

  let customerId = created?.id as string | undefined
  if (!customerId) {
    const { data: existing, error } = await admin
      .from('customers')
      .select('id')
      .eq('org_id', instance.org_id)
      .eq('phone', phone)
      .maybeSingle()
    if (error || !existing) throw new WhatsAppApiError(500, 'CUSTOMER_LOOKUP_FAILED', 'Não foi possível localizar o cliente desta conversa.')
    customerId = existing.id as string
  }

  const messageType = stringValue(data?.messageType)?.slice(0, 32) ?? 'text'
  const { error: insertError } = await admin.from('interactions').insert({
    org_id: instance.org_id,
    customer_id: customerId,
    type: 'whatsapp',
    content,
    created_at: messageTimestamp(data?.timestamp),
    metadata: {
      direction,
      provider: 'baileys',
      baileys_message_id: messageId,
      remote_jid: remoteJid,
      message_type: messageType,
      instance_name: instance.instance_name,
    },
  })
  if (insertError?.code === '23505') return 'ignored'
  if (insertError) throw new WhatsAppApiError(500, 'MESSAGE_SAVE_FAILED', 'Não foi possível salvar a mensagem no histórico do CRM.')
  return 'saved'
}

function getWebhookUrl(requestUrl: string): string {
  let parsed: URL
  try {
    parsed = new URL(requestUrl)
  } catch {
    throw new WhatsAppApiError(400, 'INVALID_ORIGIN', 'Não foi possível determinar a origem do Fluxa.')
  }
  if (!['http:', 'https:'].includes(parsed.protocol) || parsed.username || parsed.password) {
    throw new WhatsAppApiError(400, 'INVALID_ORIGIN', 'A origem do Fluxa não é válida para o webhook.')
  }
  return new URL('/api/whatsapp/webhook', parsed.origin).toString()
}

async function readJsonBody(request: Request, maxBytes: number): Promise<unknown> {
  const size = Number(request.headers.get('content-length') ?? 0)
  if (Number.isFinite(size) && size > maxBytes) throw new WhatsAppApiError(413, 'BODY_TOO_LARGE', 'O conteúdo enviado é muito grande.')
  let raw: string
  try { raw = await request.text() } catch { throw new WhatsAppApiError(400, 'INVALID_BODY', 'Não foi possível ler o conteúdo enviado.') }
  if (new TextEncoder().encode(raw).byteLength > maxBytes) throw new WhatsAppApiError(413, 'BODY_TOO_LARGE', 'O conteúdo enviado é muito grande.')
  try { return JSON.parse(raw) as unknown } catch { throw new WhatsAppApiError(400, 'INVALID_JSON', 'O corpo da requisição precisa ser JSON válido.') }
}

function phoneFromRemoteJid(remoteJid: string): string | null {
  const [user, domain] = remoteJid.split('@')
  if (!user || domain !== 's.whatsapp.net') return null
  return phoneFromDigits(user.split(':')[0])
}

function phoneFromDigits(digits: string | null): string | null {
  if (!digits || !/^\d{8,15}$/.test(digits) || digits.startsWith('0')) return null
  const phone = `+${digits}`
  return E164_PATTERN.test(phone) ? phone : null
}

// Usa o horário real da mensagem (limitado a não ficar no futuro) para ordenar a conversa.
function messageTimestamp(value: unknown): string {
  const parsed = typeof value === 'string' ? Date.parse(value) : Number.NaN
  const now = Date.now()
  if (!Number.isFinite(parsed) || parsed > now + 60_000 || parsed < now - 30 * 86_400_000) return new Date(now).toISOString()
  return new Date(parsed).toISOString()
}

function extractTextContent(message: JsonRecord): string | null {
  const extended = asRecord(message.extendedTextMessage)
  const image = asRecord(message.imageMessage)
  const video = asRecord(message.videoMessage)
  const document = asRecord(message.documentMessage)
  const candidates = [message.conversation, extended?.text, image?.caption, video?.caption, document?.caption]
  for (const value of candidates) {
    if (typeof value === 'string' && value.trim()) return value.trim().slice(0, 10_000)
  }
  return null
}

function secureEqual(leftValue: string, rightValue: string): boolean {
  const left = Buffer.from(leftValue)
  const right = Buffer.from(rightValue)
  return left.length === right.length && timingSafeEqual(left, right)
}

function getFirstEnv(...names: string[]): string | undefined {
  for (const name of names) {
    const value = env[name]?.trim()
    if (value) return value
  }
  return undefined
}

function asRecord(value: unknown): JsonRecord | null {
  return typeof value === 'object' && value !== null && !Array.isArray(value) ? value as JsonRecord : null
}

function stringValue(value: unknown): string | null {
  return typeof value === 'string' && value.length > 0 ? value : null
}
