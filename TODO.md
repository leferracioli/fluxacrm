# TODO — CRM Fluxa

## Segurança, autenticação e isolamento por organização
- [x] Login e UI pt-BR no Supabase Auth; isolamento por organização via RLS e claim `app_metadata.org_id`.
- [x] Preservar schema base CRM, view `customer_ltv` com `security_invoker`, grants mínimos e chaves estrangeiras compostas; tabela privada `whatsapp_instances` é a única tabela adicional da integração.
- [x] Não colocar `service_role` ou segredo privilegiado no bundle cliente.

## CRM
- [x] Clientes: busca, filtros, paginação, cadastro/edição e WhatsApp.
- [x] Detalhe 360°, timeline e métricas financeiras da view do banco.
- [x] Dashboard, seed demonstrativo e navegação existente.

## WhatsApp com Baileys — serviço local, configuração e Inbox
- [x] `/whatsapp-service` Node.js + Express, Baileys, QRCode, CORS e dotenv; endpoints `/connect`, `/qrcode`, `/status`, `/send`; sessão persistente local ignorada pelo Git.
- [x] QR de conexão, polling frontend a cada 5 segundos e número conectado.
- [x] Eventos recebidos e confirmação de enviados entregues ao webhook do CRM; filtros para grupos/ecos/conteúdo não textual.
- [x] Serviço local em loopback e CORS por allowlist; webhook autenticado com segredo por organização.
- [x] Backend deriva organização do JWT e URL do webhook da requisição server-side; não aceita URL de webhook informada pelo browser.
- [x] Persistência por organização em `interactions`, criação/localização de cliente por E.164 e deduplicação pelo ID Baileys.
- [x] Tela `/app/configuracoes/whatsapp`, Inbox `/app/inbox` e navegação desktop/mobile.
- [x] Supabase Realtime configurável para atualizar Inbox.
- [x] `.env.example`, SQL e documentação Baileys atualizados; retirados arquivos Evolution obsoletos.
- [x] Typecheck, build, sintaxe do serviço, smoke tests `/status` e `/qrcode`, endpoints sem autenticação, CORS, bundle e `git diff --check` validados sem sessão WhatsApp real.
- [x] Não publicar nem implantar; fornecer instruções para executar localmente.

## Entrega e operação
- [x] Entregar código-fonte, SQL e comandos de execução local; sem deploy.
- O build gera aviso não bloqueante para chunk principal maior que 500 kB.
- A conexão real WhatsApp não foi testada; requer Node.js 20+, `.env` configurado e QR escaneado pela usuária.
