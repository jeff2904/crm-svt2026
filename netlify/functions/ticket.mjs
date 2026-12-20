const json = (body, status = 200) =>
  new Response(JSON.stringify(body), {
    status,
    headers: {
      'content-type': 'application/json; charset=utf-8',
      'cache-control': 'no-store',
      'x-content-type-options': 'nosniff',
      'referrer-policy': 'no-referrer',
    },
  })

export default async (request) => {
  const url = new URL(request.url)
  const code = (url.searchParams.get('code') || url.searchParams.get('token') || '').trim().toUpperCase()
  const doc = (url.searchParams.get('doc') || '').trim()
  const supabaseUrl = (process.env.SUPABASE_URL || '').replace(/\/+$/, '')
  const anonKey = process.env.SUPABASE_ANON_KEY || ''

  if (!code) return json({ error: 'Código requerido.' }, 400)
  if (!supabaseUrl || !anonKey) return json({ error: 'Ticket no disponible: falta configuración del servidor.' }, 500)

  const rpc = async (name, body) => {
    const response = await fetch(`${supabaseUrl}/rest/v1/rpc/${name}`, {
      method: 'POST',
      headers: {
        apikey: anonKey,
        authorization: `Bearer ${anonKey}`,
        'content-type': 'application/json',
      },
      body: JSON.stringify(body),
    })
    if (!response.ok) throw new Error(`Supabase ${response.status}`)
    return response.json()
  }

  try {
    if (url.searchParams.get('verify') === '1') {
      const ok = await rpc('public_ticket_verify', { p_code: code, p_doc: doc })
      return json({ ok: Boolean(ok) })
    }
    const data = await rpc('public_ticket_code', { p_code: code })
    if (!data) return json({ error: 'Ticket no encontrado.' }, 404)
    return json(data)
  } catch (error) {
    console.error('ticket function error', error instanceof Error ? error.message : error)
    return json({ error: 'No se pudo consultar el ticket.' }, 502)
  }
}
