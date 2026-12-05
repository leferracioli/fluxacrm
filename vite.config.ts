import { env, cwd } from 'node:process'
import { defineConfig, loadEnv } from 'vite'
import { devtools } from '@tanstack/devtools-vite'

import { tanstackStart } from '@tanstack/react-start/plugin/vite'

import viteReact from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'

const serverEnvNames = [
  'SUPABASE_URL',
  'SUPABASE_ANON_KEY',
  'SUPABASE_SERVICE_ROLE_KEY',
  'VITE_SUPABASE_URL',
  'VITE_SUPABASE_ANON_KEY',
  'VITE_WHATSAPP_SERVICE_URL',
]

export default defineConfig(({ mode }) => {
  const localEnv = loadEnv(mode, cwd(), '')
  for (const name of serverEnvNames) {
    if (env[name] === undefined && localEnv[name] !== undefined) {
      env[name] = localEnv[name]
    }
  }

  const whatsappTarget = localEnv.FLUXA_DEV_WHATSAPP_PROXY_TARGET?.trim()

  return {
    resolve: { tsconfigPaths: true },
    server: whatsappTarget ? {
      proxy: {
        '/__whatsapp-service': {
          target: whatsappTarget,
          changeOrigin: true,
          rewrite: (path) => path.replace(/^\/__whatsapp-service/, ''),
        },
      },
    } : undefined,
    plugins: [devtools(), tailwindcss(), tanstackStart(), viteReact()],
  }
})
