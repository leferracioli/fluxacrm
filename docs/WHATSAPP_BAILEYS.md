# WhatsApp local com Baileys

## Arquitetura

O Fluxa usa dois processos em desenvolvimento local: o app CRM na porta `3000` e o microserviço em `whatsapp-service` na porta `3001`. O browser chama o microserviço com `VITE_WHATSAPP_SERVICE_URL`; o CRM não usa Evolution API. O Baileys mantém uma conexão WebSocket com WhatsApp Web, exibe o QR gerado pelo evento `connection.update`, e persiste a sessão vinculada em `whatsapp-service/auth_state`.

O primeiro clique em **Conectar WhatsApp** chama `POST /api/whatsapp/instance` com o bearer JWT do usuário. O backend valida a sessão com Supabase Auth, obtém `org_id` apenas de `app_metadata` e retorna ao browser a URL do webhook, o identificador e o segredo aleatório associado à organização. A URL é derivada pelo backend da requisição autenticada, não de um endereço arbitrário enviado pelo browser. A página transmite esses dados diretamente ao `POST /connect` local; não os grava em `localStorage`. O serviço usa o segredo no header `x-fluxa-webhook-secret` ao enviar eventos ao webhook. A rota do CRM compara o segredo em tempo constante, localiza a instância/organização registrada e grava as mensagens em `interactions` com `type='whatsapp'`.

Eventos `MESSAGES_UPSERT` salvam mensagens recebidas. O serviço ignora grupos, mensagens próprias e eventos sem telefone, ID ou texto suportado. `MESSAGE_SENT` registra no CRM as mensagens enviadas pelo endpoint local. O índice parcial por ID do provedor torna as repetições do webhook idempotentes. O Inbox usa Supabase Realtime para atualizar a lista e a conversa quando a tabela `interactions` recebe alterações.

## Compatibilidade e operação

A implementação fixa Baileys `7.0.1`, versão marcada como `latest` no npm consultado em 3 de dezembro de 2026; essa linha inclui mudanças incompatíveis introduzidas em 7.0.0, então atualize somente após revisar a migração oficial. Baileys exige Node.js `20.0.0` ou superior. O guia oficial recomenda o release estável, e o projeto usa o evento `messages.upsert` para mensagens e `creds.update` para gravar credenciais. O helper de auth em múltiplos arquivos é adequado para protótipo local; a documentação do Baileys desaconselha seu uso em produção por I/O e orienta implementar armazenamento durável próprio.

A sessão contém credenciais sensíveis e não pode ser enviada ao Git, ao CRM, nem compartilhada. O diretório da sessão fica ignorado por `.gitignore`. A sessão precisa ser vinculada novamente se o WhatsApp desconectar/revogar o dispositivo.

## Executar no computador local

Requisitos: Node.js 20+ e um checkout/pasta local do projeto Fluxa. Não rode o serviço no mesmo processo do Vite.

Terminal 1 — serviço WhatsApp:

```bash
cd fluxacrm/whatsapp-service
cp .env.example .env
npm install
npm start
```

Terminal 2 — frontend do CRM, a partir da raiz do projeto:

```bash
cd fluxacrm
cp .env.example .env
# Preencha no .env as duas chaves públicas do Supabase e SUPABASE_SERVICE_ROLE_KEY.
# Mantenha a URL do serviço local:
# VITE_WHATSAPP_SERVICE_URL=http://localhost:3001
pnpm install
pnpm dev
```

Abra `http://localhost:3000` no mesmo computador e entre com uma conta Supabase vinculada a `app_metadata.org_id`. Na tela WhatsApp, clique em **Conectar WhatsApp** e escaneie o QR no celular. Depois abra **Inbox**. Não compartilhe o `.env`, a pasta `auth_state` nem o QR.

O app precisa estar em `http://localhost:3000` para que o browser local consiga acessar `http://localhost:3001` sem sair do contexto local. A Preview HTTPS do projeto roda em outro host; browsers podem bloquear chamadas da página Preview a `localhost` por mixed content, permissões de rede local ou CORS. A URL da Preview não é um substituto para rodar o CRM local nesta configuração.

Esse modo não é um serviço 24/7 independente: o computador precisa permanecer ligado, conectado à Internet, e ambos os processos precisam estar ativos. Nenhum processo foi implantado em hospedagem persistente.

## Variáveis do microserviço

`whatsapp-service/.env.example` lista `HOST`, `PORT`, `CORS_ORIGINS` e `AUTH_DIR`. A configuração de webhook e o segredo são obtidos do backend autenticado a cada chamada de `/connect`, evitando guardar cópia persistente do segredo no serviço.

`VITE_WHATSAPP_SERVICE_URL` é uma URL pública do lado do browser, não é uma credencial. Os segredos Supabase permanecem no `.env` local do app e nunca devem usar prefixo `VITE_`.

## Banco de dados

Aplique `supabase/CRM_SCHEMA.sql` em uma instalação nova, ou aplique a migration `supabase/migrations/20261203083535_whatsapp_baileys_backend.sql` após o schema-base. A tabela privada `whatsapp_instances` mantém um segredo por organização; o acesso direto de `anon` e `authenticated` é revogado. O backend usa `SUPABASE_SERVICE_ROLE_KEY` somente após autenticar o usuário ou validar o segredo do webhook.

Para Supabase Realtime, `interactions` é habilitada na publication `supabase_realtime` se ela existir. Se o projeto Supabase estiver desabilitando Realtime no painel, habilite Postgres Changes para a tabela `interactions`.

## Limites importantes

Baileys é uma biblioteca comunitária, não afiliada nem autorizada oficialmente pelo WhatsApp. A integração usa um protocolo não oficial, pode parar de funcionar após mudanças do WhatsApp e o uso pode resultar em logout ou restrições da conta. Não envie spam nem use mensagens em massa; use com consentimento e dentro dos termos aplicáveis. A biblioteca e a conexão não oferecem garantia de disponibilidade.

## Fontes consultadas

- [Repositório oficial Baileys](https://github.com/WhiskeySockets/Baileys) — aviso de não afiliação e uso responsável, API WebSocket.
- [Instalação Baileys](https://baileys.wiki/installation) — pacote recomendado, releases estáveis e requisito Node.js 20+.
- [Conexão e autenticação Baileys](https://baileys.wiki/docs/socket/connecting) — QR em `connection.update`, credenciais em `creds.update`, sessão e cautela de `useMultiFileAuthState`.
- [Pacote npm Baileys](https://www.npmjs.com/package/@whiskeysockets/baileys) — metadados de versão; consultado em 3 de dezembro de 2026.
