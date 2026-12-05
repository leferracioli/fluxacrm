import { Link, Navigate, useRouterState } from '@tanstack/react-router'
import { Activity, ArrowUpRight, CheckSquare, Columns3, Inbox, LayoutDashboard, LogOut, Menu, MessageCircle, Package, Users, type LucideIcon } from 'lucide-react'
import { useState } from 'react'
import { useAuth } from '#/lib/auth-context'
import { moduleName, useOrganizationModules } from '#/lib/modules/access'
import { Button } from '#/components/ui/button'
import { Drawer, DrawerContent, DrawerHeader, DrawerTitle } from '#/components/ui/drawer'
import { initials } from '#/lib/format'
import { toast } from 'sonner'

const navigation: { label: string; to: '/app' | '/app/clientes' | '/app/tarefas' | '/app/funil' | '/app/inbox' | '/app/configuracoes/whatsapp'; Icon: LucideIcon }[] = [
  { label: 'Visão geral', to: '/app', Icon: LayoutDashboard },
  { label: 'Clientes', to: '/app/clientes', Icon: Users },
  { label: 'Tarefas', to: '/app/tarefas', Icon: CheckSquare },
  { label: 'Funil básico', to: '/app/funil', Icon: Columns3 },
  { label: 'Atendimento', to: '/app/inbox', Icon: Inbox },
  { label: 'WhatsApp', to: '/app/configuracoes/whatsapp', Icon: MessageCircle },
]

export function AppShell({ children }: { children: React.ReactNode }) {
  const { user, orgId, loading, configured, demo, signOut } = useAuth()
  const path = useRouterState({ select: (state) => state.location.pathname })
  const [mobileOpen, setMobileOpen] = useState(false)
  const modules = useOrganizationModules(orgId, demo)

  if (loading) return <div className="grid min-h-screen place-items-center bg-background text-sm text-muted-foreground">Carregando sua área Fluxa…</div>
  if ((!configured && !demo) || !user) return <Navigate to="/login" />
  if (!orgId) {
    return (
      <div className="grid min-h-screen place-items-center bg-[#f7f7fb] p-6">
        <div className="soft-card max-w-lg p-8 text-center">
          <span className="mx-auto flex size-12 items-center justify-center rounded-2xl bg-secondary text-primary"><Activity className="size-6" /></span>
          <h1 className="mt-4 text-xl font-semibold">Acesso ainda não vinculado</h1>
          <p className="mt-2 text-sm leading-6 text-muted-foreground">Sua conta entrou, mas ainda não está associada a uma organização no claim administrativo <code>app_metadata.org_id</code>. Peça ao administrador para concluir a configuração segura do Supabase.</p>
          <Button className="mt-6" variant="outline" onClick={() => void signOut()}>Sair da conta</Button>
        </div>
      </div>
    )
  }

  async function handleSignOut() {
    try {
      await signOut()
      toast.success('Você saiu da sua conta.')
    } catch {
      toast.error('Não foi possível encerrar a sessão.')
    }
  }

  return (
    <div className="min-h-screen bg-[#f7f7fb]">
      <aside className="fixed inset-y-0 left-0 z-30 hidden w-[252px] flex-col border-r border-border bg-white lg:flex">
        <Brand />
        <div className="px-4 pt-8">
          <p className="px-3 text-[10px] font-bold uppercase tracking-[0.16em] text-muted-foreground">Workspace</p>
          <nav className="mt-3 space-y-1">
            {navigation.map(({ label, to, Icon }) => {
              const active = isNavActive(path, to)
              return <NavItem key={to} label={label} to={to} Icon={Icon} active={active} />
            })}
          </nav>
          <ActiveModules modules={modules.data?.map((item) => item.module_key) ?? []} loading={modules.isLoading} failed={modules.isError} />
        </div>
        <div className="mt-auto p-4">
          <div className="mb-3 rounded-xl border border-violet-100 bg-gradient-to-br from-violet-50 to-fuchsia-50 p-4">
            <p className="text-xs font-semibold text-violet-900">Relacionamentos em dia</p>
            <p className="mt-1 text-[11px] leading-4 text-violet-700/80">Acompanhe cada cliente sem perder o histórico.</p>
          </div>
          <button type="button" onClick={() => void handleSignOut()} className="flex w-full items-center gap-3 rounded-lg px-3 py-2.5 text-left text-sm text-muted-foreground hover:bg-muted hover:text-foreground">
            <LogOut className="size-4" /> Sair da conta
          </button>
        </div>
      </aside>

      <div className="lg:pl-[252px]">
        <header className="sticky top-0 z-20 flex h-[72px] items-center justify-between border-b border-border/80 bg-white/90 px-4 backdrop-blur-xl sm:px-8">
          <div className="flex items-center gap-3 lg:hidden">
            <button type="button" className="flex size-10 items-center justify-center rounded-lg border border-border text-muted-foreground" onClick={() => setMobileOpen(true)} aria-label="Abrir navegação"><Menu className="size-5" /></button>
            <Brand compact />
          </div>
          <div className="hidden items-center gap-2 text-xs text-muted-foreground lg:flex"><span className="size-2 rounded-full bg-emerald-500" /> Espaço seguro da sua empresa</div>
          <div className="ml-auto flex items-center gap-3">
            <span className="hidden text-right sm:block"><span className="block text-sm font-semibold text-foreground">{user.user_metadata?.name ?? user.email?.split('@')[0] ?? 'Conta Fluxa'}</span><span className="block text-xs text-muted-foreground">Administrador</span></span>
            <span className="flex size-9 items-center justify-center rounded-full bg-gradient-to-br from-violet-500 to-fuchsia-500 text-xs font-bold text-white">{initials(String(user.user_metadata?.name ?? user.email?.split('@')[0] ?? 'FX'))}</span>
          </div>
        </header>
        <main className="app-grid-bg min-h-[calc(100vh-72px)] px-4 py-7 sm:px-8 sm:py-9 xl:px-10">
          {demo ? <div className="mx-auto mb-6 max-w-[1440px] rounded-lg border border-amber-300 bg-amber-50 px-4 py-3 text-sm text-amber-950"><strong>Modo demonstração · somente leitura.</strong> Os registros são fictícios; nenhuma alteração é salva.</div> : null}
          {children}
        </main>
      </div>

      <Drawer open={mobileOpen} onOpenChange={setMobileOpen}>
        <DrawerContent className="max-w-[320px] border-l-0 border-r" aria-describedby="mobile-navigation-description">
          <DrawerHeader><DrawerTitle id="mobile-navigation-description">Navegação Fluxa</DrawerTitle></DrawerHeader>
          <nav className="space-y-2 p-4">
            {navigation.map(({ label, to, Icon }) => <NavItem key={to} label={label} to={to} Icon={Icon} active={isNavActive(path, to)} onClick={() => setMobileOpen(false)} />)}
            <ActiveModules modules={modules.data?.map((item) => item.module_key) ?? []} loading={modules.isLoading} failed={modules.isError} />
            <button type="button" onClick={() => void handleSignOut()} className="mt-6 flex w-full items-center gap-3 rounded-lg px-3 py-3 text-sm text-muted-foreground hover:bg-muted"><LogOut className="size-4" /> Sair da conta</button>
          </nav>
        </DrawerContent>
      </Drawer>
    </div>
  )
}

function ActiveModules({ modules, loading, failed }: { modules: string[]; loading: boolean; failed: boolean }) {
  return (
    <section className="mt-6 border-t border-border px-3 pt-4" aria-label="Módulos ativos">
      <p className="text-[10px] font-bold uppercase tracking-[0.16em] text-muted-foreground">Módulos</p>
      {loading ? <p className="mt-2 text-xs text-muted-foreground">Carregando…</p> : failed ? <p className="mt-2 text-xs text-amber-700">Não foi possível carregar os módulos.</p> : modules.length ? (
        <ul className="mt-2 space-y-1">
          {modules.map((module) => <li key={module} className="flex items-center gap-2 rounded-md px-2 py-1.5 text-xs text-foreground"><Package className="size-3.5 text-primary" />{moduleName(module)}</li>)}
        </ul>
      ) : <p className="mt-2 text-xs leading-5 text-muted-foreground">CRM padrão ativo. Sem módulos adicionais.</p>}
    </section>
  )
}

function Brand({ compact = false }: { compact?: boolean }) {
  return (
    <Link to="/app" className={`flex items-center gap-3 px-5 py-5 no-underline ${compact ? 'px-0 py-0' : 'border-b border-border'}`}>
      <span className="relative flex size-9 items-center justify-center rounded-xl bg-gradient-brand shadow-glow">
        <span className="grid grid-cols-2 gap-[3px]">
          <span className="size-1.5 rounded-[2px] bg-white" /><span className="size-1.5 rounded-[2px] bg-white/80" />
          <span className="size-1.5 rounded-[2px] bg-white/70" /><span className="size-1.5 rounded-[2px] bg-white" />
        </span>
      </span>
      <span className="text-[20px] font-extrabold tracking-[-0.06em] text-[#222033]">fluxa<span className="text-primary">.</span></span>
      {!compact ? <span className="ml-auto rounded-full bg-secondary px-2 py-1 text-[9px] font-bold uppercase tracking-wider text-secondary-foreground">CRM</span> : null}
    </Link>
  )
}

function isNavActive(path: string, to: '/app' | '/app/clientes' | '/app/tarefas' | '/app/funil' | '/app/inbox' | '/app/configuracoes/whatsapp') {
  return to === '/app' ? path === '/app' : path === to || path.startsWith(`${to}/`)
}

function NavItem({ label, to, Icon, active, onClick }: { label: string; to: '/app' | '/app/clientes' | '/app/tarefas' | '/app/funil' | '/app/inbox' | '/app/configuracoes/whatsapp'; Icon: LucideIcon; active: boolean; onClick?: () => void }) {
  return (
    <Link to={to} onClick={onClick} className={`group flex items-center gap-3 rounded-lg px-3 py-2.5 text-sm font-medium no-underline transition-colors ${active ? 'bg-secondary text-primary' : 'text-muted-foreground hover:bg-muted hover:text-foreground'}`}>
      <Icon className={`size-[18px] ${active ? 'text-primary' : 'text-muted-foreground group-hover:text-foreground'}`} />
      {label}
      {active ? <ArrowUpRight className="ml-auto size-3.5 opacity-60" /> : null}
    </Link>
  )
}
