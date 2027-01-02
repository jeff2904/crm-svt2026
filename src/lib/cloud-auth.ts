import type { SupabaseClient, User } from '@supabase/supabase-js'
import type { AccessRole, Settings } from './types'
import type { CloudConfig } from './cloud-config'
import { db, ensureDatabase } from './db'
import { getSupabaseClient, signIn as cloudSignIn, translateAuthError } from './supabase'
import { runSync } from './sync'

export interface CloudMembership {
  shopId: string
  role: AccessRole
}

export interface CloudIdentity {
  userId: string
  email: string
  name: string
  role: AccessRole
  shopId: string
}

interface CloudMembershipRow {
  shop_id: string
  role: string
}

export interface CreatedPairing {
  token: string
  expiresAt: string
  shopId: string
}

export interface CloudDevice {
  id: string
  name: string
  role: string
  createdAt: string
  lastSeenAt: string | null
  revokedAt: string | null
}

export function normalizeCloudRole(role: string | null | undefined): AccessRole {
  return role === 'owner' || role === 'admin' ? 'admin' : 'technician'
}

function userName(user: User, fallback?: string): string {
  const metadata = user.user_metadata as Record<string, unknown> | undefined
  const candidate =
    (typeof metadata?.full_name === 'string' && metadata.full_name) ||
    (typeof metadata?.name === 'string' && metadata.name) ||
    (user.email ? user.email.split('@')[0] : '') ||
    fallback ||
    'Usuario del taller'
  return candidate.trim()
}

function cleanMessage(error: unknown, fallback: string): string {
  if (error instanceof Error) return translateAuthError(error.message)
  if (typeof error === 'object' && error && 'message' in error) {
    return translateAuthError(String((error as { message: unknown }).message))
  }
  return fallback
}

async function findMembership(
  client: SupabaseClient,
  preferredShopId?: string,
): Promise<CloudMembership | null> {
  let query = client.auth.getSession()
  const { data: sessionData, error: sessionError } = await query
  if (sessionError) throw new Error(cleanMessage(sessionError, 'No se pudo leer la sesión de la nube.'))
  if (!sessionData.session?.user) return null

  let rowsQuery = client.from('shop_members').select('shop_id,role,created_at')
  if (preferredShopId) rowsQuery = rowsQuery.eq('shop_id', preferredShopId)
  const { data, error } = await rowsQuery.order('created_at', { ascending: true }).limit(10)
  if (error) throw new Error(cleanMessage(error, 'No se pudo consultar la membresía del taller.'))
  const rows = (data || []) as unknown as CloudMembershipRow[]
  if (!rows.length) return null
  const row = rows.find((item) => item.shop_id === preferredShopId) || rows[0]
  return { shopId: row.shop_id, role: normalizeCloudRole(row.role) }
}

async function configureCloudSettings(
  config: CloudConfig,
  shopId: string,
  email: string | undefined,
): Promise<Settings> {
  await ensureDatabase()
  const current = await db.settings.get('app')
  if (!current) throw new Error('No se encontró la configuración local del taller.')
  const now = new Date().toISOString()
  const configured: Settings = {
    ...current,
    integrations: {
      ...current.integrations,
      supabase: {
        ...current.integrations.supabase,
        url: config.url,
        anonKey: config.anonKey,
        shopId,
        email: email || current.integrations.supabase.email || '',
        enabled: true,
        autoSync: true,
      },
    },
    updatedAt: now,
  }
  await db.transaction('rw', [db.settings, db.syncMeta], async () => {
    await db.settings.put(configured)
    const meta = (await db.syncMeta.get('state')) ?? {
      id: 'state' as const,
      lastPulledAt: null,
      lastPushedAt: null,
      lastSyncAt: null,
      lastError: null,
    }
    await db.syncMeta.put({
      ...meta,
      lastPulledAt: null,
      lastPushedAt: null,
      lastSyncAt: null,
      lastError: null,
      settingsDirty: false,
    })
  })
  await runSync(configured)
  return (await db.settings.get('app')) || configured
}

async function prepareIdentity(
  client: SupabaseClient,
  config: CloudConfig,
  user: User,
  membership: CloudMembership,
): Promise<CloudIdentity> {
  await configureCloudSettings(config, membership.shopId, user.email || '')
  return {
    userId: user.id,
    email: user.email || '',
    name: userName(user),
    role: membership.role,
    shopId: membership.shopId,
  }
}

/** Inicia sesión con la cuenta del taller y prepara la base local del dispositivo. */
export async function signInCloudIdentity(
  config: CloudConfig,
  email: string,
  password: string,
): Promise<CloudIdentity> {
  const client = getSupabaseClient(config.url, config.anonKey)
  if (!client) throw new Error('La configuración de la nube no es válida.')
  try {
    await cloudSignIn(config.url, config.anonKey, email, password)
    const { data, error } = await client.auth.getUser()
    if (error || !data.user) throw new Error(cleanMessage(error, 'No se pudo validar la cuenta en la nube.'))
    const membership = await findMembership(client, config.shopId)
    if (!membership) {
      throw new Error('Esta cuenta no está vinculada a un taller. Pide al administrador una invitación o abre la aplicación desde un dispositivo ya autorizado.')
    }
    return await prepareIdentity(client, config, data.user, membership)
  } catch (error) {
    throw new Error(cleanMessage(error, 'No se pudo iniciar sesión en la nube.'))
  }
}

/** Canjea una invitación QR usando una sesión técnica anónima del dispositivo. */
export async function pairCloudIdentity(
  config: CloudConfig,
  token: string,
  preferredShopId?: string | null,
): Promise<CloudIdentity> {
  const client = getSupabaseClient(config.url, config.anonKey)
  if (!client) throw new Error('La configuración de la nube no es válida.')
  try {
    const { error: anonError } = await client.auth.signInAnonymously()
    if (anonError) throw new Error(cleanMessage(anonError, 'No se pudo preparar este dispositivo.'))
    const { data, error } = await client.rpc('redeem_device_pairing', { p_token: token.trim() })
    if (error) throw new Error(cleanMessage(error, 'El QR no es válido o ya venció.'))
    const redeemed = (Array.isArray(data) ? data[0] : data) as
      | { shop_id?: string; role?: string; name?: string }
      | null
    if (!redeemed?.shop_id) throw new Error('El QR no devolvió un taller válido.')
    const membership = await findMembership(client, preferredShopId || redeemed.shop_id)
    if (!membership) throw new Error('El dispositivo no quedó vinculado al taller.')
    const { data: userData, error: userError } = await client.auth.getUser()
    if (userError || !userData.user) throw new Error(cleanMessage(userError, 'No se pudo validar el dispositivo.'))
    await configureCloudSettings(config, membership.shopId, '')
    return {
      userId: userData.user.id,
      email: '',
      name: redeemed.name?.trim() || userName(userData.user, 'Dispositivo'),
      role: normalizeCloudRole(redeemed.role || membership.role),
      shopId: membership.shopId,
    }
  } catch (error) {
    throw new Error(cleanMessage(error, 'No se pudo vincular este dispositivo.'))
  }
}

/** Crea una invitación QR para un administrador o técnico. Requiere sesión de nube. */
export async function createDevicePairing(
  config: CloudConfig,
  role: 'admin' | 'technician',
  name: string,
): Promise<CreatedPairing> {
  const client = getSupabaseClient(config.url, config.anonKey)
  if (!client) throw new Error('La configuración de la nube no es válida.')
  const { data: session } = await client.auth.getSession()
  if (!session.session?.user) {
    throw new Error('Inicia sesión con la cuenta del taller para crear invitaciones.')
  }
  const { data, error } = await client.rpc('create_device_pairing', {
    p_role: role,
    p_name: name.trim() || (role === 'admin' ? 'Administrador' : 'Técnico'),
  })
  if (error) throw new Error(cleanMessage(error, 'No se pudo crear la invitación.'))
  const row = (Array.isArray(data) ? data[0] : data) as
    | { token?: string; expires_at?: string; shop_id?: string }
    | null
  if (!row?.token) throw new Error('La invitación no devolvió un código.')
  return {
    token: row.token,
    expiresAt: row.expires_at || new Date(Date.now() + 10 * 60_000).toISOString(),
    shopId: row.shop_id || config.shopId || '',
  }
}

export async function listCloudDevices(config: CloudConfig): Promise<CloudDevice[]> {
  const client = getSupabaseClient(config.url, config.anonKey)
  if (!client) return []
  const { data, error } = await client.rpc('list_shop_devices')
  if (error) throw new Error(cleanMessage(error, 'No se pudo consultar los dispositivos.'))
  const rows = (Array.isArray(data) ? data : []) as Array<Record<string, unknown>>
  return rows.map((row) => ({
    id: String(row.id),
    name: String(row.name || 'Dispositivo'),
    role: String(row.role || 'technician'),
    createdAt: String(row.created_at || ''),
    lastSeenAt: row.last_seen_at ? String(row.last_seen_at) : null,
    revokedAt: row.revoked_at ? String(row.revoked_at) : null,
  }))
}

export async function revokeCloudDevice(config: CloudConfig, deviceId: string): Promise<void> {
  const client = getSupabaseClient(config.url, config.anonKey)
  if (!client) throw new Error('La configuración de la nube no es válida.')
  const { error } = await client.rpc('revoke_shop_device', { p_device_id: deviceId })
  if (error) throw new Error(cleanMessage(error, 'No se pudo revocar el dispositivo.'))
}

export async function hasCloudSession(config: CloudConfig): Promise<boolean> {
  const client = getSupabaseClient(config.url, config.anonKey)
  if (!client) return false
  const { data } = await client.auth.getSession()
  return Boolean(data.session?.user)
}

export async function cloudUserEmail(config: CloudConfig): Promise<string | null> {
  const client = getSupabaseClient(config.url, config.anonKey)
  if (!client) return null
  const { data } = await client.auth.getUser()
  return data.user?.email || null
}
