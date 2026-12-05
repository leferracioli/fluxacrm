import { createFileRoute } from '@tanstack/react-router'
import { receiveBaileysWebhook, runWhatsAppRoute } from '#/lib/server/whatsapp'

export const Route = createFileRoute('/api/whatsapp/webhook')({
  server: {
    handlers: {
      POST: async ({ request }) => runWhatsAppRoute(() => receiveBaileysWebhook(request)),
    },
  },
})
