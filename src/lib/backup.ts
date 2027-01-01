import { db, resetLocalData } from './db'
import { createDefaultSettings, SETTINGS_ID } from './settings-defaults'
import type { BackupFile, Settings } from './types'
import { mergeDefaults } from './db'
import { nowIso } from './utils'

export const BACKUP_VERSION = 1

export async function buildBackup(): Promise<BackupFile> {
  const [settings, clients, equipment, orders, products, sales, transactions, cashSessions, technicalReports] = await Promise.all([
    db.settings.get(SETTINGS_ID),
    db.clients.toArray(),
    db.equipment.toArray(),
    db.orders.toArray(),
    db.products.toArray(),
    db.sales.toArray(),
    db.transactions.toArray(),
    db.cashSessions.toArray(),
    db.technicalReports.toArray(),
  ])
  return {
    app: 'servitec-rj',
    version: BACKUP_VERSION,
    exportedAt: nowIso(),
    settings: settings ?? createDefaultSettings(),
    clients,
    equipment,
    orders,
    products,
    sales,
    transactions,
    cashSessions,
    technicalReports,
  }
}

export function validateBackup(raw: unknown): BackupFile {
  if (!raw || typeof raw !== 'object') throw new Error('El archivo no contiene un respaldo válido.')
  const data = raw as Partial<BackupFile>
  if (data.app !== 'servitec-rj') throw new Error('Este archivo no pertenece a SERVITEC R&J.')
  if (!data.settings || typeof data.settings !== 'object') throw new Error('Falta la configuración del taller.')
  const arrays: (keyof BackupFile)[] = ['clients', 'equipment', 'orders', 'products', 'sales', 'transactions', 'cashSessions', 'technicalReports']
  for (const key of arrays) {
    if (data[key] != null && !Array.isArray(data[key])) throw new Error(`La sección ${key} del respaldo es inválida.`)
  }
  return {
    app: 'servitec-rj',
    version: Number(data.version) || BACKUP_VERSION,
    exportedAt: data.exportedAt || nowIso(),
    settings: mergeDefaults(data.settings as Settings, createDefaultSettings()),
    clients: data.clients || [],
    equipment: data.equipment || [],
    orders: data.orders || [],
    products: data.products || [],
    sales: data.sales || [],
    transactions: data.transactions || [],
    cashSessions: data.cashSessions || [],
    technicalReports: data.technicalReports || [],
  }
}

export async function restoreBackup(data: BackupFile): Promise<void> {
  const backup = validateBackup(data)
  await db.transaction(
    'rw',
    [db.settings, db.clients, db.equipment, db.orders, db.products, db.sales, db.transactions, db.cashSessions, db.technicalReports, db.syncMeta],
    async () => {
      await Promise.all([
        db.clients.clear(),
        db.equipment.clear(),
        db.orders.clear(),
        db.products.clear(),
        db.sales.clear(),
        db.transactions.clear(),
        db.cashSessions.clear(),
        db.technicalReports.clear(),
      ])
      await db.settings.put({ ...backup.settings, id: SETTINGS_ID, updatedAt: nowIso() })
      if (backup.clients.length) await db.clients.bulkPut(backup.clients)
      if (backup.equipment.length) await db.equipment.bulkPut(backup.equipment)
      if (backup.orders.length) await db.orders.bulkPut(backup.orders)
      if (backup.products.length) await db.products.bulkPut(backup.products)
      if (backup.sales.length) await db.sales.bulkPut(backup.sales)
      if (backup.transactions.length) await db.transactions.bulkPut(backup.transactions)
      if (backup.cashSessions.length) await db.cashSessions.bulkPut(backup.cashSessions)
      if (backup.technicalReports?.length) await db.technicalReports.bulkPut(backup.technicalReports)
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

export async function clearAllData(): Promise<void> {
  await resetLocalData()
}
