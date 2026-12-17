import { createClient, type SupabaseClient } from '@supabase/supabase-js'
import type { Settings, TrackedOrder } from './types'

let cached: { key: string; client: SupabaseClient } | null = null

export function getSupabaseClient(url: string, anonKey: string): SupabaseClient | null {
  const cleanUrl = (url || '').trim().replace(/\/$/, '')
  const cleanKey = (anonKey || '').trim()
  if (!cleanUrl || !cleanKey) return null
  const key = `${cleanUrl}|${cleanKey}`
  if (cached?.key === key) return cached.client
  const client = createClient(cleanUrl, cleanKey, {
    auth: {
      persistSession: true,
      autoRefreshToken: true,
      detectSessionInUrl: false,
      storageKey: 'svt.supabase.auth',
    },
  })
  cached = { key, client }
  return client
}

export function clientFromSettings(settings: Settings): SupabaseClient | null {
  return getSupabaseClient(settings.integrations.supabase.url, settings.integrations.supabase.anonKey)
}

export function translateAuthError(message: string): string {
  const m = message.toLowerCase()
  if (m.includes('invalid login credentials')) return 'Correo o contraseña incorrectos.'
  if (m.includes('email not confirmed')) return 'Debes confirmar tu correo antes de ingresar (revisa tu bandeja).'
  if (m.includes('user already registered')) return 'Ese correo ya tiene una cuenta. Inicia sesión.'
  if (m.includes('password should be at least')) return 'La contraseña es demasiado corta (mínimo 6 caracteres).'
  if (m.includes('rate limit')) return 'Demasiados intentos. Espera unos minutos.'
  if (m.includes('fetch')) return 'No se pudo conectar con Supabase. Revisa la URL y tu conexión.'
  return message
}

export async function signIn(url: string, anonKey: string, email: string, password: string) {
  const client = getSupabaseClient(url, anonKey)
  if (!client) throw new Error('Configura la URL y la anon key de Supabase.')
  const { data, error } = await client.auth.signInWithPassword({ email: email.trim(), password })
  if (error) throw new Error(translateAuthError(error.message))
  return data
}

export async function signUp(url: string, anonKey: string, email: string, password: string) {
  const client = getSupabaseClient(url, anonKey)
  if (!client) throw new Error('Configura la URL y la anon key de Supabase.')
  const { data, error } = await client.auth.signUp({ email: email.trim(), password })
  if (error) throw new Error(translateAuthError(error.message))
  return data
}

export async function signOut(url: string, anonKey: string) {
  const client = getSupabaseClient(url, anonKey)
  if (!client) return
  await client.auth.signOut()
}

export async function getSessionUser(url: string, anonKey: string) {
  const client = getSupabaseClient(url, anonKey)
  if (!client) return null
  const { data } = await client.auth.getSession()
  return data.session?.user ?? null
}

export async function ensureCloudShop(
  client: SupabaseClient,
  shopId: string,
  businessName: string,
): Promise<string> {
  const { data, error } = await client.rpc('get_or_create_shop', {
    p_shop_id: shopId || null,
    p_name: businessName || 'Mi taller',
  })
  if (error) throw new Error(translateAuthError(error.message))
  if (!data) throw new Error('No se pudo crear o recuperar el taller en la nube.')
  return String(data)
}

export async function fetchCloudTracking(settings: Settings, token: string): Promise<TrackedOrder | null> {
  const client = clientFromSettings(settings)
  if (!client) return null
  return fetchPublicTrackingWithClient(client, token, settings.business.name, settings.business.phone)
}

export async function fetchPublicTracking(
  url: string,
  key: string,
  token: string,
  fallbackName = 'Taller de servicio técnico',
  fallbackPhone = '',
): Promise<TrackedOrder | null> {
  const client = getSupabaseClient(url, key)
  if (!client) return null
  return fetchPublicTrackingWithClient(client, token, fallbackName, fallbackPhone)
}

function normalizeTracked(row: Record<string, unknown>, fallbackName: string, fallbackPhone: string): TrackedOrder {
  return {
    folio: String(row.folio || ''),
    type: (row.type as TrackedOrder['type']) || 'FG',
    status: (row.status as TrackedOrder['status']) || 'recibido',
    equipment: String(row.equipment || 'Equipo'),
    receivedAt: String(row.receivedAt || ''),
    updatedAt: String(row.updatedAt || ''),
    businessName: String(row.businessName || fallbackName),
    businessPhone: String(row.businessPhone || fallbackPhone),
    businessSchedule: row.businessSchedule == null ? undefined : String(row.businessSchedule),
    estimated: row.estimated == null ? null : Number(row.estimated),
    deliveredAt: row.deliveredAt ? String(row.deliveredAt) : null,
    statusHistory: Array.isArray(row.statusHistory)
      ? (row.statusHistory as { status?: unknown; at?: unknown }[])
          .filter((event) => event?.status && event?.at)
          .map((event) => ({
            status: event.status as TrackedOrder['status'],
            at: String(event.at),
          }))
      : undefined,
  }
}

async function fetchPublicTrackingWithClient(
  client: SupabaseClient,
  token: string,
  fallbackName: string,
  fallbackPhone: string,
): Promise<TrackedOrder | null> {
  const { data, error } = await client.rpc('public_track', { p_token: token })
  if (error) throw new Error(error.message)
  if (!data) return null
  return normalizeTracked(data as Record<string, unknown>, fallbackName, fallbackPhone)
}

/** Consulta el seguimiento corto usando la Netlify Function, sin credenciales en la URL. */
export async function fetchShortTracking(
  code: string,
  fallbackName = 'Taller de servicio técnico',
  fallbackPhone = '',
): Promise<TrackedOrder | null> {
  const origin = typeof window !== 'undefined' ? window.location.origin : ''
  const response = await fetch(
    `${origin}/.netlify/functions/track?code=${encodeURIComponent(code)}&format=json`,
    { headers: { accept: 'application/json' }, cache: 'no-store' },
  )
  if (response.status === 404) return null
  if (!response.ok) {
    let message = `No se pudo consultar el seguimiento (${response.status}).`
    try {
      const body = (await response.json()) as { error?: string }
      if (body?.error) message = body.error
    } catch {
      /* respuesta no JSON */
    }
    throw new Error(message)
  }
  const data = (await response.json()) as Record<string, unknown> | null
  if (!data) return null
  return normalizeTracked(data, fallbackName, fallbackPhone)
}
