/**
 * Proxy de Decolecta para la PWA.
 *
 * La API key vive en la variable de entorno DECOLECTA_API_KEY de Netlify,
 * nunca en el navegador.
 *
 * Uso desde la app (proveedor "Personalizado"):
 *   DNI: https://TU-SITIO.netlify.app/.netlify/functions/decolecta?tipo=dni&numero={dni}
 *   RUC: https://TU-SITIO.netlify.app/.netlify/functions/decolecta?tipo=ruc&numero={ruc}
 */

const DECOLECTA_BASE = 'https://api.decolecta.com'

function corsHeaders() {
  return {
    'Access-Control-Allow-Origin': process.env.ALLOWED_ORIGIN || '*',
    'Access-Control-Allow-Methods': 'GET, OPTIONS',
    'Access-Control-Allow-Headers': 'Content-Type, Accept, Authorization',
    'Content-Type': 'application/json; charset=utf-8',
    'Cache-Control': 'no-store',
  }
}

function reply(statusCode, body) {
  return {
    statusCode,
    headers: corsHeaders(),
    body: JSON.stringify(body),
  }
}

export async function handler(event) {
  if (event.httpMethod === 'OPTIONS') {
    return { statusCode: 204, headers: corsHeaders(), body: '' }
  }
  if (event.httpMethod !== 'GET') {
    return reply(405, { error: 'Método no permitido.' })
  }

  const params = event.queryStringParameters || {}
  const tipo = params.tipo === 'ruc' ? 'ruc' : 'dni'
  const numero = String(params.numero || '').replace(/\D/g, '')
  if (tipo === 'dni' && numero.length !== 8) return reply(400, { error: 'El DNI debe tener 8 dígitos.' })
  if (tipo === 'ruc' && numero.length !== 11) return reply(400, { error: 'El RUC debe tener 11 dígitos.' })

  const apiKey = process.env.DECOLECTA_API_KEY
  if (!apiKey) {
    return reply(500, { error: 'Falta configurar DECOLECTA_API_KEY en Netlify.' })
  }

  const path = tipo === 'dni' ? '/v1/reniec/dni' : '/v1/sunat/ruc'
  try {
    const upstream = await fetch(`${DECOLECTA_BASE}${path}?numero=${encodeURIComponent(numero)}`, {
      headers: {
        Authorization: `Bearer ${apiKey}`,
        Accept: 'application/json',
      },
    })
    const text = await upstream.text()
    return {
      statusCode: upstream.status,
      headers: corsHeaders(),
      body: text,
    }
  } catch {
    return reply(502, { error: 'No se pudo conectar con Decolecta.' })
  }
}
