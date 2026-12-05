import { createFileRoute, useNavigate } from '@tanstack/react-router'
import { useEffect, useState, type FormEvent } from 'react'
import { ArrowLeft, KeyRound, Mail, ShieldCheck } from 'lucide-react'
import { Button } from '#/components/ui/button'
import { Input } from '#/components/ui/input'
import { supabase } from '#/lib/supabase'

export const Route = createFileRoute('/reset-password')({ component: ResetPasswordPage })
type ResetMode = 'request' | 'sent' | 'change' | 'updated'

function ResetPasswordPage() {
  const navigate = useNavigate()
  const [mode, setMode] = useState<ResetMode>('request')
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [confirmPassword, setConfirmPassword] = useState('')
  const [busy, setBusy] = useState(false)
  const [message, setMessage] = useState('')

  useEffect(() => {
    if (!supabase) return
    let active = true
    const { data: { subscription } } = supabase.auth.onAuthStateChange((event, session) => {
      if (event === 'PASSWORD_RECOVERY' && session) {
        window.history.replaceState(null, '', `${window.location.pathname}${window.location.search}`)
        setMode('change')
        setMessage('')
      }
    })

    const url = new URL(window.location.href)
    const hash = new URLSearchParams(url.hash.replace(/^#/, ''))
    const isRecoveryReturn = url.searchParams.has('code') || hash.get('type') === 'recovery'
    void supabase.auth.getSession().then(({ data }) => {
      if (!active) return
      if (data.session) {
        window.history.replaceState(null, '', `${window.location.pathname}${window.location.search}`)
        setMode('change')
        setMessage('')
      } else if (isRecoveryReturn) {
        setMessage('Este link expirou ou já foi usado. Solicite outro link de redefinição.')
      }
    })

    return () => {
      active = false
      subscription.unsubscribe()
    }
  }, [])

  async function requestReset(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (!supabase) {
      setMessage('O Supabase ainda não está configurado neste ambiente.')
      return
    }
    setBusy(true)
    setMessage('')
    try {
      const redirectTo = `${window.location.origin}/reset-password`
      const { error } = await supabase.auth.resetPasswordForEmail(email.trim(), { redirectTo })
      if (error) {
        if (error.status === 429 || error.code === 'over_email_send_rate_limit') {
          setMessage('O Supabase limitou temporariamente o envio de e-mails. Aguarde antes de tentar novamente e confira também a caixa de entrada e o spam.')
        } else {
          setMessage('Não foi possível enviar o e-mail agora. Confira o endereço e tente novamente.')
        }
        return
      }
      setMode('sent')
    } catch {
      setMessage('Não foi possível enviar o e-mail agora. Confira o endereço e tente novamente.')
    } finally {
      setBusy(false)
    }
  }

  async function saveNewPassword(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (!supabase) return
    if (password.length < 8) {
      setMessage('A nova senha precisa ter pelo menos 8 caracteres.')
      return
    }
    if (password !== confirmPassword) {
      setMessage('As senhas não coincidem.')
      return
    }
    setBusy(true)
    setMessage('')
    try {
      const { error } = await supabase.auth.updateUser({ password })
      if (error) {
        setMessage('Não foi possível atualizar a senha. Solicite um novo link e tente novamente.')
        return
      }
      await supabase.auth.signOut()
      setMode('updated')
    } catch {
      setMessage('Não foi possível atualizar a senha. Solicite um novo link e tente novamente.')
    } finally {
      setBusy(false)
    }
  }

  return (
    <main className="flex min-h-screen items-center justify-center bg-[#faf9fd] p-4 sm:p-8">
      <section className="w-full max-w-md rounded-[24px] border border-border bg-white p-6 shadow-pop sm:p-10">
        <div className="mb-8 flex size-12 items-center justify-center rounded-2xl bg-primary/10 text-primary">
          {mode === 'change' ? <KeyRound className="size-6" /> : mode === 'updated' ? <ShieldCheck className="size-6" /> : <Mail className="size-6" />}
        </div>

        {mode === 'request' ? (
          <>
            <p className="text-xs font-bold uppercase tracking-[0.17em] text-primary">Acesso seguro</p>
            <h1 className="mt-2 text-3xl font-semibold tracking-tight">Redefinir senha</h1>
            <p className="mt-2 text-sm leading-6 text-muted-foreground">Informe o e-mail da sua conta. Enviaremos um link para você criar uma nova senha.</p>
            <form onSubmit={requestReset} className="mt-7 space-y-4">
              <div className="space-y-2">
                <label htmlFor="reset-email" className="text-sm font-medium">E-mail</label>
                <Input id="reset-email" type="email" autoComplete="email" required value={email} onChange={(event) => setEmail(event.target.value)} placeholder="voce@suaempresa.com.br" />
              </div>
              {message ? <p role="status" className="text-sm text-destructive">{message}</p> : null}
              <Button type="submit" size="lg" className="w-full" disabled={busy || !supabase}>{busy ? 'Enviando…' : 'Enviar link de redefinição'}</Button>
            </form>
          </>
        ) : null}

        {mode === 'sent' ? (
          <>
            <p className="text-xs font-bold uppercase tracking-[0.17em] text-primary">Confira seu e-mail</p>
            <h1 className="mt-2 text-3xl font-semibold tracking-tight">Link enviado</h1>
            <p className="mt-3 text-sm leading-6 text-muted-foreground">Se o endereço estiver cadastrado, você receberá um link para redefinir a senha. Confira também a pasta de spam e abra o link uma única vez.</p>
            <Button type="button" variant="outline" className="mt-7 w-full" onClick={() => void navigate({ to: '/login' })}><ArrowLeft className="size-4" /> Voltar ao login</Button>
          </>
        ) : null}

        {mode === 'change' ? (
          <>
            <p className="text-xs font-bold uppercase tracking-[0.17em] text-primary">Link de recuperação válido</p>
            <h1 className="mt-2 text-3xl font-semibold tracking-tight">Crie uma nova senha</h1>
            <p className="mt-2 text-sm leading-6 text-muted-foreground">Use pelo menos 8 caracteres. A senha não será exibida nem enviada ao Fluxa.</p>
            <form onSubmit={saveNewPassword} className="mt-7 space-y-4">
              <div className="space-y-2">
                <label htmlFor="new-password" className="text-sm font-medium">Nova senha</label>
                <Input id="new-password" type="password" autoComplete="new-password" required minLength={8} value={password} onChange={(event) => setPassword(event.target.value)} />
              </div>
              <div className="space-y-2">
                <label htmlFor="confirm-password" className="text-sm font-medium">Confirme a nova senha</label>
                <Input id="confirm-password" type="password" autoComplete="new-password" required minLength={8} value={confirmPassword} onChange={(event) => setConfirmPassword(event.target.value)} />
              </div>
              {message ? <p role="status" className="text-sm text-destructive">{message}</p> : null}
              <Button type="submit" size="lg" className="w-full" disabled={busy || !supabase}>{busy ? 'Salvando…' : 'Salvar nova senha'}</Button>
            </form>
          </>
        ) : null}

        {mode === 'updated' ? (
          <>
            <p className="text-xs font-bold uppercase tracking-[0.17em] text-primary">Tudo certo</p>
            <h1 className="mt-2 text-3xl font-semibold tracking-tight">Senha atualizada</h1>
            <p className="mt-3 text-sm leading-6 text-muted-foreground">Entre no Fluxa usando sua nova senha.</p>
            <Button type="button" className="mt-7 w-full" onClick={() => void navigate({ to: '/login' })}>Ir para o login</Button>
          </>
        ) : null}

        {mode === 'request' || mode === 'sent' ? <button type="button" className="mt-5 w-full text-center text-sm text-primary hover:underline" onClick={() => void navigate({ to: '/login' })}>Voltar ao login</button> : null}
      </section>
    </main>
  )
}
