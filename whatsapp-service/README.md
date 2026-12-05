# Serviço WhatsApp do Fluxa

Serviço local em Node.js que mantém uma conexão WhatsApp usando Baileys e entrega mensagens recebidas/enviadas ao webhook configurado pelo CRM Fluxa.

> **Atenção:** Baileys é uma biblioteca **não oficial**, não afiliada nem aprovada pelo WhatsApp/Meta. O uso pode violar termos aplicáveis e afetar, limitar ou levar ao banimento da conta. Use por sua conta e risco, respeite consentimento e legislação, e **não faça spam**. Para manter a conexão, este serviço precisa permanecer em execução em um computador ligado.

## Requisitos e instalação

- Node.js 20 ou superior.
- Uma conta WhatsApp que você tenha autorização para conectar.

```bash
cd whatsapp-service
cp .env.example .env
npm install
npm start
```

O serviço escuta por padrão somente em `127.0.0.1:3001`. O estado de autenticação é salvo em `auth_state/` e excluído do Git; não compartilhe nem apague esse diretório enquanto quiser manter a sessão. O QR fica apenas em memória e deixa de ser retornado após conectar.

Configure `CORS_ORIGINS` com a lista explícita de origens do CRM, separadas por vírgula. O exemplo inclui `http://localhost:3000` e `http://127.0.0.1:3000`, que são as origens comuns do Fluxa local. São aceitas apenas origens HTTP(S) exatas, sem caminho ou curingas. Se `Origin` não constar na lista, o navegador não receberá permissão CORS. Requisições de ferramentas sem cabeçalho `Origin` (como `curl`) podem acessar o serviço local.

No CRM local, `FLUXA_DEV_WHATSAPP_PROXY_TARGET` define o destino interno do proxy Vite (por exemplo, `http://127.0.0.1:41003`) e `VITE_WHATSAPP_SERVICE_URL` mantém a URL do serviço para outros modos. Em desenvolvimento, o navegador usa a rota same-origin `/__whatsapp-service`; o proxy existe somente em `vite dev`.

**A interface no preview remoto pode não conseguir chamar `http://localhost:3001`**, devido às regras de origem e rede do navegador. Para testar a integração, abra também o CRM localmente no mesmo computador que está executando este serviço. Não altere o bind para `0.0.0.0` sem adicionar controles de acesso e proteção de rede adequados.

## API

Todos os corpos POST devem ser JSON. O limite de corpo é 64 KB.

### `GET /status`

Retorna o estado atual:

```json
{"status":"connected","connected":true,"phone":"15551234567"}
```

`status` é um de `connected`, `qr_required`, `connecting` ou `disconnected`. `phone` é o telefone associado à sessão conectada ou `null`.

### `POST /connect`

Valida e inicia/reinicia a única conexão ativa. `webhookUrl` deve ser uma URL HTTP(S) válida e não pode incluir credenciais. O segredo precisa ser uma string não vazia.

```json
{
  "instanceName": "fluxa",
  "webhookUrl": "https://crm.example.com/api/whatsapp/webhook",
  "webhookSecret": "substitua-por-um-segredo"
}
```

Responde `202` com o status inicial. Consulte `GET /status` e `GET /qrcode` para acompanhar a conexão. Uma sessão encerrada pelo WhatsApp como desconectada por logout não é reiniciada automaticamente; chame `/connect` para começar de novo.

### `GET /qrcode`

Retorna uma data URL PNG ou `null`:

```json
{"qrCodeBase64":"data:image/png;base64,..."}
```

Trate o QR como credencial temporária: não o registre, armazene ou compartilhe.

### `POST /send`

Envia texto ao número informado, normalizado para dígitos e convertido em JID `@s.whatsapp.net`:

```json
{"phone":"15551234567","text":"Olá!"}
```

Requer conexão ativa. O limite do texto é 16.000 caracteres. Após sucesso, o serviço tenta publicar `MESSAGE_SENT` no webhook quando o Baileys fornece um ID de mensagem.

## Webhook de eventos

O serviço envia `POST` JSON para `webhookUrl`, com o cabeçalho `x-fluxa-webhook-secret` contendo exatamente o segredo recebido em `/connect`. O formato de evento é:

```json
{
  "event": "MESSAGES_UPSERT",
  "instance": "fluxa",
  "data": {
    "key": {"id": "ID_DA_MENSAGEM", "remoteJid": "15551234567@s.whatsapp.net", "fromMe": false},
    "pushName": "Contato",
    "message": {"conversation": "Texto recebido"}
  }
}
```

Mensagens enviadas usam `event: "MESSAGE_SENT"`, `fromMe: true` e o texto enviado em `message.conversation`. Ecos `fromMe` não são publicados como `MESSAGES_UPSERT`. São ignorados grupos, JIDs sem número telefônico, eventos sem ID e mensagens sem texto. O texto é extraído de `conversation`, `extendedTextMessage.text` ou `imageMessage.caption`. Falhas de entrega do webhook não desfazem o envio e não são repetidas automaticamente.

## Privacidade e segurança

- CORS usa apenas a allowlist explícita; não há origem curinga.
- O padrão é bind local em `127.0.0.1`. `HOST` e `PORT` podem ser configurados no ambiente.
- O serviço valida entradas, URLs, segredo e telefone; limita JSON e texto.
- Não registra QR, telefone, segredo nem conteúdo de mensagem. O serviço não autentica por si só clientes locais sem `Origin`; mantenha-o no loopback e não o exponha à rede.
- Mantenha `.env` e `auth_state/` privados. Rotacione o segredo do webhook se houver suspeita de exposição.
