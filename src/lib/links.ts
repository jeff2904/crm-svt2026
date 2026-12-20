import type { Order, Settings } from './types'
import { formatDate, onlyDigits } from './utils'
import { SERVICE_META } from './constants'

export function appBaseUrl(): string {
  if (typeof window === 'undefined') return ''
  // Si la PWA quedó abierta bajo /s/CODIGO, la base debe seguir siendo la raíz.
  const pathname = window.location.pathname.replace(/\/(?:s|t)\/[^/]+\/?$/, '/')
  return `${window.location.origin}${pathname}`.replace(/index\.html$/, '')
}

let linkSettings: Settings | null = null

/** La configura el SettingsProvider para que los enlaces/QR incluyan la nube si está activa. */
export function setLinkSettings(settings: Settings | null): void {
  linkSettings = settings
}

function base64UrlEncode(value: string): string {
  const bytes = new TextEncoder().encode(value)
  let binary = ''
  for (const byte of bytes) binary += String.fromCharCode(byte)
  return btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '')
}

function base64UrlDecode(value: string): string {
  const padded = value.replace(/-/g, '+').replace(/_/g, '/').padEnd(Math.ceil(value.length / 4) * 4, '=')
  const binary = atob(padded)
  const bytes = Uint8Array.from(binary, (char) => char.charCodeAt(0))
  return new TextDecoder().decode(bytes)
}

export interface TrackingCloudCredentials {
  u: string
  k: string
}

export function encodeCloudCredentials(url: string, key: string): string {
  return base64UrlEncode(JSON.stringify({ u: url, k: key } satisfies TrackingCloudCredentials))
}

export function decodeCloudCredentials(value: string | null | undefined): TrackingCloudCredentials | null {
  if (!value) return null
  try {
    const parsed = JSON.parse(base64UrlDecode(value)) as TrackingCloudCredentials
    if (!parsed?.u || !parsed?.k) return null
    return parsed
  } catch {
    return null
  }
}

export function trackingUrl(token: string): string {
  let url = `${appBaseUrl()}#/s/${encodeURIComponent(token)}`
  const supabase = linkSettings?.integrations.supabase
  if (supabase?.enabled && supabase.url.trim() && supabase.anonKey.trim()) {
    url += `?sb=${encodeCloudCredentials(supabase.url, supabase.anonKey)}`
  }
  return url
}

/** Enlace público corto cuando el taller configuró una base y la orden tiene código. */
export function trackingUrlForOrder(order: Pick<Order, 'trackingToken' | 'publicCode'>): string {
  const base = linkSettings?.integrations.shortLinkBase?.trim().replace(/\/+$/, '')
  if (base && order.publicCode) return `${base}/s/${encodeURIComponent(order.publicCode)}`
  return trackingUrl(order.trackingToken)
}

export function ticketUrlForOrder(order: Order): string | null {
  if (!order.ticketEnabled || !order.publicCode) return null
  const base = linkSettings?.integrations.shortLinkBase?.trim().replace(/\/+$/, '')
  if (base) return `${base}/t/${encodeURIComponent(order.publicCode)}`
  return `${appBaseUrl()}#/t/${encodeURIComponent(order.publicCode)}`
}

export function equipmentUrl(code: string): string {
  return `${appBaseUrl()}#/e/${encodeURIComponent(code)}`
}

export function whatsappNumber(phone: string, country = '51'): string {
  const digits = onlyDigits(phone)
  if (!digits) return ''
  const cc = onlyDigits(country) || '51'
  if (digits.startsWith(cc) && digits.length > 9) return digits
  return `${cc}${digits}`
}

export function whatsappLink(phone: string, text: string, country = '51'): string {
  const target = whatsappNumber(phone, country)
  const query = `text=${encodeURIComponent(text)}`
  return target ? `https://wa.me/${target}?${query}` : `https://wa.me/?${query}`
}

export function openWhatsApp(phone: string, text: string, country = '51'): void {
  window.open(whatsappLink(phone, text, country), '_blank', 'noopener,noreferrer')
}

export function equipmentLabel(order: Pick<Order, 'equipment'>): string {
  const parts = [order.equipment.type, order.equipment.brand, order.equipment.model].filter(Boolean)
  return parts.join(' ') || 'equipo'
}

export interface MessageVars {
  cliente: string
  equipo: string
  folio: string
  taller: string
  link: string
  horario: string
  telefono: string
  garantia: string
  estado: string
}

export function fillTemplate(template: string, vars: Partial<MessageVars>): string {
  return template.replace(/\{(\w+)\}/g, (match, key: string) => {
    const value = vars[key as keyof MessageVars]
    return value != null && value !== '' ? value : match
  })
}

export function orderMessageVars(order: Order, settings: Settings): MessageVars {
  return {
    cliente: order.client.name?.split(' ')[0] || 'cliente',
    equipo: equipmentLabel(order),
    folio: order.folio,
    taller: settings.business.name,
    link: trackingUrlForOrder(order),
    horario: settings.business.schedule,
    telefono: settings.business.phone,
    garantia: order.warrantyUntil ? formatDate(order.warrantyUntil) : '—',
    estado: SERVICE_META[order.type].fullLabel,
  }
}

export function trackingMessage(order: Order, settings: Settings): string {
  return fillTemplate(settings.messages.trackingTemplate, orderMessageVars(order, settings))
}

/** Mensaje de recepción: incluye el ticket solo en este momento. */
export function receptionMessage(order: Order, settings: Settings): string {
  const base = trackingMessage(order, settings)
  const ticket = ticketUrlForOrder(order)
  return ticket ? `${base}\nTicket de recepción: ${ticket}` : base
}

export function readyMessage(order: Order, settings: Settings): string {
  return fillTemplate(settings.messages.readyTemplate, orderMessageVars(order, settings))
}

export function deliveryMessage(order: Order, settings: Settings): string {
  return fillTemplate(settings.messages.deliveryTemplate, orderMessageVars(order, settings))
}
