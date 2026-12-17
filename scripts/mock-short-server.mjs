import { createServer } from 'node:http'
import { readFile } from 'node:fs/promises'
import { extname, join, normalize } from 'node:path'

const root = join(process.cwd(), 'dist')
const types = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.webmanifest': 'application/manifest+json',
  '.woff2': 'font/woff2',
}

const data = {
  folio: 'FG-2026-0005',
  type: 'FG',
  status: 'listo',
  equipment: 'Microondas Philips 25 L',
  receivedAt: '2026-12-15T15:00:00.000Z',
  updatedAt: '2026-12-16T22:00:00.000Z',
  deliveredAt: null,
  estimated: 150,
  businessName: 'SERVITEC R&J',
  businessPhone: '923835011',
  businessSchedule: 'Lun a Vie: 9:00 a.m. - 1:00 p.m. y 3:00 p.m. - 7:00 p.m. | Sáb: 9:00 a.m. - 1:00 p.m.',
  statusHistory: [
    { status: 'recibido', at: '2026-12-15T15:00:00.000Z' },
    { status: 'diagnostico', at: '2026-12-15T17:00:00.000Z' },
    { status: 'listo', at: '2026-12-16T22:00:00.000Z' },
  ],
}

const server = createServer(async (req, res) => {
  const url = new URL(req.url, 'http://localhost')
  if (url.pathname === '/.netlify/functions/track') {
    if (url.searchParams.get('code') === 'TESTCODE') {
      res.writeHead(200, { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store' })
      res.end(JSON.stringify(data))
    } else {
      res.writeHead(404, { 'content-type': 'application/json; charset=utf-8' })
      res.end(JSON.stringify({ error: 'Código no encontrado.' }))
    }
    return
  }
  const requested = normalize(url.pathname).replace(/^([/\\])+/, '').replace(/\\/g, '/')
  const isAppRoute = !extname(requested) && (requested === '' || requested.startsWith('s/'))
  const file = isAppRoute ? 'index.html' : requested
  try {
    const body = await readFile(join(root, file))
    res.writeHead(200, { 'content-type': types[extname(file)] || 'application/octet-stream' })
    res.end(body)
  } catch {
    res.writeHead(404, { 'content-type': 'text/plain' })
    res.end('Not found')
  }
})
server.listen(4179, '127.0.0.1', () => console.log('mock on 4179'))
