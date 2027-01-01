import type { SupabaseClient } from '@supabase/supabase-js'
import { db, mergeDefaults } from './db'
import { createDefaultSettings } from './settings-defaults'
import type { Settings, SyncMeta } from './types'
import { clientFromSettings, ensureCloudShop } from './supabase'

type Row = Record<string, unknown> & { id: string; updatedAt: string; deleted?: boolean }

const ENTITIES: { entity: string; table: 'settings' | 'clients' | 'equipment' | 'orders' | 'products' | 'sales' | 'transactions' | 'cashSessions' | 'technicalReports' }[] = [
  { entity: 'settings', table: 'settings' },
  { entity: 'clients', table: 'clients' },
  { entity: 'equipment', table: 'equipment' },
  { entity: 'orders', table: 'orders' },
  { entity: 'products', table: 'products' },
  { entity: 'sales', table: 'sales' },
  { entity: 'transactions', table: 'transactions' },
  { entity: 'cashSessions', table: 'cashSessions' },
  { entity: 'technicalReports', table: 'technicalReports' },
]

export interface SyncResult {
  pushed: number
  pulled: number
  applied: number
  conflicts: number
  shopId: string
  at: string
}

let running: Promise<SyncResult> | null = null
let abortRequested = false

function sanitizeSettings(settings: Settings): Settings {
  const clone = JSON.parse(JSON.stringify(settings)) as Settings
  clone.integrations.supabase = {
    ...clone.integrations.supabase,
    url: '',
    anonKey: '',
    email: '',
    shopId: '',
    enabled: false,
    autoSync: false,
  }
  return clone
}

async function pushChanges(
  client: SupabaseClient,
  shopId: string,
  meta: SyncMeta | undefined,
): Promise<{ pushed: number; maxAt: string | null; settingsAt: string | null }> {
  let pushed = 0
  let maxAt: string | null = null
  let settingsAt: string | null = null
  const since = meta?.lastPushedAt ? Date.parse(meta.lastPushedAt) : null

  for (const { entity, table } of ENTITIES) {
    const rows = (await (db[table] as unknown as { toArray: () => Promise<Row[]> }).toArray()) as Row[]
    const dirty = rows.filter((row) => {
      if (!row?.updatedAt) return false
      // Settings se sube solo cuando hubo una edición local real. Así una
      // migración de defaults o un pull remoto no pisa el branding de otro PC.
      if (entity === 'settings') return Boolean(meta?.settingsDirty)
      const ts = Date.parse(row.updatedAt)
      if (!Number.isFinite(ts)) return false
      return since == null || ts > since
    })
    if (!dirty.length) continue

    const payload = dirty.map((row) => {
      const data = entity === 'settings' && row.id === 'app' ? sanitizeSettings(row as unknown as Settings) : row
      const at = row.updatedAt
      if (!maxAt || Date.parse(at) > Date.parse(maxAt)) maxAt = at
      if (entity === 'settings' && row.id === 'app') {
        if (!settingsAt || Date.parse(at) > Date.parse(settingsAt)) settingsAt = at
      }
      return {
        shop_id: shopId,
        entity,
        row_id: row.id,
        updated_at: at,
        deleted: Boolean(row.deleted),
        data,
      }
    })

    for (let i = 0; i < payload.length; i += 150) {
      const chunk = payload.slice(i, i + 150)
      const { error } = await client
        .from('sync_rows')
        .upsert(chunk, { onConflict: 'shop_id,entity,row_id' })
      if (error) throw new Error(`Error al subir ${entity}: ${error.message}`)
      pushed += chunk.length
    }
  }
  return { pushed, maxAt, settingsAt }
}

async function pullChanges(
  client: SupabaseClient,
  shopId: string,
  meta: SyncMeta | undefined,
  localSettings: Settings | undefined,
): Promise<{ applied: number; conflicts: number; maxAt: string | null }> {
  let cursor = meta?.lastPulledAt || null
  let applied = 0
  let conflicts = 0
  let maxAt: string | null = cursor
  let pages = 0

  while (pages < 8 && !abortRequested) {
    pages += 1
    let query = client
      .from('sync_rows')
      .select('entity,row_id,updated_at,deleted,data')
      .eq('shop_id', shopId)
      .order('updated_at', { ascending: true })
      .limit(400)
    if (cursor) query = query.gt('updated_at', cursor)

    const { data, error } = await query
    if (error) throw new Error(`Error al descargar cambios: ${error.message}`)
    const rows = (data || []) as {
      entity: string
      row_id: string
      updated_at: string
      deleted: boolean
      data: Row
    }[]
    if (!rows.length) break

    for (const remote of rows) {
      const target = ENTITIES.find((e) => e.entity === remote.entity)
      if (!target) continue
      const remoteDate = new Date(remote.updated_at)
      if (Number.isNaN(remoteDate.getTime())) continue
      const remoteIso = remoteDate.toISOString()
      const remoteTs = remoteDate.getTime()

      if (target.entity === 'settings' && remote.row_id !== 'app') continue

      const table = db[target.table] as unknown as {
        get: (id: string) => Promise<Row | undefined>
        put: (row: Row) => Promise<unknown>
      }
      const local = await table.get(remote.row_id)
      const localTs = local?.updatedAt ? Date.parse(local.updatedAt) : 0
      const isSettings = target.entity === 'settings'

      // Settings es un documento único de configuración. Si no hay una edición
      // local pendiente, la nube manda: así branding/tema/marcas se aplican
      // aunque el reloj o una migración local tengan un updatedAt más nuevo.
      if (!isSettings && local && localTs > remoteTs + 1) {
        conflicts += 1
        continue
      }

      let incoming: Row = {
        ...(remote.data as unknown as Row),
        id: remote.row_id,
        updatedAt: remoteIso,
        deleted: Boolean(remote.deleted || (remote.data as unknown as Row)?.deleted),
      }
      if (isSettings) {
        const localSupabase = localSettings?.integrations?.supabase
        const incomingSettings = mergeDefaults(
          incoming as unknown as Settings,
          createDefaultSettings(),
        ) as Settings
        incomingSettings.updatedAt = remoteIso
        incomingSettings.integrations = {
          ...incomingSettings.integrations,
          supabase: localSupabase || incomingSettings.integrations.supabase,
        }
        incoming = incomingSettings as unknown as Row
      }
      await table.put(incoming)
      applied += 1
    }

    const last = rows[rows.length - 1]?.updated_at
    if (last) cursor = last
    maxAt = last || maxAt
    if (rows.length < 400) break
  }

  // La configuración se consulta siempre, incluso si el cursor ya pasó su
  // timestamp. Esto recupera brandings que quedaron bloqueados por un LWW
  // viejo y evita esperar a que el otro equipo vuelva a guardar.
  const { data: settingsRows, error: settingsError } = await client
    .from('sync_rows')
    .select('entity,row_id,updated_at,deleted,data')
    .eq('shop_id', shopId)
    .eq('entity', 'settings')
    .eq('row_id', 'app')
    .limit(1)
  if (settingsError) throw new Error(`Error al descargar configuración: ${settingsError.message}`)

  const remoteSettings = settingsRows?.[0]
  if (remoteSettings && remoteSettings.data && typeof remoteSettings.data === 'object') {
    const remoteDate = new Date(remoteSettings.updated_at)
    if (!Number.isNaN(remoteDate.getTime())) {
      const remoteIso = remoteDate.toISOString()
      const local = await db.settings.get('app')
      if (!local || local.updatedAt !== remoteIso) {
        const localSupabase = localSettings?.integrations?.supabase
        const incomingSettings = mergeDefaults(
          remoteSettings.data as unknown as Settings,
          createDefaultSettings(),
        ) as Settings
        incomingSettings.id = 'app'
        incomingSettings.updatedAt = remoteIso
        incomingSettings.integrations = {
          ...incomingSettings.integrations,
          supabase: localSupabase || incomingSettings.integrations.supabase,
        }
        await db.settings.put(incomingSettings)
        applied += 1
      }
      if (Date.parse(remoteIso) > Date.parse(maxAt || '1970-01-01T00:00:00.000Z')) maxAt = remoteIso
    }
  }

  return { applied, conflicts, maxAt }
}

export async function runSync(settings: Settings): Promise<SyncResult> {
  if (running) return running
  running = (async () => {
    const cfg = settings.integrations.supabase
    if (!cfg.enabled) throw new Error('La sincronización está desactivada.')
    if (!navigator.onLine) throw new Error('Sin conexión a internet.')
    const client = clientFromSettings(settings)
    if (!client) throw new Error('Configura la URL y la anon key de Supabase.')

    const { data: sessionData } = await client.auth.getSession()
    if (!sessionData.session?.user) throw new Error('Inicia sesión con tu cuenta de sincronización.')

    const shopId = await ensureCloudShop(client, cfg.shopId, settings.business.name)
    if (shopId !== cfg.shopId) {
      await db.settings.put({
        ...settings,
        integrations: {
          ...settings.integrations,
          supabase: { ...settings.integrations.supabase, shopId },
        },
        updatedAt: new Date().toISOString(),
      })
    }

    const meta = await db.syncMeta.get('state')
    const fresh = await db.settings.get('app')

    // Subir primero evita que la descarga pise cambios locales recientes.
    const push = await pushChanges(client, shopId, meta)
    const pull = await pullChanges(client, shopId, meta, fresh)
    const currentSettings = await db.settings.get('app')
    const settingsStillDirty =
      Boolean(meta?.settingsDirty) &&
      Boolean(push.settingsAt) &&
      currentSettings?.updatedAt !== push.settingsAt

    // El cursor de subida solo debe avanzar con lo que realmente se subió.
    // Mezclarlo con pull.maxAt podía saltar cambios locales si otro equipo
    // tenía el reloj adelantado.
    const lastPushedAt = [meta?.lastPushedAt, push.maxAt]
      .filter(Boolean)
      .map((v) => new Date(v as string).toISOString())
      .sort()
      .pop() || null
    const now = new Date().toISOString()
    await db.syncMeta.put({
      id: 'state',
      lastPushedAt,
      lastPulledAt: pull.maxAt ? new Date(pull.maxAt).toISOString() : meta?.lastPulledAt || null,
      lastSyncAt: now,
      lastError: null,
      settingsDirty: settingsStillDirty,
    })

    return {
      pushed: push.pushed,
      pulled: pull.applied,
      applied: pull.applied,
      conflicts: pull.conflicts,
      shopId,
      at: now,
    }
  })()

  try {
    return await running
  } catch (error) {
    const message = error instanceof Error ? error.message : 'Error de sincronización'
    const meta = (await db.syncMeta.get('state')) || {
      id: 'state' as const,
      lastPulledAt: null,
      lastPushedAt: null,
      lastSyncAt: null,
      lastError: null,
    }
    await db.syncMeta.put({ ...meta, lastError: message })
    throw error
  } finally {
    running = null
  }
}

export function requestSyncAbort() {
  abortRequested = true
  setTimeout(() => {
    abortRequested = false
  }, 1000)
}

export async function resetSyncCursor(): Promise<void> {
  await db.syncMeta.put({
    id: 'state',
    lastPulledAt: null,
    lastPushedAt: null,
    lastSyncAt: null,
    lastError: null,
    settingsDirty: true,
  })
}
