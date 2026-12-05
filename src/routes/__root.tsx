import { useState, type ReactNode } from 'react'
import { HeadContent, Scripts, createRootRoute } from '@tanstack/react-router'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { Toaster } from 'sonner'
import { AuthProvider } from '#/lib/auth-context'
import appCss from '../styles.css?url'

export const Route = createRootRoute({
  head: () => ({
    meta: [
      { charSet: 'utf-8' },
      { name: 'viewport', content: 'width=device-width, initial-scale=1' },
      { name: 'theme-color', content: '#f7f7fb' },
      { title: 'Fluxa CRM — relacionamento que faz acontecer' },
      { name: 'description', content: 'CRM de clientes para empresas de serviço: histórico, relacionamento e valor ao longo do tempo.' },
    ],
    links: [{ rel: 'stylesheet', href: appCss }],
    scripts: import.meta.env.PROD ? [{ src: '/runtime-config.js' }] : [],
  }),
  shellComponent: RootDocument,
})

function RootDocument({ children }: { children: ReactNode }) {
  const [queryClient] = useState(() => new QueryClient({
    defaultOptions: { queries: { staleTime: 20_000, retry: 1, refetchOnWindowFocus: false } },
  }))

  return (
    <html lang="pt-BR">
      <head><HeadContent /></head>
      <body>
        <QueryClientProvider client={queryClient}>
          <AuthProvider>{children}</AuthProvider>
          <Toaster position="bottom-right" richColors closeButton theme="light" />
        </QueryClientProvider>
        <Scripts />
      </body>
    </html>
  )
}
