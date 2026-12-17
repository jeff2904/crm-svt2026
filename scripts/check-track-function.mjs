process.env.SUPABASE_URL = 'https://example.supabase.co'
process.env.SUPABASE_ANON_KEY = 'anon'
const originalFetch = globalThis.fetch
globalThis.fetch = async () => ({
  ok: true,
  json: async () => ({
    folio: 'FG-2026-0007',
    type: 'FG',
    status: 'listo',
    equipment: 'TV TCL 43S6500',
    receivedAt: '2026-12-01T15:00:00.000Z',
    updatedAt: '2026-12-13T15:00:00.000Z',
    deliveredAt: null,
    estimated: 150,
    businessName: 'SERVITEC R&J',
    businessPhone: '923835011',
    businessSchedule: 'Lun a Vie',
    statusHistory: [{ status: 'recibido', at: '2026-12-01T15:00:00.000Z' }],
  }),
})
const { default: handler } = await import('../netlify/functions/track.mjs')
const jsonResponse = await handler(new Request('https://svt.pe/s/ABC12345?format=json'))
const data = await jsonResponse.json()
console.log('json status', jsonResponse.status, 'folio', data.folio, 'history', data.statusHistory?.length)
const htmlResponse = await handler(new Request('https://svt.pe/s/ABC12345'))
const html = await htmlResponse.text()
console.log('html status', htmlResponse.status, 'has folio', html.includes('FG-2026-0007'))
globalThis.fetch = async () => ({ ok: true, json: async () => null })
const missing = await handler(new Request('https://svt.pe/s/NOPE1234?format=json'))
console.log('missing json', missing.status, (await missing.json()).error)
globalThis.fetch = originalFetch
