import { createClient } from '@supabase/supabase-js'

declare global {
  var __FLUXA_CONFIG__: { supabaseUrl?: string; supabaseAnonKey?: string } | undefined
  interface Window {
    __FLUXA_CONFIG__?: { supabaseUrl?: string; supabaseAnonKey?: string }
  }
}

const runtimeConfig = globalThis.__FLUXA_CONFIG__
const supabaseUrl = (import.meta.env.VITE_SUPABASE_URL || runtimeConfig?.supabaseUrl)?.trim()
const supabaseAnonKey = (import.meta.env.VITE_SUPABASE_ANON_KEY || runtimeConfig?.supabaseAnonKey)?.trim()

export const isSupabaseConfigured = Boolean(supabaseUrl && supabaseAnonKey)

export const supabase = isSupabaseConfigured
  ? createClient(supabaseUrl!, supabaseAnonKey!, {
      auth: {
        autoRefreshToken: true,
        persistSession: true,
        detectSessionInUrl: true,
      },
    })
  : null

export function requireSupabase() {
  if (!supabase) {
    throw new Error(
      'O Supabase não está configurado. Preencha VITE_SUPABASE_URL e VITE_SUPABASE_ANON_KEY no .env ou na configuração de produção.',
    )
  }

  return supabase
}
