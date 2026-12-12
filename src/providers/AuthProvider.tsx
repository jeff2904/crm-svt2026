import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from 'react'
import type { AuthAccount } from '../lib/types'
import {
  changePassword as changeLocalPassword,
  getAuthAccount,
  prepareAdminAccount,
  resetPasswordWithRecovery,
  savePreparedAccount,
  verifyPassword,
  type PreparedAccount,
} from '../lib/local-auth'
import {
  clearSession,
  getLastActivity,
  isLockedFlag,
  readSession,
  setLastActivity,
  setLockedFlag,
  shouldLockForIdle,
  writeSession,
} from '../lib/auth-session'
import { useSettings } from './SettingsProvider'

export type AuthStatus = 'loading' | 'setup' | 'unauthenticated' | 'authenticated' | 'locked'

interface AuthContextValue {
  status: AuthStatus
  account: AuthAccount | null
  prepareAccount: (input: { name: string; email: string; password: string }) => Promise<string>
  completeSetup: (password: string) => Promise<void>
  signIn: (email: string, password: string, remember: boolean) => Promise<void>
  signOut: () => void
  lock: () => void
  unlock: (password: string) => Promise<void>
  resetPassword: (email: string, code: string, newPassword: string) => Promise<string>
  changePassword: (currentPassword: string, newPassword: string) => Promise<string>
}

const AuthContext = createContext<AuthContextValue | null>(null)

export function AuthProvider({ children }: { children: ReactNode }) {
  const { settings } = useSettings()
  const [status, setStatus] = useState<AuthStatus>('loading')
  const [account, setAccount] = useState<AuthAccount | null>(null)
  const pending = useRef<PreparedAccount | null>(null)
  const lastActivity = useRef(getLastActivity())
  const lastWrite = useRef(0)
  const statusRef = useRef<AuthStatus>('loading')

  useEffect(() => {
    statusRef.current = status
  }, [status])

  useEffect(() => {
    let active = true
    void (async () => {
      const current = await getAuthAccount()
      if (!active) return
      setAccount(current)
      if (!current) {
        setStatus('setup')
        return
      }
      const session = readSession()
      if (!session || session.email !== current.email) {
        clearSession()
        setStatus('unauthenticated')
        return
      }
      const idle = getLastActivity()
      lastActivity.current = idle
      const minutes = settings.security?.autoLockMinutes ?? 15
      setStatus(isLockedFlag() || shouldLockForIdle(minutes, idle) ? 'locked' : 'authenticated')
    })()
    return () => {
      active = false
    }
    // La configuración ya está cargada por SettingsProvider al montar.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  const signIn = useCallback(async (email: string, password: string, remember: boolean) => {
    const verified = await verifyPassword(email, password)
    writeSession(verified.email, remember)
    setLastActivity()
    setLockedFlag(false)
    lastActivity.current = Date.now()
    setAccount(verified)
    setStatus('authenticated')
  }, [])

  const signOut = useCallback(() => {
    clearSession()
    setAccount(null)
    setStatus('unauthenticated')
  }, [])

  const lock = useCallback(() => {
    if (statusRef.current !== 'authenticated') return
    setLockedFlag(true)
    setLastActivity()
    setStatus('locked')
  }, [])

  const unlock = useCallback(async (password: string) => {
    const current = account
    if (!current) throw new Error('No hay una cuenta configurada en este dispositivo.')
    const verified = await verifyPassword(current.email, password)
    setLockedFlag(false)
    setLastActivity()
    lastActivity.current = Date.now()
    setAccount(verified)
    setStatus('authenticated')
  }, [account])

  const prepareAccount = useCallback(async (input: { name: string; email: string; password: string }) => {
    const prepared = await prepareAdminAccount(input)
    pending.current = prepared
    return prepared.recoveryCode
  }, [])

  const completeSetup = useCallback(
    async (password: string) => {
      if (!pending.current) throw new Error('No hay una cuenta pendiente de confirmar.')
      await savePreparedAccount(pending.current.account)
      const email = pending.current.account.email
      pending.current = null
      await signIn(email, password, true)
    },
    [signIn],
  )

  const resetPassword = useCallback(async (email: string, code: string, newPassword: string) => {
    const recoveryCode = await resetPasswordWithRecovery(email, code, newPassword)
    const updated = await getAuthAccount()
    setAccount(updated)
    return recoveryCode
  }, [])

  const changePassword = useCallback(async (currentPassword: string, newPassword: string) => {
    const recoveryCode = await changeLocalPassword(currentPassword, newPassword)
    const updated = await getAuthAccount()
    setAccount(updated)
    return recoveryCode
  }, [])

  useEffect(() => {
    if (status !== 'authenticated') return
    const minutes = settings.security?.autoLockMinutes ?? 15
    if (minutes <= 0) return

    const touch = () => {
      const now = Date.now()
      lastActivity.current = now
      if (now - lastWrite.current > 5_000) {
        lastWrite.current = now
        setLastActivity(now)
      }
    }
    const check = () => {
      if (document.visibilityState === 'hidden') return
      if (shouldLockForIdle(minutes, lastActivity.current)) lock()
    }
    const events: (keyof WindowEventMap)[] = ['pointerdown', 'keydown', 'touchstart', 'wheel']
    events.forEach((event) => window.addEventListener(event, touch, { passive: true }))
    const onVisibility = () => {
      if (document.visibilityState === 'visible') check()
    }
    document.addEventListener('visibilitychange', onVisibility)
    const interval = window.setInterval(check, 15_000)
    return () => {
      events.forEach((event) => window.removeEventListener(event, touch))
      document.removeEventListener('visibilitychange', onVisibility)
      window.clearInterval(interval)
    }
  }, [status, settings.security?.autoLockMinutes, lock])

  const value = useMemo<AuthContextValue | null>(
    () => ({
      status,
      account,
      prepareAccount,
      completeSetup,
      signIn,
      signOut,
      lock,
      unlock,
      resetPassword,
      changePassword,
    }),
    [status, account, prepareAccount, completeSetup, signIn, signOut, lock, unlock, resetPassword, changePassword],
  )

  if (!value) return null
  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>
}

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext)
  if (!ctx) throw new Error('useAuth debe usarse dentro de AuthProvider')
  return ctx
}
