import type { Settings } from './types'
import { decodeCloudCredentials, encodeCloudCredentials, appBaseUrl } from './links'

/**
 * Configuración fija del taller para este despliegue.
 *
 * En una instalación de un solo taller conviene declarar estas variables en
 * Netlify/Vercel (o en `.env.local` para desarrollo) para que un dispositivo
 * nuevo pueda mostrar el inicio de sesión sin pedir primero la URL de Supabase.
 */
export interface CloudConfig {
  url: string
  anonKey: string
  email?: string
  shopId?: string
}

function cleanUrl(value: string | undefined): string {
  return (value || '').trim().replace(/\/+$/, '')
}

export function fixedCloudConfig(): CloudConfig | null {
  const url = cleanUrl(import.meta.env.VITE_SUPABASE_URL as string | undefined)
  const anonKey = ((import.meta.env.VITE_SUPABASE_ANON_KEY as string | undefined) || '').trim()
  if (!url || !anonKey) return null
  return {
    url,
    anonKey,
    shopId: ((import.meta.env.VITE_SUPABASE_SHOP_ID as string | undefined) || '').trim() || undefined,
  }
}

export function cloudConfigFromSettings(settings: Settings): CloudConfig | null {
  const cfg = settings.integrations.supabase
  const url = cleanUrl(cfg.url)
  const anonKey = cfg.anonKey.trim()
  if (!url || !anonKey) return null
  return {
    url,
    anonKey,
    email: cfg.email?.trim() || undefined,
    shopId: cfg.shopId?.trim() || undefined,
  }
}

export function resolveCloudConfig(settings?: Settings | null): CloudConfig | null {
  return fixedCloudConfig() || (settings ? cloudConfigFromSettings(settings) : null)
}

export function configFromPairingLink(value: string | null | undefined): CloudConfig | null {
  const credentials = decodeCloudCredentials(value)
  if (!credentials) return null
  return {
    url: cleanUrl(credentials.u),
    anonKey: credentials.k,
  }
}

export function encodePairingCloud(config: CloudConfig): string {
  return encodeCloudCredentials(config.url, config.anonKey)
}

export function buildPairingLink(token: string, config: CloudConfig): string {
  const base = appBaseUrl()
  const query = new URLSearchParams({ pair: token })
  query.set('sb', encodePairingCloud(config))
  if (config.shopId) query.set('shop', config.shopId)
  return `${base}#/acceso?${query.toString()}`
}

/** Acepta tanto una URL completa del enlace de vinculación como un token pegado. */
export function parsePairingPayload(raw: string): {
  token: string
  config: CloudConfig | null
  shopId: string | null
} {
  const value = raw.trim()
  let token = value
  let config: CloudConfig | null = null
  let shopId: string | null = null
  try {
    const url = new URL(value)
    const query = new URLSearchParams(url.hash.includes('?') ? url.hash.slice(url.hash.indexOf('?') + 1) : url.search)
    token = query.get('pair') || query.get('token') || value
    config = configFromPairingLink(query.get('sb'))
    shopId = query.get('shop') || null
  } catch {
    // Es un token pegado manualmente.
  }
  if (token.includes('#')) token = token.split('#').pop() || token
  return { token: token.trim(), config, shopId }
}
