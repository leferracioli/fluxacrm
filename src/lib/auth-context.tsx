import {
  createContext,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from 'react'
import type { Session, User } from '@supabase/supabase-js'
import { useQueryClient } from '@tanstack/react-query'
import { isSupabaseConfigured, supabase } from '#/lib/supabase'
import { DEMO_MODE_AVAILABLE, DEMO_ORG_ID } from '#/lib/crm/demo-config'

type AppUser = Pick<User, 'id' | 'email' | 'app_metadata' | 'user_metadata'>

interface AuthContextValue {
  session: Session | null
  user: AppUser | null
  orgId: string | null
  loading: boolean
  configured: boolean
  demo: boolean
  signIn: (email: string, password: string) => Promise<string | null>
  startDemo: () => void
  signOut: () => Promise<void>
}

const AuthContext = createContext<AuthContextValue | null>(null)

export function AuthProvider({ children }: { children: ReactNode }) {
  const queryClient = useQueryClient()
  const [session, setSession] = useState<Session | null>(null)
  const [loading, setLoading] = useState(true)
  const [configured, setConfigured] = useState(false)
  const [demo, setDemo] = useState(false)

  useEffect(() => {
    setConfigured(isSupabaseConfigured)
    if (!supabase) {
      setLoading(false)
      return
    }

    let mounted = true
    void supabase.auth.getSession().then(({ data, error }) => {
      if (!mounted) return
      if (error) console.error('Não foi possível recuperar a sessão Supabase:', error.message)
      setSession(data.session)
      setLoading(false)
    })

    const {
      data: { subscription },
    } = supabase.auth.onAuthStateChange((_event, nextSession) => {
      setSession(nextSession)
      setLoading(false)
      void queryClient.invalidateQueries()
    })

    return () => {
      mounted = false
      subscription.unsubscribe()
    }
  }, [queryClient])

  const value = useMemo<AuthContextValue>(() => {
    const rawOrgId = session?.user.app_metadata?.org_id
    const user: AppUser | null = demo
      ? { id: 'demo-user', email: 'demo@fluxa.local', app_metadata: { org_id: DEMO_ORG_ID }, user_metadata: { name: 'Leticia' } }
      : session?.user ?? null
    return {
      session,
      user,
      orgId: demo ? DEMO_ORG_ID : typeof rawOrgId === 'string' ? rawOrgId : null,
      loading,
      configured,
      demo,
      signIn: async (email, password) => {
        if (!supabase) return 'O Supabase ainda não foi configurado neste ambiente.'
        const { error } = await supabase.auth.signInWithPassword({ email, password })
        return error?.message ?? null
      },
      startDemo: () => {
        if (DEMO_MODE_AVAILABLE) setDemo(true)
      },
      signOut: async () => {
        if (demo) {
          setDemo(false)
          queryClient.clear()
          return
        }
        if (!supabase) return
        const { error } = await supabase.auth.signOut()
        if (error) throw error
        queryClient.clear()
      },
    }
  }, [configured, demo, loading, queryClient, session])

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>
}

export function useAuth() {
  const value = useContext(AuthContext)
  if (!value) throw new Error('useAuth precisa ser usado dentro de AuthProvider.')
  return value
}
