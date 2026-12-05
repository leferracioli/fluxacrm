import { createServer } from 'node:http'
import { createReadStream } from 'node:fs'
import { stat } from 'node:fs/promises'
import { Readable } from 'node:stream'
import { extname, resolve, sep } from 'node:path'

globalThis.__FLUXA_CONFIG__ = {
  supabaseUrl: process.env.VITE_SUPABASE_URL ?? '',
  supabaseAnonKey: process.env.VITE_SUPABASE_ANON_KEY ?? '',
}

const { default: serverEntry } = await import('./dist/server/server.js')

const clientRoot = resolve('dist/client')
const mimeTypes = {
  '.css': 'text/css; charset=utf-8',
  '.gif': 'image/gif',
  '.html': 'text/html; charset=utf-8',
  '.ico': 'image/x-icon',
  '.jpeg': 'image/jpeg',
  '.jpg': 'image/jpeg',
  '.js': 'text/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.map': 'application/json; charset=utf-8',
  '.png': 'image/png',
  '.svg': 'image/svg+xml',
  '.txt': 'text/plain; charset=utf-8',
  '.webp': 'image/webp',
  '.woff': 'font/woff',
  '.woff2': 'font/woff2',
}

function sendRuntimeConfig(response) {
  const config = JSON.stringify(globalThis.__FLUXA_CONFIG__).replaceAll('<', '\\u003c')

  response.writeHead(200, {
    'Cache-Control': 'no-store',
    'Content-Type': 'text/javascript; charset=utf-8',
    'X-Content-Type-Options': 'nosniff',
  })
  response.end(`window.__FLUXA_CONFIG__ = ${config};`)
}

async function sendStaticFile(request, response, pathname) {
  let decodedPath
  try {
    decodedPath = decodeURIComponent(pathname)
  } catch {
    response.writeHead(400).end('Bad Request')
    return true
  }

  if (!extname(decodedPath)) return false
  const filePath = resolve(clientRoot, `.${decodedPath}`)
  if (!filePath.startsWith(`${clientRoot}${sep}`)) {
    response.writeHead(403).end('Forbidden')
    return true
  }

  try {
    const fileInfo = await stat(filePath)
    if (!fileInfo.isFile()) return false

    response.writeHead(200, {
      'Cache-Control': decodedPath.startsWith('/assets/')
        ? 'public, max-age=31536000, immutable'
        : 'public, max-age=300',
      'Content-Length': fileInfo.size,
      'Content-Type': mimeTypes[extname(filePath).toLowerCase()] ?? 'application/octet-stream',
      'X-Content-Type-Options': 'nosniff',
    })
    if (request.method === 'HEAD') response.end()
    else createReadStream(filePath).pipe(response)
    return true
  } catch (error) {
    if (error?.code === 'ENOENT' || error?.code === 'ENOTDIR') return false
    throw error
  }
}

const server = createServer(async (incoming, outgoing) => {
  try {
    const forwardedProto = incoming.headers['x-forwarded-proto']
    const forwardedHost = incoming.headers['x-forwarded-host']
    const protocol = (Array.isArray(forwardedProto) ? forwardedProto[0] : forwardedProto)?.split(',')[0]?.trim() || 'http'
    const host = (Array.isArray(forwardedHost) ? forwardedHost[0] : forwardedHost)?.split(',')[0]?.trim()
      || incoming.headers.host
      || 'localhost'
    const url = new URL(incoming.url ?? '/', `${protocol}://${host}`)

    if (url.pathname === '/runtime-config.js') {
      sendRuntimeConfig(outgoing)
      return
    }
    if (await sendStaticFile(incoming, outgoing, url.pathname)) return

    const headers = new Headers()
    for (const [name, value] of Object.entries(incoming.headers)) {
      if (value === undefined) continue
      headers.set(name, Array.isArray(value) ? value.join(name === 'cookie' ? '; ' : ', ') : value)
    }

    const method = incoming.method ?? 'GET'
    const init = { method, headers }
    if (method !== 'GET' && method !== 'HEAD') {
      Object.assign(init, { body: Readable.toWeb(incoming), duplex: 'half' })
    }

    const webRequest = new Request(url, init)
    const webResponse = await serverEntry.fetch(webRequest)
    outgoing.statusCode = webResponse.status
    webResponse.headers.forEach((value, name) => {
      if (name.toLowerCase() !== 'set-cookie') outgoing.setHeader(name, value)
    })
    const cookies = webResponse.headers.getSetCookie?.()
    if (cookies?.length) outgoing.setHeader('set-cookie', cookies)

    if (method === 'HEAD' || !webResponse.body) outgoing.end()
    else Readable.fromWeb(webResponse.body).pipe(outgoing)
  } catch (error) {
    console.error('Falha ao processar a requisição HTTP:', error)
    if (!outgoing.headersSent) outgoing.writeHead(500, { 'Content-Type': 'text/plain; charset=utf-8' })
    outgoing.end('Erro interno do servidor.')
  }
})

const port = Number.parseInt(process.env.PORT ?? '3000', 10)
if (!Number.isInteger(port) || port < 1 || port > 65535) {
  throw new Error('A variável PORT deve conter uma porta válida entre 1 e 65535.')
}

server.listen(port, '0.0.0.0', () => {
  console.log(`Fluxa CRM ouvindo na porta ${port}.`)
})
