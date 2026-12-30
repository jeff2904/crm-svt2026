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
import type { RealtimeChannel } from '@supabase/supabase-js'
import { useLiveQuery } from 'dexie-react-hooks'
import { db } from '../lib/db'
import { runSync, type SyncResult } from '../lib/sync'
import { getSupabaseClient } from '../lib/supabase'
import { useSettings } from './SettingsProvider'
import { useAuth } from './AuthProvider'

export type SyncStatus = 'disabled' | 'idle' | 'syncing' | 'error' | 'offline' | 'needs_login'

interface SyncContextValue {
  status: SyncStatus
  error: string | null
  lastSyncAt: string | null
  lastResult: SyncResult | null
  configured: boolean
  syncNow: () => Promise<SyncResult | null>
}

const SyncContext = createContext<SyncContextValue | null>(null)

function getDeviceId(): string {
  try {
    const key = 'svt.deviceId'
    const existing = localStorage.getItem(key)
    if (existing) return existing
    const created = crypto.randomUUID()
    localStorage.setItem(key, created)
    return created
  } catch {
    return 'device'
  }
}

export function SyncProvider({ children }: { children: ReactNode }) {
  const { settings } = useSettings()
  const { status: authStatus } = useAuth()
  const cfg = settings.integrations.supabase
  const allowed = authStatus === 'authenticated'
  const meta = useLiveQuery(() => db.syncMeta.get('state'), [])
  const [status, setStatus] = useState<SyncStatus>('idle')
  const [error, setError] = useState<string | null>(null)
  const [lastResult, setLastResult] = useState<SyncResult | null>(null)
  const busy = useRef(false)
  const pending = useRef(false)
  const requestTimer = useRef<number | null>(null)
  const syncChannel = useRef<RealtimeChannel | null>(null)

  const configured = Boolean(cfg.enabled && cfg.url.trim() && cfg.anonKey.trim())

  useEffect(() => {
    if (!configured) {
      setStatus('disabled')
      return
    }
    if (!allowed) {
      setStatus('idle')
      return
    }
    if (!navigator.onLine) {
      setStatus('offline')
      return
    }
    setStatus((prev) => (prev === 'syncing' ? prev : 'idle'))
  }, [configured, allowed])

  const doSync = useCallback(async (): Promise<SyncResult | null> => {
    if (!configured || !allowed || busy.current) return null
    busy.current = true
    setStatus('syncing')
    setError(null)
    try {
      const result = await runSync(settings)
      if (result.pushed > 0) {
        void syncChannel.current
          ?.send({
            type: 'broadcast',
            event: 'sync',
            payload: { from: getDeviceId(), at: result.at },
          })
          .catch(() => undefined)
      }
      setLastResult(result)
      setStatus('idle')
      return result
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Error al sincronizar'
      setError(message)
      setStatus(message.toLowerCase().includes('sesión') ? 'needs_login' : 'error')
      return null
    } finally {
      busy.current = false
      if (pending.current) {
        pending.current = false
        window.setTimeout(() => void doSyncRef.current(), 500)
      }
    }
  }, [configured, allowed, settings])

  const doSyncRef = useRef(doSync)
  useEffect(() => {
    doSyncRef.current = doSync
  }, [doSync])

  const requestSync = useCallback(() => {
    if (!configured || !allowed || !cfg.autoSync) return
    pending.current = true
    if (requestTimer.current !== null) window.clearTimeout(requestTimer.current)
    requestTimer.current = window.setTimeout(() => {
      requestTimer.current = null
      if (busy.current) return
      pending.current = false
      void doSyncRef.current()
    }, 600)
  }, [configured, allowed, cfg.autoSync])

  useEffect(() => {
    const onChange = () => requestSync()
    window.addEventListener('svt:changed', onChange)
    return () => window.removeEventListener('svt:changed', onChange)
  }, [requestSync])

  useEffect(() => {
    if (!configured || !allowed) return
    const onOnline = () => {
      setStatus('idle')
      void doSyncRef.current()
    }
    const onOffline = () => setStatus('offline')
    window.addEventListener('online', onOnline)
    window.addEventListener('offline', onOffline)
    return () => {
      window.removeEventListener('online', onOnline)
      window.removeEventListener('offline', onOffline)
    }
  }, [configured, allowed])

  useEffect(() => {
    if (!configured || !allowed || !cfg.autoSync || !cfg.shopId) return
    const client = getSupabaseClient(cfg.url, cfg.anonKey)
    if (!client) return
    const deviceId = getDeviceId()
    const channel = client
      .channel(`svt-sync-${cfg.shopId}`, { config: { broadcast: { self: false } } })
      .on('broadcast', { event: 'sync' }, (message) => {
        const from = (message.payload as { from?: string } | undefined)?.from
        if (from && from !== deviceId) requestSync()
      })
      .subscribe()
    const dbChannel = client
      .channel(`svt-db-${cfg.shopId}`)
      .on(
        'postgres_changes',
        {
          event: '*',
          schema: 'public',
          table: 'sync_rows',
          filter: `shop_id=eq.${cfg.shopId}`,
        },
        () => requestSync(),
      )
      .subscribe()
    syncChannel.current = channel
    return () => {
      syncChannel.current = null
      void client.removeChannel(channel)
      void client.removeChannel(dbChannel)
    }
  }, [configured, allowed, cfg.autoSync, cfg.url, cfg.anonKey, cfg.shopId, requestSync])

  useEffect(() => {
    if (!configured || !allowed || !cfg.autoSync) return
    const onFocus = () => requestSync()
    const onVisible = () => {
      if (document.visibilityState === 'visible') requestSync()
    }
    window.addEventListener('focus', onFocus)
    document.addEventListener('visibilitychange', onVisible)
    return () => {
      window.removeEventListener('focus', onFocus)
      document.removeEventListener('visibilitychange', onVisible)
    }
  }, [configured, allowed, cfg.autoSync, requestSync])

  useEffect(() => {
    if (!configured || !allowed || !cfg.autoSync) return
    const initial = setTimeout(() => void doSyncRef.current(), 2500)
    const interval = setInterval(() => {
      if (document.visibilityState === 'visible' && navigator.onLine) void doSyncRef.current()
    }, 15_000)
    return () => {
      clearTimeout(initial)
      clearInterval(interval)
    }
  }, [configured, allowed, cfg.autoSync, cfg.url, cfg.email])

  const value = useMemo<SyncContextValue>(
    () => ({
      status,
      error,
      lastSyncAt: meta?.lastSyncAt ?? null,
      lastResult,
      configured,
      syncNow: doSync,
    }),
    [status, error, meta?.lastSyncAt, lastResult, configured, doSync],
  )

  return <SyncContext.Provider value={value}>{children}</SyncContext.Provider>
}

export function useSync(): SyncContextValue {
  const ctx = useContext(SyncContext)
  if (!ctx) throw new Error('useSync debe usarse dentro de SyncProvider')
  return ctx
}
