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
    businessSchedule: 'Lun a Vie: 9:00 a.m. - 1:00 p.m.',
  }),
})
const { default: handler } = await import('../netlify/functions/track.mjs')
const response = await handler(new Request('https://svt.pe/s/ABC12345'))
const html = await response.text()
console.log('status', response.status, 'has folio', html.includes('FG-2026-0007'), 'has short code data', html.includes('TV TCL 43S6500'))
globalThis.fetch = async () => ({ ok: true, json: async () => null })
const missing = await handler(new Request('https://svt.pe/s/NOPE1234'))
console.log('missing', missing.status, (await missing.text()).includes('Enlace no encontrado'))
globalThis.fetch = originalFetch
