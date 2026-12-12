export interface AuthSession {
  email: string
  token: string
  createdAt: number
  expiresAt: number
  remember: boolean
}

const SESSION_KEY = 'svt.auth.session'
const LAST_ACTIVITY_KEY = 'svt.auth.lastActivity'
const LOCKED_KEY = 'svt.auth.locked'
const LAST_EMAIL_KEY = 'svt.auth.lastEmail'
const REMEMBER_MS = 30 * 24 * 60 * 60 * 1000
const SESSION_MS = 12 * 60 * 60 * 1000

function readStorage(storage: Storage, key: string): string | null {
  try {
    return storage.getItem(key)
  } catch {
    return null
  }
}

function writeStorage(storage: Storage, key: string, value: string): void {
  try {
    storage.setItem(key, value)
  } catch {
    /* almacenamiento no disponible */
  }
}

function removeStorage(storage: Storage, key: string): void {
  try {
    storage.removeItem(key)
  } catch {
    /* almacenamiento no disponible */
  }
}

function parseSession(raw: string | null): AuthSession | null {
  if (!raw) return null
  try {
    const parsed = JSON.parse(raw) as AuthSession
    if (!parsed.email || !parsed.token || !parsed.expiresAt) return null
    if (parsed.expiresAt <= Date.now()) return null
    return parsed
  } catch {
    return null
  }
}

function randomToken(): string {
  const bytes = new Uint8Array(24)
  crypto.getRandomValues(bytes)
  return Array.from(bytes, (byte) => byte.toString(16).padStart(2, '0')).join('')
}

export function readSession(): AuthSession | null {
  const local = parseSession(readStorage(localStorage, SESSION_KEY))
  if (local) return local
  removeStorage(localStorage, SESSION_KEY)
  const temporary = parseSession(readStorage(sessionStorage, SESSION_KEY))
  if (temporary) return temporary
  removeStorage(sessionStorage, SESSION_KEY)
  return null
}

export function writeSession(email: string, remember: boolean): AuthSession {
  const now = Date.now()
  const session: AuthSession = {
    email,
    token: randomToken(),
    createdAt: now,
    expiresAt: now + (remember ? REMEMBER_MS : SESSION_MS),
    remember,
  }
  const target = remember ? localStorage : sessionStorage
  const other = remember ? sessionStorage : localStorage
  writeStorage(target, SESSION_KEY, JSON.stringify(session))
  removeStorage(other, SESSION_KEY)
  writeStorage(localStorage, LAST_EMAIL_KEY, email)
  return session
}

export function clearSession(): void {
  removeStorage(localStorage, SESSION_KEY)
  removeStorage(sessionStorage, SESSION_KEY)
  removeStorage(localStorage, LOCKED_KEY)
}

export function getLastActivity(): number {
  const raw = readStorage(localStorage, LAST_ACTIVITY_KEY)
  const value = raw ? Number(raw) : 0
  if (!Number.isFinite(value) || value <= 0 || value > Date.now() + 5 * 60_000) return Date.now()
  return value
}

export function setLastActivity(value = Date.now()): void {
  writeStorage(localStorage, LAST_ACTIVITY_KEY, String(value))
}

export function isLockedFlag(): boolean {
  return readStorage(localStorage, LOCKED_KEY) === '1'
}

export function setLockedFlag(locked: boolean): void {
  if (locked) writeStorage(localStorage, LOCKED_KEY, '1')
  else removeStorage(localStorage, LOCKED_KEY)
}

export function lastEmail(): string {
  return readStorage(localStorage, LAST_EMAIL_KEY) ?? ''
}

export function shouldLockForIdle(minutes: number, lastActivity = getLastActivity()): boolean {
  if (minutes <= 0) return false
  return Date.now() - lastActivity >= minutes * 60_000
}
