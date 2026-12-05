import { createFileRoute, useNavigate } from '@tanstack/react-router'
import { useEffect, useState } from 'react'
import { useForm } from 'react-hook-form'
import { zodResolver } from '@hookform/resolvers/zod'
import { ArrowRight, Eye, EyeOff, LockKeyhole, ShieldCheck, Sparkles } from 'lucide-react'
import { toast } from 'sonner'
import { Button } from '#/components/ui/button'
import { Input } from '#/components/ui/input'
import { useAuth } from '#/lib/auth-context'
import { DEMO_MODE_AVAILABLE } from '#/lib/crm/demo-config'
import { loginSchema } from '#/lib/crm/validation'
import type { z } from 'zod'

export const Route = createFileRoute('/login')({ component: LoginPage })
type LoginValues = z.infer<typeof loginSchema>

function LoginPage() {
  const { signIn, session, loading, configured, demo, startDemo } = useAuth()
  const navigate = useNavigate()
  const [showPassword, setShowPassword] = useState(false)
  const [submitting, setSubmitting] = useState(false)
  const form = useForm<LoginValues>({ resolver: zodResolver(loginSchema), defaultValues: { email: '', password: '' } })

  useEffect(() => {
    if (!loading && (session || demo)) void navigate({ to: '/app' })
  }, [demo, loading, navigate, session])

  async function onSubmit(values: LoginValues) {
    if (!configured) return
    setSubmitting(true)
    const error = await signIn(values.email, values.password)
    setSubmitting(false)
    if (error) {
      toast.error(error.toLowerCase().includes('invalid login credentials') ? 'E-mail ou senha incorretos.' : 'Não foi possível entrar. Verifique sua conexão e tente novamente.')
      return
    }
    toast.success('Acesso confirmado. Bem-vindo(a) ao Fluxa.')
    void navigate({ to: '/app' })
  }

  return (
    <main className="min-h-screen bg-[#faf9fd] p-4 sm:p-8">
      <div className="mx-auto grid min-h-[calc(100vh-4rem)] max-w-6xl overflow-hidden rounded-[24px] border border-border bg-white shadow-pop lg:grid-cols-[1.03fr_0.97fr]">
        <section className="relative hidden flex-col justify-between overflow-hidden bg-gradient-to-br from-[#211d38] via-[#37266f] to-[#7549cf] p-10 text-white lg:flex xl:p-14">
          <div className="absolute -right-24 -top-16 size-96 rounded-full border border-white/10" />
          <div className="absolute -right-2 top-36 size-60 rounded-full border border-white/10" />
          <div className="relative flex items-center gap-3">
            <BrandMark />
            <span className="text-[24px] font-extrabold tracking-[-0.06em]">fluxa<span className="text-fuchsia-300">.</span></span>
          </div>
          <div className="relative max-w-md">
            <div className="mb-5 inline-flex items-center gap-2 rounded-full border border-white/15 bg-white/10 px-3 py-1.5 text-xs text-violet-100"><Sparkles className="size-3.5" /> CRM de relacionamento</div>
            <h1 className="text-4xl font-semibold leading-[1.12] tracking-[-0.035em] xl:text-5xl">Cada cliente tem uma história. <span className="text-fuchsia-200">Cuide dela.</span></h1>
            <p className="mt-5 text-sm leading-7 text-violet-100/80">Reúna conversas, atendimentos e valor gerado em uma visão clara para o seu negócio de serviço.</p>
          </div>
          <div className="relative flex items-center gap-2 text-xs text-violet-100/70"><ShieldCheck className="size-4" /> Seus dados protegidos por acesso seguro e RLS.</div>
        </section>

        <section className="flex flex-col justify-center px-6 py-10 sm:px-12 lg:px-14">
          <div className="mb-9 flex items-center gap-3 lg:hidden"><BrandMark /><span className="text-xl font-extrabold tracking-[-0.06em]">fluxa<span className="text-primary">.</span></span></div>
          <div className="mx-auto w-full max-w-[390px]">
            <div className="mb-8">
              <p className="text-xs font-bold uppercase tracking-[0.17em] text-primary">Seu espaço de trabalho</p>
              <h2 className="mt-2 text-3xl font-semibold tracking-tight">Entre na sua conta</h2>
              <p className="mt-2 text-sm leading-6 text-muted-foreground">Acesse sua carteira de clientes e continue de onde parou.</p>
            </div>

            {!configured ? (
              <div className="mb-6 rounded-xl border border-amber-200 bg-amber-50 p-4 text-sm leading-6 text-amber-900">
                <strong className="block">Falta conectar o Supabase</strong>
                <span className="mt-1 block text-xs">Configure <code>VITE_SUPABASE_URL</code> e <code>VITE_SUPABASE_ANON_KEY</code> no arquivo <code>.env</code>, depois reinicie o app.</span>
                {DEMO_MODE_AVAILABLE ? <Button type="button" variant="outline" className="mt-4 w-full border-amber-300 bg-white" onClick={() => { startDemo(); void navigate({ to: '/app' }) }}>Entrar na demonstração</Button> : null}
                {DEMO_MODE_AVAILABLE ? <span className="mt-2 block text-center text-[11px]">Amostra fictícia, somente leitura; não precisa de senha.</span> : null}
              </div>
            ) : null}

            <form onSubmit={form.handleSubmit(onSubmit)} className="space-y-5">
              <div className="space-y-2">
                <label htmlFor="login-email" className="text-sm font-medium">E-mail</label>
                <Input id="login-email" type="email" autoComplete="email" placeholder="voce@suaempresa.com.br" autoFocus {...form.register('email')} aria-invalid={Boolean(form.formState.errors.email)} />
                {form.formState.errors.email?.message ? <p className="text-xs text-destructive">{form.formState.errors.email.message}</p> : null}
              </div>
              <div className="space-y-2">
                <label htmlFor="login-password" className="text-sm font-medium">Senha</label>
                <div className="relative">
                  <Input id="login-password" type={showPassword ? 'text' : 'password'} autoComplete="current-password" placeholder="Sua senha" className="pr-11" {...form.register('password')} aria-invalid={Boolean(form.formState.errors.password)} />
                  <button type="button" className="absolute right-3 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-foreground" onClick={() => setShowPassword((visible) => !visible)} aria-label={showPassword ? 'Ocultar senha' : 'Mostrar senha'}>{showPassword ? <EyeOff className="size-4" /> : <Eye className="size-4" />}</button>
                </div>
                {form.formState.errors.password?.message ? <p className="text-xs text-destructive">{form.formState.errors.password.message}</p> : null}
              </div>
              <Button type="submit" size="lg" className="mt-2 w-full" disabled={!configured || submitting || loading}>{submitting ? 'Verificando acesso…' : <>Entrar <ArrowRight className="size-4" /></>}</Button>
            </form>
            {configured ? <button type="button" className="mt-3 w-full text-center text-sm text-primary hover:underline" onClick={() => void navigate({ to: '/reset-password' })}>Esqueci minha senha</button> : null}

            {configured && DEMO_MODE_AVAILABLE ? (
              <div className="mt-4">
                <Button type="button" variant="outline" className="w-full" onClick={() => { startDemo(); void navigate({ to: '/app' }) }}>
                  Entrar na demonstração local
                </Button>
                <p className="mt-2 text-center text-[11px] text-muted-foreground">
                  Dados fictícios; modo somente leitura, exclusivo deste computador.
                </p>
              </div>
            ) : null}

            <div className="my-7 flex items-center gap-3 text-[10px] font-semibold uppercase tracking-[0.14em] text-muted-foreground"><span className="h-px flex-1 bg-border" /> Acesso protegido <span className="h-px flex-1 bg-border" /></div>
            <div className="flex items-start gap-3 rounded-xl bg-[#f8f7fc] p-4 text-xs leading-5 text-muted-foreground"><span className="mt-0.5 flex size-7 shrink-0 items-center justify-center rounded-lg bg-white text-primary shadow-sm"><LockKeyhole className="size-3.5" /></span><span>As informações da sua empresa ficam isoladas por organização. Seu acesso precisa estar autorizado por um administrador do Supabase.</span></div>
            <p className="mt-8 text-center text-xs text-muted-foreground">Feito para negócios de serviço, com cuidado em cada detalhe.</p>
          </div>
        </section>
      </div>
    </main>
  )
}

function BrandMark() {
  return <span className="flex size-10 items-center justify-center rounded-xl bg-gradient-brand shadow-glow"><span className="grid grid-cols-2 gap-[3px]"><span className="size-1.5 rounded-[2px] bg-white" /><span className="size-1.5 rounded-[2px] bg-white/80" /><span className="size-1.5 rounded-[2px] bg-white/70" /><span className="size-1.5 rounded-[2px] bg-white" /></span></span>
}
