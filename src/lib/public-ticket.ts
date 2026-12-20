import type { Order, Settings } from './types'
import { createDefaultSettings } from './settings-defaults'

export type PublicTicketOutcome = 'vigente' | 'entregado' | 'cancelado' | 'abandonado'

interface PublicTicketSettings {
  business?: Partial<Settings['business']>
  branding?: Partial<Settings['branding']>
  documents?: Partial<Settings['documents']>
  operation?: { abandonmentDays?: number }
  integrations?: { shortLinkBase?: string }
}

export interface PublicTicketResponse {
  expired: boolean
  outcome: PublicTicketOutcome
  expiresAt?: string
  ticket?: Record<string, unknown>
  abandonment?: Record<string, unknown>
  settings?: PublicTicketSettings
}

const endpoint = (query: string) => {
  const origin = typeof window !== 'undefined' ? window.location.origin : ''
  return `${origin}/.netlify/functions/ticket?${query}`
}

export async function fetchPublicTicket(code: string): Promise<PublicTicketResponse | null> {
  const response = await fetch(endpoint(`code=${encodeURIComponent(code)}`), {
    headers: { accept: 'application/json' },
    cache: 'no-store',
  })
  if (response.status === 404) return null
  if (!response.ok) throw new Error('No se pudo consultar el ticket.')
  return (await response.json()) as PublicTicketResponse
}

export async function verifyPublicTicket(code: string, document: string): Promise<boolean> {
  const response = await fetch(
    endpoint(`code=${encodeURIComponent(code)}&verify=1&doc=${encodeURIComponent(document)}`),
    { headers: { accept: 'application/json' }, cache: 'no-store' },
  )
  if (!response.ok) throw new Error('No se pudo validar el documento.')
  const body = (await response.json()) as { ok?: boolean }
  return Boolean(body?.ok)
}

export function publicTicketOrder(payload: Record<string, unknown>): Order {
  const row = payload as Record<string, any>
  const photoCount = Number(row.photoCount) || 0
  const defaults = createDefaultSettings()
  return {
    id: '',
    folio: String(row.folio || ''),
    type: row.type === 'EG' ? 'EG' : 'FG',
    status: row.status || 'recibido',
    trackingToken: String(row.trackingToken || ''),
    publicCode: row.publicCode ? String(row.publicCode) : undefined,
    clientId: '',
    client: row.client || {
      name: '',
      docType: 'DNI',
      docNumber: '',
      phone: '',
      address: '',
      city: '',
    },
    equipmentId: '',
    equipmentCode: String(row.equipmentCode || ''),
    equipment: row.equipment || { type: '', brand: '', model: '', serial: '' },
    reentry: Boolean(row.reentry),
    issue: String(row.issue || ''),
    accessories: Array.isArray(row.accessories) ? row.accessories : [],
    observations: String(row.observations || ''),
    checklist: row.checklist || {},
    photos: Array.from({ length: photoCount }, () => ''),
    warrantyInfo: row.warrantyInfo || null,
    diagnosis: row.diagnosis || {
      fee: 0,
      chargedAtIntake: false,
      paidAtIntake: 0,
      paymentMethod: 'efectivo',
      decision: 'pending',
      notes: '',
    },
    quote: row.quote || { items: [], labor: 0, discount: 0, agreedTotal: 0 },
    payments: [],
    liquidation: null,
    statusHistory: [],
    clientSignatureUrl: row.clientSignatureUrl ? String(row.clientSignatureUrl) : null,
    clientSignedAt: row.clientSignedAt ? String(row.clientSignedAt) : undefined,
    acceptedTerms: Boolean(row.acceptedTerms),
    ticketEnabled: true,
    ticketExpiresAt: row.ticketExpiresAt ? String(row.ticketExpiresAt) : undefined,
    ticketTermsSnapshot: row.ticketTermsSnapshot ? String(row.ticketTermsSnapshot) : undefined,
    ticketAbandonmentNoteSnapshot: row.ticketAbandonmentNoteSnapshot
      ? String(row.ticketAbandonmentNoteSnapshot)
      : undefined,
    notes: '',
    createdAt: String(row.createdAt || ''),
    updatedAt: String(row.updatedAt || row.createdAt || defaults.createdAt),
  }
}

export function publicTicketSettings(payload: PublicTicketSettings | undefined): Settings {
  const defaults = createDefaultSettings()
  const incoming = payload || {}
  return {
    ...defaults,
    business: { ...defaults.business, ...(incoming.business || {}) },
    branding: { ...defaults.branding, ...(incoming.branding || {}) },
    documents: { ...defaults.documents, ...(incoming.documents || {}) },
    operation: {
      ...defaults.operation,
      abandonmentDays: incoming.operation?.abandonmentDays || defaults.operation.abandonmentDays,
    },
    integrations: {
      ...defaults.integrations,
      shortLinkBase: incoming.integrations?.shortLinkBase ?? defaults.integrations.shortLinkBase,
    },
  }
}
