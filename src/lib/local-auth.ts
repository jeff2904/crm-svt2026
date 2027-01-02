import { db, ensureDatabase } from './db'
import type { AccessRole, AuthAccount } from './types'

const ID = 'admin' as const
const ITERATIONS = 210_000
const RECOVERY_ITERATIONS = 210_000
const MAX_ATTEMPTS = 5
const LOCK_MS = 60_000
const RECOVERY_ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'

export interface PreparedAccount {
  account: AuthAccount
  recoveryCode: string
}

function subtle(): SubtleCrypto {
  if (!globalThis.crypto?.subtle) {
    throw new Error('Este navegador no permite el cifrado local. Abre la app por HTTPS o en localhost.')
  }
  return globalThis.crypto.subtle
}

function randomBytes(length: number): Uint8Array {
  const bytes = new Uint8Array(length)
  crypto.getRandomValues(bytes)
  return bytes
}

function bytesToBase64(bytes: Uint8Array): string {
  let binary = ''
  for (const byte of bytes) binary += String.fromCharCode(byte)
  return btoa(binary)
}

function base64ToBytes(value: string): Uint8Array {
  const binary = atob(value)
  const bytes = new Uint8Array(binary.length)
  for (let i = 0; i < binary.length; i += 1) bytes[i] = binary.charCodeAt(i)
  return bytes
}

function sameBytes(a: Uint8Array, b: Uint8Array): boolean {
  let diff = a.length ^ b.length
  const length = Math.max(a.length, b.length)
  for (let i = 0; i < length; i += 1) diff |= (a[i] ?? 0) ^ (b[i] ?? 0)
  return diff === 0
}

async function derive(password: string, salt: Uint8Array, iterations: number): Promise<string> {
  const key = await subtle().importKey('raw', new TextEncoder().encode(password), 'PBKDF2', false, ['deriveBits'])
  const bits = await subtle().deriveBits(
    { name: 'PBKDF2', salt: salt as BufferSource, iterations, hash: 'SHA-256' },
    key,
    256,
  )
  return bytesToBase64(new Uint8Array(bits))
}

export function normalizeEmail(value: string): string {
  return value.trim().toLowerCase()
}

export function normalizeRecoveryCode(value: string): string {
  return value.toUpperCase().replace(/[^A-Z0-9]/g, '')
}

export function formatRecoveryCode(value: string): string {
  const normalized = normalizeRecoveryCode(value)
  return normalized.match(/.{1,4}/g)?.join('-') ?? normalized
}

export function generateRecoveryCode(): string {
  const bytes = randomBytes(16)
  let raw = ''
  for (const byte of bytes) raw += RECOVERY_ALPHABET[byte % RECOVERY_ALPHABET.length]
  return formatRecoveryCode(raw)
}

export function passwordIssues(password: string): string[] {
  const issues: string[] = []
  if (password.length < 8) issues.push('Debe tener al menos 8 caracteres.')
  if (!/[A-Za-z]/.test(password)) issues.push('Debe incluir al menos una letra.')
  if (!/[0-9]/.test(password)) issues.push('Debe incluir al menos un número.')
  return issues
}

export function isValidEmail(email: string): boolean {
  return /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email.trim())
}

async function buildHashes(password: string, recoveryCode: string) {
  const passwordSalt = randomBytes(16)
  const recoverySalt = randomBytes(16)
  const [passwordHash, recoveryHash] = await Promise.all([
    derive(password, passwordSalt, ITERATIONS),
    derive(normalizeRecoveryCode(recoveryCode), recoverySalt, RECOVERY_ITERATIONS),
  ])
  return {
    passwordSalt: bytesToBase64(passwordSalt),
    passwordHash,
    recoverySalt: bytesToBase64(recoverySalt),
    recoveryHash,
  }
}

/** Prepara la cuenta en memoria; no la guarda hasta que el usuario confirma el código. */
export async function prepareAdminAccount(input: { name: string; email: string; password: string }): Promise<PreparedAccount> {
  const email = normalizeEmail(input.email)
  if (!isValidEmail(email)) throw new Error('Ingresa un correo electrónico válido.')
  const issues = passwordIssues(input.password)
  if (issues.length > 0) throw new Error(issues[0])

  const recoveryCode = generateRecoveryCode()
  const hashes = await buildHashes(input.password, recoveryCode)
  const now = new Date().toISOString()
  return {
    account: {
      id: ID,
      name: input.name.trim() || email.split('@')[0],
      email,
      role: 'admin',
      provider: 'local',
      ...hashes,
      iterations: ITERATIONS,
      recoveryIterations: RECOVERY_ITERATIONS,
      failedAttempts: 0,
      recoveryAttempts: 0,
      lockedUntil: null,
      lastLoginAt: null,
      createdAt: now,
      updatedAt: now,
    },
    recoveryCode,
  }
}

export async function savePreparedAccount(account: AuthAccount): Promise<void> {
  await ensureDatabase()
  await db.transaction('rw', db.auth, async () => {
    const current = await db.auth.get(ID)
    if (current) throw new Error('Ya existe una cuenta de administrador en este dispositivo.')
    await db.auth.put({ ...account, id: ID })
  })
}

export function pinIssues(pin: string): string[] {
  const issues: string[] = []
  if (!/^\d{4,6}$/.test(pin)) issues.push('El PIN debe tener entre 4 y 6 dígitos.')
  return issues
}

/** Crea la cuenta local (PIN) de un usuario que ya fue validado en la nube. */
export async function prepareCloudDeviceAccount(input: {
  name: string
  email?: string
  pin: string
  role: AccessRole
  cloudUserId: string
  cloudShopId: string
}): Promise<AuthAccount> {
  const issues = pinIssues(input.pin)
  if (issues.length > 0) throw new Error(issues[0])
  const now = new Date().toISOString()
  const recoveryCode = generateRecoveryCode()
  const hashes = await buildHashes(input.pin, recoveryCode)
  return {
    id: ID,
    name: input.name.trim() || 'Usuario del taller',
    email: normalizeEmail(input.email || ''),
    role: input.role,
    provider: 'cloud',
    cloudUserId: input.cloudUserId,
    cloudShopId: input.cloudShopId,
    ...hashes,
    iterations: ITERATIONS,
    recoveryIterations: RECOVERY_ITERATIONS,
    failedAttempts: 0,
    recoveryAttempts: 0,
    lockedUntil: null,
    lastLoginAt: null,
    createdAt: now,
    updatedAt: now,
  }
}

/** Reemplaza la cuenta local del dispositivo por la identidad validada en la nube. */
export async function saveCloudDeviceAccount(account: AuthAccount): Promise<void> {
  await ensureDatabase()
  await db.auth.put({ ...account, id: ID })
}

export async function getAuthAccount(): Promise<AuthAccount | null> {
  await ensureDatabase()
  const account = (await db.auth.get(ID)) ?? null
  if (!account) return null
  if (!account.role || !account.provider) {
    const migrated: AuthAccount = {
      ...account,
      role: account.role || 'admin',
      provider: account.provider || 'local',
    }
    await db.auth.put(migrated)
    return migrated
  }
  return account
}

async function registerFailure(account: AuthAccount, kind: 'password' | 'recovery'): Promise<never> {
  const now = Date.now()
  const attempts = kind === 'password' ? account.failedAttempts + 1 : account.recoveryAttempts + 1
  const locked = attempts >= MAX_ATTEMPTS
  await db.auth.update(ID, {
    failedAttempts: kind === 'password' ? (locked ? 0 : attempts) : account.failedAttempts,
    recoveryAttempts: kind === 'recovery' ? (locked ? 0 : attempts) : account.recoveryAttempts,
    lockedUntil: locked ? new Date(now + LOCK_MS).toISOString() : account.lockedUntil,
    updatedAt: new Date().toISOString(),
  })
  if (locked) throw new Error('Demasiados intentos. Espera 1 minuto antes de volver a intentar.')
  throw new Error(kind === 'password' ? 'Correo o contraseña incorrectos.' : 'El código de recuperación no es válido.')
}

async function assertNotLocked(account: AuthAccount): Promise<void> {
  if (!account.lockedUntil) return
  const remaining = new Date(account.lockedUntil).getTime() - Date.now()
  if (remaining > 0) {
    throw new Error(`Demasiados intentos. Espera ${Math.ceil(remaining / 1000)} segundos.`)
  }
}

async function resetFailures(account: AuthAccount): Promise<AuthAccount> {
  const now = new Date().toISOString()
  await db.auth.update(ID, {
    failedAttempts: 0,
    recoveryAttempts: 0,
    lockedUntil: null,
    lastLoginAt: now,
    updatedAt: now,
  })
  return { ...account, failedAttempts: 0, recoveryAttempts: 0, lockedUntil: null, lastLoginAt: now, updatedAt: now }
}

export async function verifyPassword(email: string, password: string): Promise<AuthAccount> {
  const account = await getAuthAccount()
  if (!account) throw new Error('No hay una cuenta configurada en este dispositivo.')
  await assertNotLocked(account)

  const emailOk = normalizeEmail(email) === account.email
  const hash = emailOk ? await derive(password, base64ToBytes(account.passwordSalt), account.iterations) : ''
  const valid = emailOk && sameBytes(base64ToBytes(hash), base64ToBytes(account.passwordHash))
  if (!valid) await registerFailure(account, 'password')
  return resetFailures(account)
}

export async function verifyRecovery(email: string, code: string): Promise<AuthAccount> {
  const account = await getAuthAccount()
  if (!account) throw new Error('No hay una cuenta configurada en este dispositivo.')
  await assertNotLocked(account)

  const emailOk = normalizeEmail(email) === account.email
  const normalized = normalizeRecoveryCode(code)
  const hash = emailOk
    ? await derive(normalized, base64ToBytes(account.recoverySalt), account.recoveryIterations)
    : ''
  const valid = emailOk && normalized.length === 16 && sameBytes(base64ToBytes(hash), base64ToBytes(account.recoveryHash))
  if (!valid) await registerFailure(account, 'recovery')
  return resetFailures(account)
}

async function applyNewPassword(account: AuthAccount, password: string): Promise<string> {
  const issues = passwordIssues(password)
  if (issues.length > 0) throw new Error(issues[0])
  const recoveryCode = generateRecoveryCode()
  const hashes = await buildHashes(password, recoveryCode)
  await db.auth.update(ID, {
    ...hashes,
    iterations: ITERATIONS,
    recoveryIterations: RECOVERY_ITERATIONS,
    failedAttempts: 0,
    recoveryAttempts: 0,
    lockedUntil: null,
    updatedAt: new Date().toISOString(),
  })
  return recoveryCode
}

export async function changePassword(currentPassword: string, newPassword: string): Promise<string> {
  const account = await getAuthAccount()
  if (!account) throw new Error('No hay una cuenta configurada en este dispositivo.')
  await verifyPassword(account.email, currentPassword)
  return applyNewPassword(account, newPassword)
}

/** Cambia solo el PIN de desbloqueo local de una cuenta administrada en la nube. */
export async function changeCloudPin(currentPin: string, newPin: string): Promise<void> {
  const account = await getAuthAccount()
  if (!account || account.provider !== 'cloud') {
    throw new Error('Este dispositivo no usa un PIN de nube.')
  }
  await verifyPassword(account.email, currentPin)
  const issues = pinIssues(newPin)
  if (issues.length > 0) throw new Error(issues[0])
  const recoveryCode = generateRecoveryCode()
  const hashes = await buildHashes(newPin, recoveryCode)
  await db.auth.update(ID, {
    ...hashes,
    iterations: ITERATIONS,
    recoveryIterations: RECOVERY_ITERATIONS,
    failedAttempts: 0,
    recoveryAttempts: 0,
    lockedUntil: null,
    updatedAt: new Date().toISOString(),
  })
}

export async function resetPasswordWithRecovery(email: string, code: string, newPassword: string): Promise<string> {
  const account = await verifyRecovery(email, code)
  return applyNewPassword(account, newPassword)
}

export async function markLogin(): Promise<void> {
  await db.auth.update(ID, { lastLoginAt: new Date().toISOString(), updatedAt: new Date().toISOString() })
}
