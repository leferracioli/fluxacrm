import { createFileRoute, Link } from '@tanstack/react-router'
import { useEffect, useState } from 'react'
import { AlertTriangle, CheckCircle2, LoaderCircle, MessageCircle, QrCode, RefreshCw, Smartphone, Wifi } from 'lucide-react'
import { toast } from 'sonner'
import { Button } from '#/components/ui/button'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '#/components/ui/card'
import { useAuth } from '#/lib/auth-context'
import { isWhatsAppServiceConfigured, whatsappServiceRequest, type WhatsAppServiceStatus } from '#/lib/whatsapp-service'

export const Route = createFileRoute('/app/configuracoes/whatsapp')({ component: WhatsAppSettingsPage })

type ServiceConfig = { instanceName: string; webhookSecret: string; webhookUrl: string }
type QrResponse = { qrCodeBase64: string | null }

function WhatsAppSettingsPage() {
  const { session, demo } = useAuth()
  const serviceAvailable = isWhatsAppServiceConfigured()
  const [status, setStatus] = useState<WhatsAppServiceStatus>({ status: 'disconnected', connected: false, phone: null })
  const [qrCode, setQrCode] = useState<string | null>(null)
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState<string | null>(null)

  async function refreshStatus(signal?: AbortSignal) {
    try {
      const next = await whatsappServiceRequest<WhatsAppServiceStatus>('/status', { signal })
      setStatus(next)
      if (next.connected) setQrCode(null)
      else if (next.status === 'qr_required' || next.status === 'connecting') {
        const qr = await whatsappServiceRequest<QrResponse>('/qrcode', { signal })
        setQrCode(qr.qrCodeBase64)
      }
      setError(null)
    } catch (cause) {
      if (cause instanceof DOMException && cause.name === 'AbortError') return
      setError(cause instanceof Error ? cause.message : 'Não foi possível consultar o serviço WhatsApp.')
    }
  }

  useEffect(() => {
    if (!serviceAvailable) return
    const controller = new AbortController()
    void refreshStatus(controller.signal)
    const timer = window.setInterval(() => void refreshStatus(controller.signal), 5000)
    return () => {
      controller.abort()
      window.clearInterval(timer)
    }
  }, [serviceAvailable])

  async function connect() {
    if (demo) {
      toast.error('A conexão WhatsApp fica indisponível no modo demonstração.')
      return
    }
    if (!session?.access_token) {
      toast.error('Entre no Fluxa para configurar o WhatsApp.')
      return
    }
    setLoading(true)
    setError(null)
    try {
      const configResponse = await fetch('/api/whatsapp/instance', {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${session.access_token}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({}),
      })
      const configPayload = await configResponse.json() as ServiceConfig | { error?: { message?: string } }
      if (!configResponse.ok || !('webhookSecret' in configPayload)) {
        throw new Error('error' in configPayload ? configPayload.error?.message ?? 'Não foi possível preparar o webhook do CRM.' : 'Não foi possível preparar o webhook do CRM.')
      }
      await whatsappServiceRequest('/connect', { method: 'POST', body: configPayload })
      await refreshStatus()
      toast.success('Serviço iniciado. Escaneie o QR Code com o WhatsApp do celular.')
    } catch (cause) {
      const message = cause instanceof Error ? cause.message : 'Não foi possível iniciar o WhatsApp.'
      setError(message)
      toast.error(message)
    } finally {
      setLoading(false)
    }
  }

  const connected = status.connected || status.status === 'connected'
  const pendingQr = !connected && Boolean(qrCode)

  return (
    <div className="mx-auto max-w-[1100px] space-y-6">
      <section className="flex flex-col justify-between gap-4 sm:flex-row sm:items-end">
        <div>
          <p className="text-[11px] font-bold uppercase tracking-[0.16em] text-primary">Canais conectados</p>
          <h1 className="mt-2 text-3xl font-semibold tracking-tight text-foreground">WhatsApp</h1>
          <p className="mt-2 max-w-2xl text-sm leading-6 text-muted-foreground">Conecte o WhatsApp ao Fluxa por meio do serviço local Baileys. As mensagens entram na timeline e no Inbox do CRM.</p>
        </div>
        <Button asChild variant="outline"><Link to="/app/inbox"><MessageCircle /> Abrir Inbox</Link></Button>
      </section>

      <Card className="overflow-hidden">
        <div className="h-1.5 bg-gradient-brand" />
        <CardHeader className="flex-row items-start gap-4">
          <span className="flex size-12 shrink-0 items-center justify-center rounded-2xl bg-emerald-50 text-emerald-700"><Smartphone className="size-6" /></span>
          <div className="min-w-0 flex-1">
            <CardTitle className="text-lg">Conexão pelo WhatsApp Web</CardTitle>
            <CardDescription className="mt-1">O serviço mantém uma sessão criptografada localmente. Após a primeira leitura, a sessão é reutilizada.</CardDescription>
          </div>
          <div className={`inline-flex items-center gap-2 rounded-full px-3 py-1.5 text-xs font-semibold ${connected ? 'bg-emerald-50 text-emerald-700' : 'bg-amber-50 text-amber-800'}`}>
            <span className={`size-2 rounded-full ${connected ? 'bg-emerald-500' : 'bg-amber-500'}`} />
            {connected ? 'Conectado' : status.status === 'connecting' ? 'Conectando' : status.status === 'qr_required' ? 'Aguardando QR' : 'Desconectado'}
          </div>
        </CardHeader>
        <CardContent className="grid gap-6 pb-6 lg:grid-cols-[1fr_280px]">
          <div className="space-y-4">
            {connected ? (
              <div className="rounded-xl border border-emerald-200 bg-emerald-50/70 p-5">
                <div className="flex items-center gap-3 text-emerald-800"><CheckCircle2 className="size-5" /><p className="font-semibold">WhatsApp Conectado</p></div>
                <p className="mt-2 text-sm text-emerald-900">{status.phone ? `Número conectado: ${status.phone}` : 'A sessão do WhatsApp está ativa.'}</p>
                <p className="mt-1 text-xs text-emerald-800/80">O serviço local precisa permanecer aberto para receber e enviar mensagens.</p>
              </div>
            ) : (
              <div className="rounded-xl border border-border bg-[#fbfaff] p-5">
                <div className="flex items-center gap-3"><span className="flex size-9 items-center justify-center rounded-lg bg-white text-primary shadow-sm"><Wifi className="size-4" /></span><p className="text-sm font-semibold">Pronto para vincular o dispositivo</p></div>
                <ol className="mt-4 space-y-2 text-sm leading-6 text-muted-foreground">
                  <li><span className="mr-2 font-semibold text-primary">1.</span>Inicie o serviço local seguindo as instruções do README.</li>
                  <li><span className="mr-2 font-semibold text-primary">2.</span>Clique em “Conectar WhatsApp” para gerar o QR Code.</li>
                  <li><span className="mr-2 font-semibold text-primary">3.</span>No celular, abra WhatsApp → Dispositivos conectados → Conectar dispositivo.</li>
                </ol>
              </div>
            )}

            {!serviceAvailable ? (
              <div role="alert" className="flex gap-3 rounded-xl border border-amber-200 bg-amber-50 p-4 text-sm text-amber-900"><AlertTriangle className="mt-0.5 size-4 shrink-0" /><div><strong>URL local não configurada.</strong><p className="mt-1">Defina <code>VITE_WHATSAPP_SERVICE_URL</code> com a URL local do microserviço no ambiente do frontend e reinicie o Vite.</p></div></div>
            ) : null}
            {error ? <div role="alert" className="rounded-xl border border-rose-200 bg-rose-50 p-4 text-sm text-rose-800">{error}</div> : null}
            {demo ? <p className="text-sm text-amber-700">O modo demonstração é somente leitura; conecte uma conta Supabase para usar o WhatsApp.</p> : null}
            {pendingQr ? <p className="text-xs text-muted-foreground">Escaneie o QR Code ao lado. Ele será atualizado automaticamente se expirar.</p> : null}

            <Button variant="whatsapp" size="lg" onClick={() => void connect()} disabled={loading || !serviceAvailable || demo}>
              {loading ? <LoaderCircle className="animate-spin" /> : <RefreshCw />}
              {loading ? 'Iniciando…' : connected ? 'Reconectar WhatsApp' : 'Conectar WhatsApp'}
            </Button>
          </div>

          <div className="flex min-h-[260px] items-center justify-center rounded-2xl border border-border bg-white p-5 shadow-sm">
            {connected ? (
              <div className="text-center"><CheckCircle2 className="mx-auto size-10 text-emerald-600" /><p className="mt-3 text-sm font-semibold">Sessão ativa</p><p className="mt-1 text-xs text-muted-foreground">QR Code não é mais necessário.</p></div>
            ) : qrCode ? (
              <div className="text-center"><img src={qrCode} alt="QR Code para conectar o WhatsApp" className="mx-auto size-52 rounded-lg" /><p className="mt-3 text-xs text-muted-foreground">Escaneie com o celular vinculado à conta.</p></div>
            ) : (
              <div className="text-center text-muted-foreground"><span className="mx-auto flex size-16 items-center justify-center rounded-2xl bg-secondary text-primary"><QrCode className="size-8" /></span><p className="mt-3 text-sm font-medium">O QR Code aparecerá aqui</p><p className="mt-1 text-xs">{loading ? 'Aguardando resposta do serviço…' : 'Clique em Conectar WhatsApp para começar.'}</p></div>
            )}
          </div>
        </CardContent>
      </Card>

      <div className="flex items-start gap-3 rounded-xl border border-blue-200 bg-blue-50/70 p-4 text-sm text-blue-950"><AlertTriangle className="mt-0.5 size-4 shrink-0" /><p><strong>Modo local:</strong> o serviço precisa rodar no mesmo computador. A Preview HTTPS remota pode não acessar <code>http://localhost</code> por restrições de segurança do navegador. Para testar localmente, abra o Fluxa pelo endereço local permitido em CORS e mantenha <code>VITE_WHATSAPP_SERVICE_URL</code> apontando para o microserviço. As instruções completas estão no README dentro da pasta <code>whatsapp-service</code>.</p></div>
    </div>
  )
}
