import { useEffect, useState } from 'react'
import { CalendarDays, Eye, EyeOff, Save, Sparkles } from 'lucide-react'
import type { SeasonId, SeasonalSettings, Settings } from '../../lib/types'
import { SEASONS, formatAnniversaryDate, getSeason, seasonIds } from '../../lib/seasons'
import { createDefaultSettings } from '../../lib/settings-defaults'
import { useSeasonalTheme } from '../../providers/SeasonalThemeProvider'
import { useSettings } from '../../providers/SettingsProvider'
import { useToast } from '../ui/Toast'
import { SectionCard } from '../ui/Misc'
import { Button } from '../ui/Button'
import { Field, Input, Segmented, Select, Switch } from '../ui/Field'
import { SeasonChip, SeasonOrnament } from '../season/SeasonOrnament'

function initialSeasonal(settings: Settings): SeasonalSettings {
  const defaults = createDefaultSettings().branding.seasonal
  return { ...defaults, ...(settings.branding.seasonal || {}) }
}

export function SeasonalThemeSection() {
  const { settings, update } = useSettings()
  const toast = useToast()
  const { season: activeSeason, preview, previewId: activePreviewId } = useSeasonalTheme()
  const [seasonal, setSeasonal] = useState<SeasonalSettings>(() => initialSeasonal(settings))
  const [previewId, setPreviewId] = useState<SeasonId>(activeSeason.id === 'neutral' ? 'navidad' : activeSeason.id)
  const [saving, setSaving] = useState(false)

  useEffect(() => {
    setSeasonal(initialSeasonal(settings))
  }, [settings.updatedAt])

  useEffect(() => {
    return () => preview(null)
  }, [preview])

  const set = (patch: Partial<SeasonalSettings>) => setSeasonal((prev) => ({ ...prev, ...patch }))
  const toggleSeason = (id: SeasonId, enabled: boolean) => {
    setSeasonal((prev) => {
      const current = new Set(prev.enabledSeasons || [])
      if (enabled) current.add(id)
      else current.delete(id)
      return { ...prev, enabledSeasons: seasonIds().filter((seasonId) => current.has(seasonId)) }
    })
  }

  const save = async () => {
    setSaving(true)
    try {
      await update((draft) => {
        draft.branding.seasonal = seasonal
      })
      preview(null)
      toast.success('Temporadas actualizadas', 'El tema se aplicará según la fecha o la selección manual.')
    } catch (error) {
      toast.error('No se pudieron guardar las temporadas', error instanceof Error ? error.message : undefined)
    } finally {
      setSaving(false)
    }
  }

  const manualSeason = getSeason(seasonal.manualSeasonId)
  const currentYear = new Date().getFullYear()
  const anniversaryValue = seasonal.anniversaryDate ? `${currentYear}-${seasonal.anniversaryDate}` : ''
  const previewSeason = getSeason(previewId)

  return (
    <SectionCard
      title="Tema por temporada"
      description="Acentos y adornos estacionales. No cambia botones, EG/FG ni documentos."
      icon={Sparkles}
    >
      <div className="grid gap-4 lg:grid-cols-[1.15fr_0.85fr]">
        <div className="space-y-4">
          <Field label="Modo" hint="Automático usa las fechas; manual mantiene la temporada elegida.">
            <Segmented
              value={seasonal.mode}
              onChange={(value) => set({ mode: value as SeasonalSettings['mode'] })}
              options={[
                { value: 'auto', label: 'Automático' },
                { value: 'manual', label: 'Manual' },
                { value: 'off', label: 'Desactivado' },
              ]}
              className="max-w-md"
            />
          </Field>

          {seasonal.mode === 'manual' && (
            <Field label="Temporada manual">
              <Select
                value={seasonal.manualSeasonId}
                onValueChange={(value) => set({ manualSeasonId: value as SeasonId })}
                options={SEASONS.map((season) => ({ value: season.id, label: season.name }))}
                className="max-w-md"
              />
            </Field>
          )}

          <div className="grid gap-3 sm:grid-cols-2">
            <Field label="Aniversario del taller" hint="Se activa solo ese día. Déjalo vacío si no aplica.">
              <Input
                type="date"
                value={anniversaryValue}
                onChange={(e) => set({ anniversaryDate: e.target.value ? e.target.value.slice(5) : '' })}
              />
            </Field>
            <Field label="Vista previa" hint="No guarda cambios hasta pulsar Guardar.">
              <div className="flex gap-2">
                <Select
                  value={previewId}
                  onValueChange={(value) => setPreviewId(value as SeasonId)}
                  options={SEASONS.filter((season) => season.id !== 'neutral').map((season) => ({
                    value: season.id,
                    label: season.name,
                  }))}
                  className="min-w-0 flex-1"
                />
                <Button
                  variant="secondary"
                  size="sm"
                  leftIcon={activePreviewId === previewId ? EyeOff : Eye}
                  onClick={() => preview(activePreviewId === previewId ? null : previewId)}
                >
                  {activePreviewId === previewId ? 'Quitar' : 'Ver'}
                </Button>
              </div>
            </Field>
          </div>

          <div className="rounded-xl border border-line p-3">
            <p className="text-[12px] font-bold text-ink">Temporadas activas</p>
            <p className="mt-0.5 text-[11px] text-muted">
              Solo se aplican en modo automático. El aniversario requiere fecha.
            </p>
            <div className="mt-2 grid gap-1.5 sm:grid-cols-2">
              {SEASONS.filter((season) => season.id !== 'neutral').map((season) => (
                <div key={season.id} className="flex items-center justify-between gap-2 rounded-lg bg-canvas px-2.5 py-2">
                  <div className="min-w-0">
                    <p className="truncate text-[11.5px] font-semibold text-ink">{season.name}</p>
                    <p className="truncate text-[10px] text-faint">{season.rangeLabel}</p>
                  </div>
                  <Switch
                    checked={Boolean(seasonal.enabledSeasons?.includes(season.id))}
                    onCheckedChange={(checked) => toggleSeason(season.id, checked)}
                  />
                </div>
              ))}
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-2 border-t border-line pt-3">
            <span className="text-[11px] text-faint">
              {seasonal.mode === 'manual' ? `Manual: ${manualSeason.name}` : 'Se recalcula automáticamente por fecha.'}
            </span>
            <Button leftIcon={Save} loading={saving} onClick={() => void save()}>
              Guardar temporadas
            </Button>
          </div>
        </div>

        <div data-season={previewSeason.id} className="relative overflow-hidden rounded-2xl border border-season/25 bg-season-soft p-4">
          <div className="pointer-events-none absolute inset-0">
            <SeasonOrnament season={previewSeason} className="absolute -bottom-8 -right-6 h-40 w-40 text-season opacity-[0.16]" />
          </div>
          <div className="relative z-10">
            <p className="text-[10px] font-bold uppercase tracking-[0.14em] text-season">Vista previa</p>
            <div className="mt-2 flex items-center gap-2">
              <SeasonChip season={previewSeason} />
              <span className="text-[10.5px] text-muted">{previewSeason.rangeLabel}</span>
            </div>
            <p className="mt-3 font-display text-[19px] font-extrabold leading-tight text-ink">
              {previewSeason.id === 'neutral' ? 'Sin temporada activa' : `${previewSeason.name} en el Panel`}
            </p>
            <p className="mt-1.5 text-[11px] leading-relaxed text-muted">
              Acento, chip y adorno decorativo. Los documentos y los estados EG/FG permanecen neutrales.
            </p>
            <div className="mt-4 flex items-center gap-2 rounded-xl border border-season/20 bg-surface/70 px-3 py-2">
              <CalendarDays className="h-4 w-4 text-season" />
              <span className="text-[11px] font-semibold text-ink">
                {formatAnniversaryDate(seasonal.anniversaryDate) || 'Aniversario sin fecha'}
              </span>
            </div>
          </div>
        </div>
      </div>
    </SectionCard>
  )
}
