import 'dotenv/config';

// A biblioteca de criptografia do WhatsApp (libsignal) imprime no console objetos de sessão com
// chaves privadas. Silencia essas mensagens para não expor material criptográfico em logs.
const SIGNAL_NOISE = /^(Closing session|Closing open session|Decrypted message with closed session|Removing old closed session|Session error|Failed to decrypt message)/;
function isSignalNoise(args) {
  return args.some((arg) => (typeof arg === 'string' && SIGNAL_NOISE.test(arg))
    || (arg && typeof arg === 'object' && ('currentRatchet' in arg || 'indexInfo' in arg || '_chains' in arg)));
}
for (const level of ['log', 'info', 'warn', 'error', 'debug']) {
  const original = console[level].bind(console);
  console[level] = (...args) => { if (!isSignalNoise(args)) original(...args); };
}

import cors from 'cors';
import express from 'express';
import makeWASocket, {
  DisconnectReason,
  useMultiFileAuthState,
} from '@whiskeysockets/baileys';
import pino from 'pino';
import QRCode from 'qrcode';
import { existsSync } from 'node:fs';
import { readFile, writeFile, rm } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const app = express();
const PORT = parsePort(process.env.PORT);
const HOST = process.env.HOST?.trim() || '127.0.0.1';
const AUTH_DIR = path.resolve(__dirname, 'auth_state');
// Configuração do webhook persistida junto da sessão (pasta já ignorada pelo Git) para
// reconectar sozinho quando o serviço reinicia.
const CONFIG_FILE = path.join(AUTH_DIR, 'fluxa-webhook-config.json');
// Ignora mensagens antigas reenviadas pelo WhatsApp na sincronização inicial.
const MAX_MESSAGE_AGE_MS = 48 * 60 * 60 * 1000;
const MAX_JSON_BYTES = '64kb';
const WEBHOOK_TIMEOUT_MS = 15_000;
const WEBHOOK_RETRY_DELAYS_MS = [1_000, 4_000, 15_000, 60_000];
const MAX_TRANSIENT_RETRIES = 5;
const MAX_RESTART_REQUIRED_RETRIES = 2;

function parsePort(value) {
  if (value === undefined || value === '') return 3001;
  const port = Number(value);
  if (!Number.isInteger(port) || port < 1 || port > 65535) {
    throw new Error('PORT deve ser um número entre 1 e 65535.');
  }
  return port;
}

function parseOriginAllowlist(value) {
  if (!value?.trim()) return new Set();
  const origins = value.split(',').map((entry) => entry.trim()).filter(Boolean);
  const validated = origins.map((origin) => {
    if (origin.includes('*')) throw new Error('CORS_ORIGINS não aceita curingas.');
    let parsed;
    try {
      parsed = new URL(origin);
    } catch {
      throw new Error('CORS_ORIGINS contém uma origem inválida.');
    }
    if (!['http:', 'https:'].includes(parsed.protocol) || parsed.origin !== origin) {
      throw new Error('Cada item de CORS_ORIGINS deve ser uma origem HTTP(S) exata, sem caminho.');
    }
    return origin;
  });
  return new Set(validated);
}

const allowedOrigins = parseOriginAllowlist(process.env.CORS_ORIGINS);

app.disable('x-powered-by');
app.use(cors({
  origin(origin, callback) {
    // Clientes sem Origin (por exemplo, curl) não usam CORS; navegadores só recebem
    // cabeçalhos CORS para uma origem explicitamente permitida.
    callback(null, !origin || allowedOrigins.has(origin));
  },
  methods: ['GET', 'POST', 'OPTIONS'],
  allowedHeaders: ['Content-Type'],
  optionsSuccessStatus: 204,
}));
app.use(express.json({ limit: MAX_JSON_BYTES, strict: true, type: 'application/json' }));

let connectionStatus = 'disconnected';
let activeSocket = null;
let qrCodeBase64 = null;
let activeConfig = null;
let generation = 0;
let retryTimer = null;
let transientRetries = 0;
let restartRequiredRetries = 0;

function normalizePhone(value) {
  if (typeof value !== 'string') return null;
  const digits = value.replace(/\D/g, '');
  return digits.length >= 7 && digits.length <= 15 ? digits : null;
}

function getConnectedPhone() {
  const id = activeSocket?.user?.id;
  if (typeof id !== 'string') return null;
  const digits = id.split('@')[0].split(':')[0].replace(/\D/g, '');
  return digits || null;
}

function isValidWebhookUrl(value) {
  if (typeof value !== 'string' || value.length > 2048) return false;
  try {
    const url = new URL(value);
    return ['https:', 'http:'].includes(url.protocol)
      && Boolean(url.hostname)
      && !url.username
      && !url.password
      && !/[\r\n]/.test(value);
  } catch {
    return false;
  }
}

function validateConnectBody(body) {
  if (!body || typeof body !== 'object' || Array.isArray(body)) return null;
  const { instanceName, webhookUrl, webhookSecret } = body;
  if (typeof instanceName !== 'string' || !instanceName.trim() || instanceName.length > 128) return null;
  if (!isValidWebhookUrl(webhookUrl)) return null;
  if (typeof webhookSecret !== 'string' || !webhookSecret.trim() || webhookSecret.length > 512 || /[\r\n]/.test(webhookSecret)) return null;
  return {
    instanceName: instanceName.trim(),
    webhookUrl,
    webhookSecret,
  };
}

function clearRetryTimer() {
  if (retryTimer) clearTimeout(retryTimer);
  retryTimer = null;
}

function closeQuietly(socket) {
  try {
    socket?.end?.(new Error('Sessão substituída.'));
  } catch {
    // Encerrar uma sessão antiga não deve interromper a nova.
  }
}

// Remove invólucros (mensagens temporárias, visualização única, editadas) até o conteúdo real.
function unwrapContent(content) {
  let current = content;
  for (let depth = 0; depth < 5 && current && typeof current === 'object'; depth += 1) {
    const inner = current.ephemeralMessage?.message
      ?? current.viewOnceMessage?.message
      ?? current.viewOnceMessageV2?.message
      ?? current.viewOnceMessageV2Extension?.message
      ?? current.documentWithCaptionMessage?.message
      ?? current.editedMessage?.message;
    if (!inner) break;
    current = inner;
  }
  return current;
}

function firstText(...values) {
  return values.find((text) => typeof text === 'string' && text.trim().length > 0)?.trim() ?? null;
}

// Converte a mensagem em texto para o CRM. Mídias viram um rótulo legível (o arquivo não é baixado).
function describeMessage(message) {
  const content = unwrapContent(message?.message);
  if (!content || typeof content !== 'object') return null;
  if (content.protocolMessage || content.reactionMessage || content.pollUpdateMessage) return null;

  const text = firstText(content.conversation, content.extendedTextMessage?.text);
  if (text) return { text, kind: 'text' };
  if (content.imageMessage) return { text: firstText(content.imageMessage.caption) ?? '📷 Imagem', kind: 'image' };
  if (content.videoMessage) return { text: firstText(content.videoMessage.caption) ?? '🎬 Vídeo', kind: 'video' };
  if (content.audioMessage) return { text: content.audioMessage.ptt ? '🎤 Mensagem de voz' : '🎵 Áudio', kind: 'audio' };
  if (content.documentMessage) {
    const name = firstText(content.documentMessage.fileName, content.documentMessage.title);
    return { text: firstText(content.documentMessage.caption) ?? `📎 Documento${name ? `: ${name.slice(0, 120)}` : ''}`, kind: 'document' };
  }
  if (content.stickerMessage) return { text: '🏷️ Figurinha', kind: 'sticker' };
  if (content.locationMessage || content.liveLocationMessage) return { text: '📍 Localização', kind: 'location' };
  if (content.contactMessage || content.contactsArrayMessage) return { text: '👤 Contato compartilhado', kind: 'contact' };
  const buttonReply = firstText(
    content.buttonsResponseMessage?.selectedDisplayText,
    content.listResponseMessage?.title,
    content.templateButtonReplyMessage?.selectedDisplayText,
  );
  if (buttonReply) return { text: buttonReply, kind: 'text' };
  return null;
}

function digitsFromPnJid(jid) {
  if (typeof jid !== 'string') return null;
  const [user, domain] = jid.split('@');
  if (!user || !['s.whatsapp.net', 'c.us'].includes(domain)) return null;
  const digits = user.split(':')[0];
  return /^\d{7,15}$/.test(digits) ? digits : null;
}

function isIndividualChat(jid) {
  if (typeof jid !== 'string' || !jid.includes('@')) return false;
  const domain = jid.split('@')[1];
  return ['s.whatsapp.net', 'c.us', 'lid'].includes(domain);
}

// O WhatsApp identifica muitos contatos por LID (@lid) em vez do número. O CRM trabalha com
// telefone E.164, então resolvemos o número pelo campo alternativo da chave ou pelo mapa LID→PN.
async function resolveChatPhone(socket, key) {
  const direct = digitsFromPnJid(key?.remoteJid) ?? digitsFromPnJid(key?.remoteJidAlt) ?? digitsFromPnJid(key?.senderPn);
  if (direct) return direct;
  const lid = [key?.remoteJid, key?.remoteJidAlt].find((jid) => typeof jid === 'string' && jid.endsWith('@lid'));
  if (!lid || !socket?.signalRepository?.lidMapping) return null;
  try {
    return digitsFromPnJid(await socket.signalRepository.lidMapping.getPNForLID(lid));
  } catch {
    return null;
  }
}

function messageTimestampMs(message) {
  const raw = message?.messageTimestamp;
  const seconds = typeof raw === 'number' ? raw : Number(raw?.toString?.() ?? raw);
  return Number.isFinite(seconds) && seconds > 0 ? seconds * 1000 : Date.now();
}

async function loadSavedConfig() {
  try {
    return validateConnectBody(JSON.parse(await readFile(CONFIG_FILE, 'utf8')));
  } catch {
    return null;
  }
}

async function saveConfig(config) {
  try {
    await writeFile(CONFIG_FILE, JSON.stringify(config), { encoding: 'utf8', mode: 0o600 });
  } catch {
    console.warn('Não foi possível salvar a configuração local do webhook.');
  }
}

const sleep = (ms) => new Promise((resolve) => { setTimeout(resolve, ms).unref?.(); });

// Entrega com novas tentativas: o CRM pode estar recompilando ou fora do ar por alguns segundos.
// O webhook é idempotente pelo ID da mensagem, então reenviar não duplica o histórico.
async function postWebhook(event, data, config = activeConfig) {
  if (!config) return;
  const body = JSON.stringify({ event, instance: config.instanceName, data });
  for (let attempt = 0; attempt <= WEBHOOK_RETRY_DELAYS_MS.length; attempt += 1) {
    try {
      const response = await fetch(config.webhookUrl, {
        method: 'POST',
        headers: {
          'content-type': 'application/json',
          'x-fluxa-webhook-secret': config.webhookSecret,
        },
        body,
        signal: AbortSignal.timeout(WEBHOOK_TIMEOUT_MS),
      });
      if (response.ok) return;
      // Erros 4xx (segredo inválido, payload rejeitado) não melhoram com nova tentativa.
      if (response.status < 500 && response.status !== 429) {
        console.warn(`Webhook Fluxa recusou o evento ${event} (HTTP ${response.status}).`);
        return;
      }
    } catch {
      // Não registrar URL, segredo, payload ou conteúdo de mensagens.
    }
    if (attempt < WEBHOOK_RETRY_DELAYS_MS.length) await sleep(WEBHOOK_RETRY_DELAYS_MS[attempt]);
  }
  console.warn(`Não foi possível entregar o evento ${event} ao webhook Fluxa após várias tentativas.`);
}

function buildMessagePayload({ id, phone, fromMe, pushName, text, kind, timestampMs, lid }) {
  return {
    key: { id, remoteJid: `${phone}@s.whatsapp.net`, fromMe },
    phone,
    lid: lid ?? null,
    pushName: pushName ?? '',
    messageType: kind,
    timestamp: new Date(timestampMs).toISOString(),
    message: { conversation: text },
  };
}

// Encaminha mensagens recebidas e também as enviadas pelo próprio celular/WhatsApp Web
// (fromMe), para que o histórico do atendimento fique completo no CRM.
async function forwardMessages(upsert, config, socket, socketGeneration) {
  if (socketGeneration !== generation || !config) return;
  if (upsert?.type !== 'notify' && upsert?.type !== 'append') return;
  for (const message of upsert?.messages ?? []) {
    const key = message?.key;
    if (!key?.id || !isIndividualChat(key.remoteJid)) continue;
    const timestampMs = messageTimestampMs(message);
    if (Date.now() - timestampMs > MAX_MESSAGE_AGE_MS) continue;
    const described = describeMessage(message);
    if (!described) continue;
    const phone = await resolveChatPhone(socket, key);
    if (!phone) {
      console.warn('Mensagem ignorada: não foi possível identificar o número do contato.');
      continue;
    }
    const fromMe = key.fromMe === true;
    const data = buildMessagePayload({
      id: key.id,
      phone,
      fromMe,
      pushName: fromMe ? '' : (typeof message.pushName === 'string' ? message.pushName : ''),
      text: described.text,
      kind: described.kind,
      timestampMs,
      lid: [key.remoteJid, key.remoteJidAlt].find((jid) => typeof jid === 'string' && jid.endsWith('@lid')),
    });
    void postWebhook(fromMe ? 'MESSAGE_SENT' : 'MESSAGES_UPSERT', data, config);
  }
}

function notifyConnection(config, status) {
  void postWebhook('CONNECTION_UPDATE', { status, phone: status === 'connected' ? getConnectedPhone() : null }, config);
}

function scheduleRetry(socketGeneration, kind) {
  if (socketGeneration !== generation || retryTimer) return;
  let delay;
  if (kind === 'restartRequired') {
    restartRequiredRetries += 1;
    if (restartRequiredRetries > MAX_RESTART_REQUIRED_RETRIES) {
      connectionStatus = 'disconnected';
      return;
    }
    delay = 250;
  } else {
    transientRetries += 1;
    if (transientRetries > MAX_TRANSIENT_RETRIES) {
      connectionStatus = 'disconnected';
      return;
    }
    delay = Math.min(1_000 * (2 ** (transientRetries - 1)), 30_000);
  }
  retryTimer = setTimeout(() => {
    retryTimer = null;
    if (socketGeneration !== generation || !activeConfig) return;
    void createSocket(socketGeneration);
  }, delay);
  retryTimer.unref?.();
}

async function createSocket(socketGeneration) {
  const config = activeConfig;
  if (!config || socketGeneration !== generation) return;
  connectionStatus = 'connecting';
  qrCodeBase64 = null;

  try {
    const { state, saveCreds } = await useMultiFileAuthState(AUTH_DIR);
    if (socketGeneration !== generation) return;

    const socket = makeWASocket({ auth: state, logger: pino({ level: 'silent' }) });
    activeSocket = socket;

    socket.ev.on('creds.update', saveCreds);
    socket.ev.on('messages.upsert', (upsert) => {
      void forwardMessages(upsert, config, socket, socketGeneration).catch(() => {
        console.warn('Falha ao processar mensagens recebidas.');
      });
    });
    socket.ev.on('connection.update', async (update) => {
      if (socketGeneration !== generation) return;

      if (update.connection === 'connecting') {
        connectionStatus = 'connecting';
      } else if (update.connection === 'open') {
        connectionStatus = 'connected';
        qrCodeBase64 = null;
        transientRetries = 0;
        restartRequiredRetries = 0;
        clearRetryTimer();
        notifyConnection(config, 'connected');
      } else if (update.connection === 'close') {
        activeSocket = null;
        qrCodeBase64 = null;
        connectionStatus = 'disconnected';
        const statusCode = update.lastDisconnect?.error?.output?.statusCode;
        if (statusCode === DisconnectReason.loggedOut) {
          clearRetryTimer();
          notifyConnection(config, 'disconnected');
          // Sessão encerrada no celular: descarta a configuração salva para não reconectar sozinho.
          void rm(CONFIG_FILE, { force: true });
          return;
        }
        if (statusCode !== DisconnectReason.restartRequired) notifyConnection(config, 'connecting');
        if (statusCode === DisconnectReason.restartRequired) {
          scheduleRetry(socketGeneration, 'restartRequired');
        } else {
          scheduleRetry(socketGeneration, 'transient');
        }
      }

      if (update.qr) {
        try {
          const dataUrl = await QRCode.toDataURL(update.qr);
          if (socketGeneration === generation && connectionStatus !== 'connected') {
            qrCodeBase64 = dataUrl;
            connectionStatus = 'qr_required';
          }
        } catch {
          qrCodeBase64 = null;
        }
      }
    });
  } catch {
    if (socketGeneration !== generation) return;
    activeSocket = null;
    qrCodeBase64 = null;
    connectionStatus = 'disconnected';
    scheduleRetry(socketGeneration, 'transient');
  }
}

function startConnection(config) {
  generation += 1;
  clearRetryTimer();
  const oldSocket = activeSocket;
  activeSocket = null;
  closeQuietly(oldSocket);
  activeConfig = config;
  void saveConfig(config);
  transientRetries = 0;
  restartRequiredRetries = 0;
  qrCodeBase64 = null;
  connectionStatus = 'connecting';
  void createSocket(generation);
}

app.get('/status', (_req, res) => {
  res.json({
    configured: Boolean(activeConfig),
    status: connectionStatus,
    connected: connectionStatus === 'connected',
    phone: connectionStatus === 'connected' ? getConnectedPhone() : null,
  });
});

app.post('/connect', (req, res) => {
  const config = validateConnectBody(req.body);
  if (!config) {
    return res.status(400).json({ error: 'Informe instanceName, webhookUrl HTTP(S) válida e webhookSecret.' });
  }
  startConnection(config);
  return res.status(202).json({ status: connectionStatus });
});

app.get('/qrcode', (_req, res) => {
  res.json({ qrCodeBase64 });
});

app.post('/send', async (req, res) => {
  const phone = normalizePhone(req.body?.phone);
  const text = req.body?.text;
  if (!phone || typeof text !== 'string' || !text.trim() || text.length > 16_000) {
    return res.status(400).json({ error: 'Informe phone válido e text não vazio (até 16000 caracteres).' });
  }
  if (connectionStatus !== 'connected' || !activeSocket) {
    return res.status(503).json({ error: 'WhatsApp não está conectado.' });
  }

  const socket = activeSocket;
  const config = activeConfig;
  const jid = `${phone}@s.whatsapp.net`;
  try {
    const result = await socket.sendMessage(jid, { text });
    const key = result?.key;
    if (key?.id) {
      // O eco do próprio envio também chega por messages.upsert; o CRM deduplica pelo ID.
      void postWebhook('MESSAGE_SENT', buildMessagePayload({
        id: key.id,
        phone,
        fromMe: true,
        text,
        kind: 'text',
        timestampMs: Date.now(),
      }), config);
    }
    return res.json({ success: true, id: key?.id ?? null });
  } catch {
    // Não expor nem registrar telefone, mensagem ou detalhes potencialmente sensíveis.
    return res.status(502).json({ error: 'Falha ao enviar a mensagem pelo WhatsApp.' });
  }
});

app.use((error, _req, res, _next) => {
  if (error?.type === 'entity.too.large') {
    return res.status(413).json({ error: 'Corpo da requisição excede o limite de 64 KB.' });
  }
  if (error instanceof SyntaxError && 'body' in error) {
    return res.status(400).json({ error: 'JSON inválido.' });
  }
  return res.status(500).json({ error: 'Erro interno do serviço.' });
});

app.listen(PORT, HOST, () => {
  console.log(`Serviço WhatsApp Fluxa ouvindo em ${HOST}:${PORT}.`);
  void resumeSavedSession();
});

// Se já existe sessão pareada e configuração do webhook, reconecta sem pedir QR de novo.
async function resumeSavedSession() {
  if (activeConfig || !existsSync(path.join(AUTH_DIR, 'creds.json'))) return;
  const saved = await loadSavedConfig();
  if (!saved) {
    console.log('Sessão salva encontrada; clique em Conectar WhatsApp no Fluxa para retomar.');
    return;
  }
  console.log('Retomando sessão WhatsApp salva.');
  startConnection(saved);
}
