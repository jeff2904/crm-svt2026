import type { Settings } from './types'
import type { CounterKind } from './db'
import { getSupabaseClient } from './supabase'

export interface FolioClaim {
  folio: string
  next: number
}

/**
 * Reserva un correlativo en Supabase. Evita que dos navegadores usen el mismo
 * número. Si no hay nube configurada o el dispositivo está offline, devuelve
 * null y el sistema usa el contador local.
 */
export async function claimCloudFolio(settings: Settings, kind: CounterKind): Promise<FolioClaim | null> {
  const cfg = settings.integrations.supabase
  if (!cfg.enabled || !cfg.url.trim() || !cfg.anonKey.trim() || !cfg.shopId) return null
  if (typeof navigator !== 'undefined' && !navigator.onLine) return null

  const client = getSupabaseClient(cfg.url, cfg.anonKey)
  if (!client) return null

  const { data: sessionData } = await client.auth.getSession()
  if (!sessionData.session) {
    throw new Error('Inicia sesión en Supabase para asignar correlativos sin duplicados.')
  }

  const counter = settings.counters[kind]
  const currentYear = new Date().getFullYear()
  const next = counter.year < currentYear ? 1 : Math.max(1, counter.next || 1)
  let timer: ReturnType<typeof setTimeout> | null = null
  const timeout = new Promise<never>((_, reject) => {
    timer = setTimeout(() => reject(new Error('La nube tardó demasiado en reservar el correlativo.')), 8_000)
  })
  try {
    const { data, error } = await Promise.race([
      client.rpc('claim_folio', {
        p_shop_id: cfg.shopId,
        p_kind: kind,
        p_prefix: counter.prefix || kind,
        p_year: currentYear,
        p_padding: counter.padding || 4,
        p_start: next,
      }),
      timeout,
    ])
    if (error) {
      const message = error.message || ''
      if (/claim_folio|does not exist|schema/i.test(message)) {
        throw new Error('Actualiza el esquema de Supabase con supabase/schema.sql para reservar correlativos.')
      }
      throw new Error(`No se pudo reservar el correlativo: ${message}`)
    }

    const row = data as { folio?: unknown; next?: unknown } | null
    if (!row?.folio) throw new Error('Supabase no devolvió un correlativo válido.')
    return { folio: String(row.folio), next: Number(row.next) || next + 1 }
  } finally {
    if (timer) clearTimeout(timer)
  }
}
