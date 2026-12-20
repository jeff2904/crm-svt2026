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

const ticketData = {
  expired: false,
  outcome: 'vigente',
  expiresAt: '2027-01-15T15:00:00.000Z',
  ticket: {
    folio: 'FG-2026-0005',
    type: 'FG',
    status: 'listo',
    publicCode: 'TESTCODE',
    trackingToken: 'tracking-test',
    equipmentCode: 'EQ-2026-0003',
    createdAt: '2026-12-16T15:00:00.000Z',
    updatedAt: '2026-12-16T22:00:00.000Z',
    reentry: false,
    client: {
      name: 'María Fernanda Ríos',
      docType: 'DNI',
      docNumber: '73819204',
      phone: '986998769',
      address: 'Calle Las Flores 245',
      city: 'Iquitos',
    },
    equipment: { type: 'Televisor', brand: 'TCL', model: '43S6500', serial: 'SN-TCL-8891' },
    issue: 'Enciende pero la pantalla queda en negro; se escucha un zumbido.',
    accessories: ['Cargador', 'Control remoto'],
    observations: 'Pantalla con rayaduras leves.',
    checklist: {
      powerOn: true,
      screen: true,
      audio: true,
      ports: true,
      buttons: true,
      charger: true,
      camera: false,
      scratches: true,
      waterDamage: false,
      missingScrews: false,
      photoIncluded: false,
    },
    photoCount: 0,
    warrantyInfo: null,
    diagnosis: {
      fee: 30,
      chargedAtIntake: true,
      paidAtIntake: 30,
      paymentMethod: 'efectivo',
      decision: 'pending',
      notes: '',
    },
    quote: { items: [], labor: 0, discount: 0, agreedTotal: 0 },
    clientSignatureUrl: null,
    clientSignedAt: '2026-12-16T15:30:00.000Z',
    acceptedTerms: true,
  },
  settings: {
    business: {
      name: 'SERVITEC R&J',
      tagline: 'Servicio Técnico Especializado',
      ruc: '20610365885',
      address: 'Ricardo Palma 672',
      city: 'Iquitos',
      phone: '923835011',
      whatsapp: '923835011',
      email: '',
      schedule: 'Lun a Vie: 9:00 a.m. - 1:00 p.m. y 3:00 p.m. - 7:00 p.m. | Sáb: 9:00 a.m. - 1:00 p.m.',
      technician: 'Ricardo Palma',
      website: '',
    },
    branding: { brandColor: '#4f46e5', egColor: '#0f9f6e', fgColor: '#2563eb', showLogoOnTicket: false, sealText: '' },
    documents: {
      ticketTerms:
        '1. El equipo se recibe para revisión y diagnóstico técnico. 2. El respaldo de la información es responsabilidad del cliente. 3. La garantía cubre únicamente la falla reparada.',
      legalNote: 'El equipo no retirado dentro del plazo será considerado en abandono.',
      signatureNote: 'Firma del cliente como aceptación de las condiciones.',
      abandonmentNote: 'Si el equipo no es retirado dentro de {dias} días calendario, será declarado en abandono.',
      showQrOnTicket: true,
      showScheduleOnDocs: true,
    },
    operation: { abandonmentDays: 30 },
    integrations: { shortLinkBase: 'http://127.0.0.1:4179' },
  },
}

const server = createServer(async (req, res) => {
  const url = new URL(req.url, 'http://localhost')
  if (url.pathname === '/.netlify/functions/ticket') {
    if (url.searchParams.get('code') === 'EXPTEST') {
      res.writeHead(200, { 'content-type': 'application/json; charset=utf-8' })
      res.end(
        JSON.stringify({
          expired: true,
          outcome: 'abandonado',
          expiresAt: '2026-12-31T15:00:00.000Z',
          abandonment: {
            folio: 'FG-2026-0005',
            type: 'FG',
            status: 'listo',
            publicCode: 'EXPTEST',
            equipmentCode: 'EQ-2026-0003',
            createdAt: '2026-12-01T15:00:00.000Z',
            client: { name: 'María Fernanda Ríos', docType: 'DNI', docNumber: '73819204', phone: '986998769', address: 'Calle Las Flores 245', city: 'Iquitos' },
            equipment: { type: 'Televisor', brand: 'TCL', model: '43S6500', serial: 'SN-TCL-8891' },
          },
          settings: ticketData.settings,
        }),
      )
    } else if (url.searchParams.get('code') === 'TESTCODE') {
      if (url.searchParams.get('verify') === '1') {
        res.writeHead(200, { 'content-type': 'application/json; charset=utf-8' })
        res.end(JSON.stringify({ ok: url.searchParams.get('doc') === '73819204' }))
      } else {
        res.writeHead(200, { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store' })
        res.end(JSON.stringify(ticketData))
      }
    } else {
      res.writeHead(404, { 'content-type': 'application/json; charset=utf-8' })
      res.end(JSON.stringify({ error: 'Ticket no encontrado.' }))
    }
    return
  }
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
  const isAppRoute = !extname(requested) && (requested === '' || requested.startsWith('s/') || requested.startsWith('t/'))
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
