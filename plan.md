# Plano de implementação — CRM Fluxa + WhatsApp Baileys

## Objetivo e decisões

Substituir a integração Evolution pela biblioteca open-source Baileys, usando duas partes: (1) microserviço local Node.js + Express, que mantém a conexão WebSocket do WhatsApp; (2) frontend CRM para conexão, QR e Inbox. Esta entrega inclui código, SQL e instruções para executar localmente. Não inclui publicação, deploy, conexão a uma conta WhatsApp real ou execução da migration no Supabase.

Baileys não é uma API oficial do WhatsApp/Meta. O microserviço local é mantido no computador da usuária, bind padrão loopback, uma sessão por processo; o computador e os processos precisam permanecer ativos para receber mensagens. A conexão do navegador à Preview remota via `localhost` pode ser bloqueada; teste com o app e serviço ambos locais.

## Arquitetura

- `whatsapp-service/`: serviço ESM Node.js 20+ com Baileys 7.0.1, Express, QRCode, dotenv, CORS e logger silencioso; endpoints `POST /connect`, `GET /qrcode`, `GET /status`, `POST /send`. A sessão fica em `auth_state/` fora do Git. Webhooks são autenticados por segredo aleatório privado por organização.
- `src/lib/server/whatsapp.ts`: valida bearer JWT por Supabase Auth, obtém `org_id` de `app_metadata`, cria/consulta instância privada, deriva a URL do webhook da própria requisição server-side e valida assinatura/segredo no recebimento.
- `src/routes/api/whatsapp/instance.ts` e `webhook.ts`: preparam a configuração após autenticação e recebem eventos Baileys; não expõem o segredo Supabase/service_role ao browser.
- `src/lib/whatsapp-service.ts`: cliente frontend do serviço local via `VITE_WHATSAPP_SERVICE_URL`.
- `src/routes/app/configuracoes/whatsapp.tsx`: CTA Conectar WhatsApp, QR e polling de status a cada 5 segundos; exibe o número quando conectado.
- `src/routes/app/inbox.tsx`: lista conversas, histórico, envio pelo serviço Baileys e atualização via Supabase Realtime.
- `src/components/app-shell.tsx`: navegação para Inbox e configuração do WhatsApp.
- `supabase/CRM_SCHEMA.sql` e `supabase/migrations/20261203083535_whatsapp_baileys_backend.sql`: tabela privada `whatsapp_instances`, índices por telefone/ID, RLS/grants mínimos e ativação opcional de Realtime na tabela `interactions`.
- `docs/WHATSAPP_BAILEYS.md` e `whatsapp-service/README.md`: risco da biblioteca não oficial, versões, protocolo local, instalação, configuração e execução.

## Contrato de eventos e persistência

O serviço encaminha mensagens recebidas como `{event:"MESSAGES_UPSERT", instance, data:{key:{id,remoteJid,fromMe:false},pushName,message:{conversation:text}}}`. Envios registrados pelo endpoint usam `event:"MESSAGE_SENT"` e `fromMe:true`. O webhook valida o segredo constante, associa a instância à organização salva no banco, transforma telefone individual em E.164, ignora grupos/ecos/eventos sem texto e cria ou localiza o cliente em seu `org_id`. As mensagens vão para `interactions` com `type='whatsapp'`, `direction`, `provider='baileys'` e `baileys_message_id`; índice parcial evita duplicatas.

## Segurança e verificação

O serviço só escuta em `127.0.0.1` por padrão; CORS aceita origens exatas. QR, sessão Baileys, `.env`, token e mensagem não são gravados em logs nem enviados ao Git. O frontend transmite configuração de webhook em memória e o backend calcula o URL de destino, não confiando em URL enviada pelo browser. Supabase `service_role` só é usado em código server-side após autenticar a sessão ou validar o segredo de webhook.

Validar scripts do serviço, typecheck/build, rotas sem credenciais, smoke test de `/status` e `/qrcode` sem conectar WhatsApp, integridade das migrations, ausência de Evolution no runtime e ausência de segredos no bundle. Não publicar nem implantar.
