import { createFileRoute } from '@tanstack/react-router'
import { getWhatsAppServiceConfig, runWhatsAppRoute } from '#/lib/server/whatsapp'

export const Route = createFileRoute('/api/whatsapp/instance')({
  server: {
    handlers: {
      POST: async ({ request }) => runWhatsAppRoute(() => getWhatsAppServiceConfig(request)),
    },
  },
})
