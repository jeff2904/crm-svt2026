import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react'
import type { SeasonId } from '../lib/types'
import { getSeason, resolveSeason, type SeasonDefinition } from '../lib/seasons'
import { useNow } from '../lib/use-now'
import { useSettings } from './SettingsProvider'

interface SeasonalThemeContextValue {
  season: SeasonDefinition
  previewId: SeasonId | null
  preview: (id: SeasonId | null) => void
}

const SeasonalThemeContext = createContext<SeasonalThemeContextValue | null>(null)

export function SeasonalThemeProvider({ children }: { children: ReactNode }) {
  const { settings } = useSettings()
  const now = useNow(60_000)
  const [previewId, setPreviewId] = useState<SeasonId | null>(null)
  const automatic = useMemo(() => resolveSeason(settings, now), [settings, now])
  const season = previewId ? getSeason(previewId) : automatic

  const preview = useCallback((id: SeasonId | null) => setPreviewId(id), [])

  useEffect(() => {
    document.documentElement.dataset.season = season.id
    document.documentElement.dataset.seasonIntensity = 'balanced'
    if (!previewId) {
      try {
        localStorage.setItem('svt.season', season.id)
      } catch {
        /* almacenamiento no disponible */
      }
    }
  }, [season.id, previewId])

  const value = useMemo(() => ({ season, previewId, preview }), [season, previewId, preview])
  return <SeasonalThemeContext.Provider value={value}>{children}</SeasonalThemeContext.Provider>
}

export function useSeasonalTheme(): SeasonalThemeContextValue {
  const context = useContext(SeasonalThemeContext)
  if (!context) throw new Error('useSeasonalTheme debe usarse dentro de SeasonalThemeProvider')
  return context
}
