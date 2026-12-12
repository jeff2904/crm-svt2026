import type { ApiConfig } from './types'

export interface DocumentLookupResult {
  name: string
  address?: string
  raw: unknown
}

function headers(config: ApiConfig, hasBody: boolean): Record<string, string> {
  const h: Record<string, string> = { Accept: 'application/json' }
  if (hasBody) h['Content-Type'] = 'application/json'
  // apiperu y Decolecta usan Bearer; un endpoint personalizado también puede usarlo.
  // Detectamos Decolecta por URL para que funcione incluso si el proveedor quedó mal seleccionado.
  const bearerProvider =
    config.provider === 'apiperu' ||
    config.provider === 'decolecta' ||
    config.provider === 'custom' ||
    /api\.decolecta\.com/i.test(config.urlTemplate)
  if (config.token && bearerProvider && !config.urlTemplate.includes('{token}')) {
    h.Authorization = `Bearer ${config.token}`
  }
  return h
}

function pickString(source: unknown, keys: string[]): string | undefined {
  if (!source || typeof source !== 'object') return undefined
  const record = source as Record<string, unknown>
  for (const key of keys) {
    const value = record[key]
    if (typeof value === 'string' && value.trim()) return value.trim()
  }
  return undefined
}

function extractName(payload: unknown): string {
  if (!payload || typeof payload !== 'object') return ''
  const record = payload as Record<string, unknown>
  const data = (record.data && typeof record.data === 'object' ? record.data : null) as Record<string, unknown> | null
  const candidates = [data, record, record.result, record.persona].filter(Boolean) as Record<string, unknown>[]
  for (const candidate of candidates) {
    // Decolecta/RENIEC entrega first_name + apellidos. Componemos en orden
    // nombres → apellido paterno → apellido materno, no como full_name (que
    // viene con los apellidos primero).
    const firstName = pickString(candidate, ['first_name'])
    const paternal = pickString(candidate, ['first_last_name', 'apellido_paterno', 'apellidoPaterno'])
    const maternal = pickString(candidate, ['second_last_name', 'apellido_materno', 'apellidoMaterno'])
    if (firstName && (paternal || maternal)) {
      const composed = [firstName, paternal, maternal].filter(Boolean).join(' ').trim()
      if (composed) return composed
    }

    const full = pickString(candidate, [
      'nombre_completo',
      'nombreCompleto',
      'full_name',
      'razon_social',
      'razonSocial',
      'nombre',
      'nombres',
      'name',
    ])
    const apellidos = [
      pickString(candidate, ['apellidoPaterno', 'apellido_paterno', 'paterno', 'first_last_name']),
      pickString(candidate, ['apellidoMaterno', 'apellido_materno', 'materno', 'second_last_name']),
    ]
      .filter(Boolean)
      .join(' ')
    if (full && apellidos && !full.toUpperCase().includes(apellidos.split(' ')[0]?.toUpperCase() || '###')) {
      return `${full} ${apellidos}`.trim()
    }
    if (full) return full
  }
  return ''
}

function extractAddress(payload: unknown): string | undefined {
  if (!payload || typeof payload !== 'object') return undefined
  const record = payload as Record<string, unknown>
  const data = (record.data && typeof record.data === 'object' ? record.data : null) as Record<string, unknown> | null
  const candidates = [data, record, record.result].filter(Boolean) as Record<string, unknown>[]
  for (const candidate of candidates) {
    const address = pickString(candidate, [
      'direccion',
      'direccion_completa',
      'domicilio_fiscal',
      'domicilioFiscal',
      'address',
    ])
    if (address) return address
  }
  return undefined
}

async function request(config: ApiConfig, doc: string, kind: 'dni' | 'ruc'): Promise<DocumentLookupResult> {
  const withPlaceholder = config.urlTemplate.includes(`{${kind}}`)
  let url = config.urlTemplate
    .replace(`{${kind}}`, encodeURIComponent(doc))
    .replace('{token}', encodeURIComponent(config.token || ''))
  const hasBody = !withPlaceholder
  if (!withPlaceholder) url = config.urlTemplate.replace('{token}', encodeURIComponent(config.token || ''))

  const controller = new AbortController()
  const timer = setTimeout(() => controller.abort(), 9000)
  try {
    const response = await fetch(url, {
      method: hasBody ? 'POST' : 'GET',
      headers: headers(config, hasBody),
      body: hasBody ? JSON.stringify({ [kind]: doc, documento: doc }) : undefined,
      signal: controller.signal,
    })
    if (!response.ok) {
      const raw = await response.text().catch(() => '')
      let detail = ''
      try {
        const parsed = JSON.parse(raw) as Record<string, unknown>
        detail = String(parsed.error ?? parsed.message ?? parsed.detail ?? '').trim()
      } catch {
        detail = raw.trim()
      }
      const suffix = detail ? `: ${detail.slice(0, 180)}` : ''
      if (response.status === 401 || response.status === 403) {
        throw new Error(`Token de API inválido o sin permisos${suffix}`)
      }
      if (response.status === 404) throw new Error('No se encontró información para ese documento.')
      if (response.status === 400 || response.status === 422) {
        throw new Error(`El documento no es válido o no existe en la API${suffix}`)
      }
      throw new Error(`La API respondió ${response.status}${suffix}`)
    }
    const payload = (await response.json()) as unknown
    const name = extractName(payload)
    if (!name) throw new Error('La API no devolvió un nombre válido.')
    return { name, address: extractAddress(payload), raw: payload }
  } catch (error) {
    if ((error as Error)?.name === 'AbortError') throw new Error('La consulta tardó demasiado. Intenta de nuevo.')
    if (error instanceof TypeError) {
      throw new Error('No se pudo conectar con la API. Revisa la URL, el token o si el proveedor permite CORS.')
    }
    throw error
  } finally {
    clearTimeout(timer)
  }
}

export async function lookupDni(dni: string, config: ApiConfig): Promise<DocumentLookupResult> {
  if (!config.enabled) throw new Error('La consulta de DNI no está activada en Ajustes.')
  if (!config.urlTemplate) throw new Error('Configura la URL de la API de DNI.')
  return request(config, dni, 'dni')
}

export async function lookupRuc(ruc: string, config: ApiConfig): Promise<DocumentLookupResult> {
  if (!config.enabled) throw new Error('La consulta de RUC no está activada en Ajustes.')
  if (!config.urlTemplate) throw new Error('Configura la URL de la API de RUC.')
  return request(config, ruc, 'ruc')
}
