import { createContext, useCallback, useContext, useEffect, useMemo, type ReactNode } from 'react'
import { useLiveQuery } from 'dexie-react-hooks'
import { db, ensureDatabase, patchSettings } from '../lib/db'
import type { Settings } from '../lib/types'
import { contrastText, mixColor, notifyDataChange } from '../lib/utils'
import { setLinkSettings } from '../lib/links'

interface SettingsContextValue {
  settings: Settings
  update: (mutator: (draft: Settings) => void) => Promise<Settings>
  replace: (next: Settings) => Promise<void>
}

const SettingsContext = createContext<SettingsContextValue | null>(null)

function resolveTheme(mode: Settings['branding']['theme']): 'light' | 'dark' {
  if (mode === 'light') return 'light'
  if (mode === 'dark') return 'dark'
  return window.matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light'
}

export function applySettingsToDom(settings: Settings) {
  const root = document.documentElement
  const resolved = resolveTheme(settings.branding.theme)
  root.dataset.theme = resolved
  root.dataset.mode = settings.branding.theme
  try {
    localStorage.setItem('svt.theme', settings.branding.theme)
  } catch {
    /* almacenamiento no disponible */
  }

  const brand = settings.branding.brandColor || '#4f46e5'
  const eg = settings.branding.egColor || '#059669'
  const fg = settings.branding.fgColor || '#2563eb'
  root.style.setProperty('--brand', brand)
  root.style.setProperty('--eg', eg)
  root.style.setProperty('--fg', fg)
  root.style.setProperty('--brand-ink', contrastText(brand))
  root.style.setProperty('--brand-deep', mixColor(brand, '#000000', 0.22))

  const meta = document.querySelector('meta[name="theme-color"]')
  if (meta) meta.setAttribute('content', resolved === 'dark' ? '#070b15' : brand)

  const name = settings.business.name || 'SERVITEC R&J'
  document.title = `${name} — Gestión de Taller`

  const iconLink = document.querySelector<HTMLLinkElement>('link[rel="icon"]')
  if (iconLink) iconLink.href = settings.branding.logoDataUrl || './favicon.svg'
  const appleIcon = document.querySelector<HTMLLinkElement>('link[rel="apple-touch-icon"]')
  if (appleIcon && settings.branding.logoDataUrl) appleIcon.href = settings.branding.logoDataUrl
}

export function SettingsProvider({ children }: { children: ReactNode }) {
  const settings = useLiveQuery(() => db.settings.get('app'), [])

  useEffect(() => {
    void ensureDatabase()
  }, [])

  useEffect(() => {
    if (!settings) return
    applySettingsToDom(settings)
    setLinkSettings(settings)
    const mq = window.matchMedia('(prefers-color-scheme: dark)')
    const listener = () => {
      if (settings.branding.theme === 'auto') applySettingsToDom(settings)
    }
    mq.addEventListener('change', listener)
    return () => mq.removeEventListener('change', listener)
  }, [settings])

  const update = useCallback(async (mutator: (draft: Settings) => void) => {
    const next = await patchSettings(mutator)
    return next
  }, [])

  const replace = useCallback(async (next: Settings) => {
    await db.transaction('rw', [db.settings, db.syncMeta], async () => {
      await db.settings.put({ ...next, id: 'app', updatedAt: new Date().toISOString() })
      const meta = (await db.syncMeta.get('state')) ?? {
        id: 'state' as const,
        lastPulledAt: null,
        lastPushedAt: null,
        lastSyncAt: null,
        lastError: null,
      }
      await db.syncMeta.put({ ...meta, settingsDirty: true })
    })
    notifyDataChange()
  }, [])

  const value = useMemo<SettingsContextValue | null>(
    () => (settings ? { settings, update, replace } : null),
    [settings, update, replace],
  )

  if (!settings || !value) {
    return (
      <div className="flex min-h-dvh flex-col items-center justify-center gap-4 bg-canvas">
        <div
          className="flex h-16 w-16 animate-pulse items-center justify-center rounded-2xl text-2xl font-extrabold text-white"
          style={{ background: 'linear-gradient(140deg,#4f46e5,#6d28d9)' }}
        >
          S
        </div>
        <p className="text-sm font-medium text-muted">Preparando tu taller…</p>
      </div>
    )
  }

  return <SettingsContext.Provider value={value}>{children}</SettingsContext.Provider>
}

export function useSettings(): SettingsContextValue {
  const ctx = useContext(SettingsContext)
  if (!ctx) throw new Error('useSettings debe usarse dentro de SettingsProvider')
  return ctx
}
