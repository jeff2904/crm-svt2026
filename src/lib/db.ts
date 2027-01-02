import Dexie, { type Table } from 'dexie'
import type {
  AuthAccount,
  CashSession,
  Client,
  Equipment,
  Order,
  Product,
  Sale,
  Settings,
  SyncMeta,
  TechnicalReport,
  Transaction,
} from './types'
import { createDefaultSettings, SETTINGS_ID } from './settings-defaults'
import { nowIso, notifyDataChange, randomPublicCode } from './utils'

export { SETTINGS_ID }

export class SvtDatabase extends Dexie {
  settings!: Table<Settings, string>
  clients!: Table<Client, string>
  equipment!: Table<Equipment, string>
  orders!: Table<Order, string>
  products!: Table<Product, string>
  sales!: Table<Sale, string>
  transactions!: Table<Transaction, string>
  cashSessions!: Table<CashSession, string>
  technicalReports!: Table<TechnicalReport, string>
  syncMeta!: Table<SyncMeta, string>
  auth!: Table<AuthAccount, 'admin'>

  constructor() {
    super('servitec-rj')
    this.version(1).stores({
      settings: 'id',
      clients: 'id, docNumber, name, phone, updatedAt',
      equipment: 'id, code, clientId, serial, updatedAt',
      orders: 'id, folio, status, type, clientId, equipmentId, trackingToken, createdAt, updatedAt, closedAt',
      products: 'id, sku, name, category, updatedAt',
      sales: 'id, folio, date, createdAt, updatedAt',
      transactions: 'id, date, kind, category, method, orderId, saleId, createdAt, updatedAt',
      cashSessions: 'id, date, updatedAt',
      syncMeta: 'id',
    })
    this.version(2).stores({
      auth: 'id',
    })
    this.version(3).stores({
      technicalReports: 'id, orderId, reportYear, reportNumber, status, createdAt, updatedAt, deleted',
    })
  }
}

export const db = new SvtDatabase()

let bootstrapped: Promise<void> | null = null

export function ensureDatabase(): Promise<void> {
  if (!bootstrapped) {
    bootstrapped = (async () => {
      await db.open()
      const current = await db.settings.get(SETTINGS_ID)
      if (!current) {
        await db.settings.put(createDefaultSettings())
      } else {
        // Migración suave: completa claves nuevas sin pisar valores del usuario.
        const defaults = createDefaultSettings()
        let dirty = false
        const merged = mergeDefaults(current, defaults)
        const legacyTracking =
          'Hola {cliente}, recibimos tu {equipo} en {taller}. Tu folio es {folio}. Puedes seguir el estado de tu servicio aquí: {link}'
        if (merged.messages?.trackingTemplate === legacyTracking) {
          merged.messages.trackingTemplate = defaults.messages.trackingTemplate
          dirty = true
        }
        // Migración de las plantillas iniciales incompletas a los textos base completos.
        // Solo se ejecuta una vez por instalación y conserva las marcas personalizadas.
        if (current.reports && !(current.reports.version >= 4)) {
          merged.reports = {
            ...merged.reports,
            version: 4,
            reasons: defaults.reports.reasons.map((reason) => ({ ...reason })),
          }
          dirty = true
        }
        if (JSON.stringify(merged) !== JSON.stringify(current)) {
          dirty = true
        }
        if (dirty) {
          // Completar claves nuevas no debe simular una edición del usuario:
          // si se actualiza updatedAt aquí, ese navegador gana el LWW y pisa
          // cambios de branding hechos en otro equipo.
          await db.settings.put({ ...merged, updatedAt: current.updatedAt || nowIso() })
        }
      }
      const meta = await db.syncMeta.get('state')
      if (!meta) {
        await db.syncMeta.put({
          id: 'state',
          lastPulledAt: null,
          lastPushedAt: null,
          lastSyncAt: null,
          lastError: null,
        })
      }

      // Completar códigos públicos en órdenes anteriores al enlace corto.
      const orders = await db.orders.toArray()
      const usedCodes = new Set(orders.map((order) => order.publicCode).filter(Boolean))
      const missing = orders.filter((order) => !order.publicCode)
      if (missing.length) {
        for (const order of missing) {
          let code = randomPublicCode(8)
          while (usedCodes.has(code)) code = randomPublicCode(8)
          usedCodes.add(code)
          await db.orders.put({ ...order, publicCode: code, updatedAt: nowIso() })
        }
      }
    })()
  }
  return bootstrapped
}

/** Mezcla recursiva de defaults; los valores existentes siempre ganan. */
export function mergeDefaults<T>(current: T, defaults: T): T {
  if (Array.isArray(current) || Array.isArray(defaults)) return current
  if (typeof current !== 'object' || current === null) return current
  if (typeof defaults !== 'object' || defaults === null) return current
  const out: Record<string, unknown> = { ...(current as Record<string, unknown>) }
  for (const [key, defVal] of Object.entries(defaults as Record<string, unknown>)) {
    if (!(key in out)) {
      out[key] = defVal
    } else {
      out[key] = mergeDefaults(out[key], defVal)
    }
  }
  return out as T
}

export async function getSettings(): Promise<Settings> {
  await ensureDatabase()
  const s = await db.settings.get(SETTINGS_ID)
  if (s) return s
  const fresh = createDefaultSettings()
  await db.settings.put(fresh)
  return fresh
}

export async function patchSettings(mutator: (draft: Settings) => void): Promise<Settings> {
  const result = await db.transaction('rw', [db.settings, db.syncMeta], async () => {
    const current = (await db.settings.get(SETTINGS_ID)) ?? createDefaultSettings()
    const draft = JSON.parse(JSON.stringify(current)) as Settings
    mutator(draft)
    draft.id = SETTINGS_ID
    draft.updatedAt = nowIso()
    await db.settings.put(draft)
    const meta = (await db.syncMeta.get('state')) ?? {
      id: 'state' as const,
      lastPulledAt: null,
      lastPushedAt: null,
      lastSyncAt: null,
      lastError: null,
    }
    await db.syncMeta.put({ ...meta, settingsDirty: true })
    return draft
  })
  notifyDataChange()
  return result
}

export type CounterKind = keyof Settings['counters']

export function formatFolio(
  kind: CounterKind,
  counter: { prefix: string; year: number; next: number; padding: number },
): string {
  const prefix = (counter.prefix || kind).trim().toUpperCase()
  const pad = Math.max(1, Math.min(8, Number(counter.padding) || 4))
  return `${prefix}-${counter.year}-${String(Math.max(1, counter.next)).padStart(pad, '0')}`
}

/** Vista previa del siguiente folio, sin consumirlo. */
export function peekFolio(settings: Settings, kind: CounterKind): string {
  const counter = { ...settings.counters[kind] }
  const currentYear = new Date().getFullYear()
  if (counter.year < currentYear) {
    counter.year = currentYear
    counter.next = 1
  }
  return formatFolio(kind, counter)
}

/** Consume el correlativo de forma atómica y devuelve el folio generado. */
export async function nextFolio(kind: CounterKind): Promise<string> {
  return db.transaction('rw', db.settings, async () => {
    const current = (await db.settings.get(SETTINGS_ID)) ?? createDefaultSettings()
    const counter = { ...current.counters[kind] }
    const currentYear = new Date().getFullYear()
    if (counter.year < currentYear) {
      counter.year = currentYear
      counter.next = 1
    }
    const folio = formatFolio(kind, counter)
    counter.next = Math.max(1, counter.next) + 1
    await db.settings.put({
      ...current,
      counters: { ...current.counters, [kind]: counter },
      updatedAt: nowIso(),
    })
    return folio
  })
}

export async function softDelete(table: 'clients' | 'equipment' | 'orders' | 'products' | 'sales' | 'transactions', id: string) {
  const t = db[table] as Table<{ id: string; updatedAt: string; deleted?: boolean }, string>
  const row = await t.get(id)
  if (!row) return
  await t.put({ ...row, deleted: true, updatedAt: nowIso() })
  notifyDataChange()
}

export async function resetLocalData(): Promise<void> {
  await db.transaction(
    'rw',
    [db.settings, db.clients, db.equipment, db.orders, db.products, db.sales, db.transactions, db.cashSessions, db.technicalReports, db.syncMeta],
    async () => {
      await Promise.all([
        db.settings.clear(),
        db.clients.clear(),
        db.equipment.clear(),
        db.orders.clear(),
        db.products.clear(),
        db.sales.clear(),
        db.transactions.clear(),
        db.cashSessions.clear(),
        db.technicalReports.clear(),
        db.syncMeta.clear(),
      ])
      await db.settings.put(createDefaultSettings())
      await db.syncMeta.put({
        id: 'state',
        lastPulledAt: null,
        lastPushedAt: null,
        lastSyncAt: null,
        lastError: null,
      })
    },
  )
}

export function activeRows<T extends { deleted?: boolean }>(rows: T[]): T[] {
  return rows.filter((r) => !r.deleted)
}
