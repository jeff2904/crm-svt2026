process.env.SUPABASE_URL = 'https://example.supabase.co'
process.env.SUPABASE_ANON_KEY = 'anon'
const originalFetch = globalThis.fetch
globalThis.fetch = async (url, options) => {
  const target = String(url)
  if (target.endsWith('/rpc/public_ticket_verify')) {
    const body = JSON.parse(options.body)
    return { ok: true, json: async () => body.p_doc === '12345678' }
  }
  if (target.endsWith('/rpc/public_ticket_code')) {
    return {
      ok: true,
      json: async () => ({ expired: false, outcome: 'vigente', ticket: { folio: 'FG-2026-0001' } }),
    }
  }
  return { ok: false, json: async () => null }
}
const { default: handler } = await import('../netlify/functions/ticket.mjs')
const view = await handler(new Request('https://crm-svt.netlify.app/.netlify/functions/ticket?code=CODE1234'))
console.log('view', view.status, (await view.json()).ticket.folio)
const good = await handler(new Request('https://crm-svt.netlify.app/.netlify/functions/ticket?code=CODE1234&verify=1&doc=12345678'))
console.log('verify good', good.status, (await good.json()).ok)
const bad = await handler(new Request('https://crm-svt.netlify.app/.netlify/functions/ticket?code=CODE1234&verify=1&doc=00000000'))
console.log('verify bad', bad.status, (await bad.json()).ok)
globalThis.fetch = originalFetch
