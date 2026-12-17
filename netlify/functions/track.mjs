const STATUS_LABELS = {
  recibido: 'Recibido en el taller',
  diagnostico: 'En diagnóstico',
  espera: 'Esperando aprobación o repuesto',
  reparacion: 'En reparación',
  listo: 'Listo para entregar',
  entregado: 'Entregado',
  no_reparado: 'No reparado',
  cancelado: 'Servicio cancelado',
}

function escapeHtml(value) {
  return String(value ?? '')
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&#39;')
}

function page({ data, error = false }) {
  const status = data?.status || ''
  const label = STATUS_LABELS[status] || status || 'Sin estado'
  const title = data ? `${escapeHtml(data.businessName || 'Taller')} · ${escapeHtml(data.folio || '')}` : 'Seguimiento'
  const body = data
    ? `
      <div class="eyebrow">${escapeHtml(data.businessName || 'Servicio técnico')}</div>
      <h1>${escapeHtml(data.folio || '')}</h1>
      <div class="status ${escapeHtml(status)}">${escapeHtml(label)}</div>
      <p class="equipment">${escapeHtml(data.equipment || 'Equipo')}</p>
      <dl>
        <div><dt>Ingreso</dt><dd>${escapeHtml(formatDate(data.receivedAt))}</dd></div>
        <div><dt>Última actualización</dt><dd>${escapeHtml(formatDate(data.updatedAt))}</dd></div>
        ${data.deliveredAt ? `<div><dt>Entrega</dt><dd>${escapeHtml(formatDate(data.deliveredAt))}</dd></div>` : ''}
        ${data.estimated != null ? `<div><dt>Total acordado</dt><dd>S/ ${Number(data.estimated).toFixed(2)}</dd></div>` : ''}
      </dl>
      ${data.businessSchedule ? `<p class="schedule">${escapeHtml(data.businessSchedule)}</p>` : ''}
      ${data.businessPhone ? `<a class="button" href="tel:${escapeHtml(data.businessPhone)}">Llamar al taller</a>` : ''}
    `
    : `<div class="eyebrow">Seguimiento</div><h1>Enlace no encontrado</h1><p class="equipment">${escapeHtml(error ? 'No se pudo consultar el estado. Intenta nuevamente.' : 'El código no existe o el servicio fue eliminado.')}</p>`

  return `<!doctype html>
<html lang="es-PE">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="robots" content="noindex">
<title>${title}</title>
<style>
  :root{--ink:#111827;--muted:#6b7280;--line:#e5e7eb;--surface:#fff;--canvas:#f4f5fa;--accent:#4f46e5;--soft:#eef2ff;--ok:#059669;--warn:#d97706;--danger:#dc2626}
  *{box-sizing:border-box}body{margin:0;min-height:100vh;background:var(--canvas);color:var(--ink);font-family:Inter,"Segoe UI",system-ui,sans-serif;display:grid;place-items:center;padding:24px}
  main{width:100%;max-width:430px;background:var(--surface);border:1px solid var(--line);border-radius:24px;padding:28px;box-shadow:0 18px 50px -24px rgba(17,24,39,.35)}
  .eyebrow{font-size:11px;font-weight:800;letter-spacing:.14em;text-transform:uppercase;color:var(--accent)}
  h1{font-size:34px;line-height:1;letter-spacing:-.04em;margin:12px 0 14px;font-family:"Plus Jakarta Sans",Inter,sans-serif}
  .status{display:inline-flex;border:1px solid var(--line);border-radius:999px;padding:6px 10px;font-size:11px;font-weight:800;background:var(--soft);color:var(--accent)}
  .status.entregado,.status.listo{background:#ecfdf5;color:var(--ok);border-color:#a7f3d0}
  .status.cancelado,.status.no_reparado{background:#fef2f2;color:var(--danger);border-color:#fecaca}
  .status.espera{background:#fffbeb;color:var(--warn);border-color:#fde68a}
  .equipment{font-size:14px;font-weight:600;line-height:1.45;margin:14px 0 20px;color:var(--muted)}
  dl{display:grid;gap:10px;margin:0;padding:16px 0;border-top:1px solid var(--line);border-bottom:1px solid var(--line)}
  dl div{display:flex;justify-content:space-between;gap:16px;font-size:12px}dt{color:var(--muted)}dd{margin:0;font-weight:700;text-align:right}
  .schedule{font-size:11px;line-height:1.5;color:var(--muted);margin:16px 0 0;white-space:pre-line}
  .button{display:block;margin-top:18px;border-radius:12px;padding:11px 14px;text-align:center;text-decoration:none;background:var(--accent);color:#fff;font-size:12px;font-weight:800}
  .foot{text-align:center;font-size:10px;color:var(--muted);margin-top:16px}
</style>
</head>
<body><main>${body}<p class="foot">Seguimiento seguro · no compartas este enlace</p></main></body>
</html>`
}

function formatDate(value) {
  if (!value) return '—'
  const date = new Date(value)
  if (Number.isNaN(date.getTime())) return '—'
  return new Intl.DateTimeFormat('es-PE', {
    timeZone: 'America/Lima',
    day: '2-digit',
    month: 'short',
    year: 'numeric',
  }).format(date)
}

export default async (request) => {
  const url = new URL(request.url)
  const code = (url.searchParams.get('code') || url.pathname.split('/').pop() || '').trim().toUpperCase()
  const supabaseUrl = (process.env.SUPABASE_URL || '').replace(/\/+$/, '')
  const anonKey = process.env.SUPABASE_ANON_KEY || ''

  const headers = {
    'content-type': 'text/html; charset=utf-8',
    'cache-control': 'no-store',
    'x-content-type-options': 'nosniff',
    'referrer-policy': 'no-referrer',
  }
  const jsonHeaders = {
    'content-type': 'application/json; charset=utf-8',
    'cache-control': 'no-store',
    'x-content-type-options': 'nosniff',
    'referrer-policy': 'no-referrer',
  }
  const wantsJson =
    url.searchParams.get('format') === 'json' || (request.headers.get('accept') || '').includes('application/json')

  const json = (body, status) => new Response(JSON.stringify(body), { status, headers: jsonHeaders })

  if (!code || !supabaseUrl || !anonKey) {
    if (wantsJson) return json({ error: 'Seguimiento no disponible: falta configuración del servidor.' }, 500)
    return new Response(page({ error: !code }), { status: code ? 500 : 404, headers })
  }

  try {
    const response = await fetch(`${supabaseUrl}/rest/v1/rpc/public_track_code`, {
      method: 'POST',
      headers: {
        apikey: anonKey,
        authorization: `Bearer ${anonKey}`,
        'content-type': 'application/json',
      },
      body: JSON.stringify({ p_code: code }),
    })
    if (!response.ok) throw new Error(`Supabase ${response.status}`)
    const data = await response.json()
    if (!data) {
      if (wantsJson) return json({ error: 'Código no encontrado.' }, 404)
      return new Response(page({ error: false }), { status: 404, headers })
    }
    if (wantsJson) return json(data, 200)
    return new Response(page({ data }), { status: 200, headers })
  } catch (error) {
    console.error('track function error', error instanceof Error ? error.message : error)
    if (wantsJson) return json({ error: 'No se pudo consultar el seguimiento.' }, 502)
    return new Response(page({ error: true }), { status: 502, headers })
  }
}
