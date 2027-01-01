import type { Settings } from './types'
import type { CounterKind } from './db'
import { getSupabaseClient } from './supabase'

export interface FolioClaim {
  folio: string
  next: number
}

/**
 * Reserva un correlativo en Supabase. Evita que dos navegadores usen el mismo
 * número. Si no hay nube configurada, el dispositivo está offline o la función
 * `claim_folio` todavía no está instalada, devuelve null y la app usa el
 * contador local para no bloquear la recepción. El llamador puede avisar.
 */
export async function claimCloudFolio(settings: Settings, kind: CounterKind, timeoutMs = 8_000): Promise<FolioClaim | null> {
  const cfg = settings.integrations.supabase
  if (!cfg.enabled || !cfg.url.trim() || !cfg.anonKey.trim() || !cfg.shopId) return null
  if (typeof navigator !== 'undefined' && !navigator.onLine) return null

  const client = getSupabaseClient(cfg.url, cfg.anonKey)
  if (!client) return null

  try {
    const { data: sessionData } = await client.auth.getSession()
    if (!sessionData.session) {
      console.warn('[folio] Sin sesión de Supabase; se usa el correlativo local.')
      return null
    }

    const counter = settings.counters[kind]
    const currentYear = new Date().getFullYear()
    const next = counter.year < currentYear ? 1 : Math.max(1, counter.next || 1)
    let timer: ReturnType<typeof setTimeout> | null = null
    const timeout = new Promise<never>((_, reject) => {
      timer = setTimeout(() => reject(new Error('La nube tardó demasiado en reservar el correlativo.')), Math.max(500, timeoutMs))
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
        console.warn('[folio] No se pudo reservar en Supabase:', error.message)
        return null
      }

      const row = data as { folio?: unknown; next?: unknown } | null
      if (!row?.folio) {
        console.warn('[folio] Supabase no devolvió un correlativo válido.')
        return null
      }
      return { folio: String(row.folio), next: Number(row.next) || next + 1 }
    } finally {
      if (timer) clearTimeout(timer)
    }
  } catch (error) {
    console.warn('[folio] Error reservando correlativo; se usa el local:', error)
    return null
  }
}
