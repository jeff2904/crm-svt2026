import type { SeasonId, Settings } from './types'
import { dateKey } from './utils'

export interface SeasonDefinition {
  id: SeasonId
  name: string
  shortName: string
  rangeLabel: string
  priority: number
  ornament: 'christmas' | 'sparkles' | 'flag' | 'church' | 'party' | 'sun' | 'none'
  chipIcon: 'gift' | 'sparkles' | 'flag' | 'church' | 'party' | 'sun' | 'none'
}

export const SEASONS: SeasonDefinition[] = [
  {
    id: 'neutral',
    name: 'Neutral',
    shortName: 'Neutral',
    rangeLabel: 'Resto del año',
    priority: 0,
    ornament: 'none',
    chipIcon: 'none',
  },
  {
    id: 'navidad',
    name: 'Navidad',
    shortName: 'Navidad',
    rangeLabel: '1–26 de diciembre',
    priority: 100,
    ornament: 'christmas',
    chipIcon: 'gift',
  },
  {
    id: 'ano-nuevo',
    name: 'Año Nuevo',
    shortName: 'Año Nuevo',
    rangeLabel: '27 de diciembre–6 de enero',
    priority: 95,
    ornament: 'sparkles',
    chipIcon: 'sparkles',
  },
  {
    id: 'aniversario',
    name: 'Aniversario del taller',
    shortName: 'Aniversario',
    rangeLabel: 'Fecha configurable',
    priority: 110,
    ornament: 'party',
    chipIcon: 'party',
  },
  {
    id: 'fiestas-patrias',
    name: 'Fiestas Patrias',
    shortName: 'Fiestas Patrias',
    rangeLabel: '20–31 de julio',
    priority: 80,
    ornament: 'flag',
    chipIcon: 'flag',
  },
  {
    id: 'semana-santa',
    name: 'Semana Santa',
    shortName: 'Semana Santa',
    rangeLabel: 'Según calendario de Pascua',
    priority: 70,
    ornament: 'church',
    chipIcon: 'church',
  },
  {
    id: 'verano',
    name: 'Verano amazónico',
    shortName: 'Verano',
    rangeLabel: '7 de enero–20 de marzo',
    priority: 50,
    ornament: 'sun',
    chipIcon: 'sun',
  },
]

const byId = new Map(SEASONS.map((season) => [season.id, season]))

export function getSeason(id: SeasonId | string | undefined): SeasonDefinition {
  return byId.get((id || 'neutral') as SeasonId) || SEASONS[0]
}

export function seasonIds(): SeasonId[] {
  return SEASONS.filter((season) => season.id !== 'neutral').map((season) => season.id)
}

export function easterSunday(year: number): string {
  const a = year % 19
  const b = Math.floor(year / 100)
  const c = year % 100
  const d = Math.floor(b / 4)
  const e = b % 4
  const f = Math.floor((b + 8) / 25)
  const g = Math.floor((b - f + 1) / 3)
  const h = (19 * a + b - d - g + 15) % 30
  const i = Math.floor(c / 4)
  const k = c % 4
  const l = (32 + 2 * e + 2 * i - h - k) % 7
  const m = Math.floor((a + 11 * h + 22 * l) / 304)
  const month = Math.floor((h + l - 7 * m + 114) / 31)
  const day = ((h + l - 7 * m + 114) % 31) + 1
  return `${year}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`
}

function addDaysKey(key: string, days: number): string {
  const [year, month, day] = key.split('-').map(Number)
  const date = new Date(Date.UTC(year, month - 1, day, 12, 0, 0))
  date.setUTCDate(date.getUTCDate() + days)
  return date.toISOString().slice(0, 10)
}

function inRange(key: string, start: string, end: string): boolean {
  return start <= end ? key >= start && key <= end : key >= start || key <= end
}

function isActiveByDate(id: SeasonId, key: string, settings: Settings): boolean {
  const year = Number(key.slice(0, 4))
  const monthDay = key.slice(5)

  switch (id) {
    case 'navidad':
      return inRange(monthDay, '12-01', '12-26')
    case 'ano-nuevo':
      return inRange(monthDay, '12-27', '01-06')
    case 'fiestas-patrias':
      return inRange(monthDay, '07-20', '07-31')
    case 'verano':
      return inRange(monthDay, '01-07', '03-20')
    case 'aniversario': {
      const configured = settings.branding.seasonal?.anniversaryDate?.trim()
      return Boolean(configured) && configured === monthDay
    }
    case 'semana-santa': {
      const easter = easterSunday(year)
      return key >= addDaysKey(easter, -7) && key <= easter
    }
    default:
      return false
  }
}

export function isSeasonEnabled(settings: Settings, id: SeasonId): boolean {
  if (id === 'neutral') return true
  return Boolean(settings.branding.seasonal?.enabledSeasons?.includes(id))
}

export function resolveSeason(settings: Settings, now = new Date()): SeasonDefinition {
  const seasonal = settings.branding.seasonal
  if (!seasonal || seasonal.mode === 'off') return getSeason('neutral')

  if (seasonal.mode === 'manual') {
    const selected = getSeason(seasonal.manualSeasonId)
    return selected.id === 'neutral' || isSeasonEnabled(settings, selected.id) ? selected : getSeason('neutral')
  }

  const key = dateKey(now)
  const active = SEASONS.filter(
    (season) =>
      season.id !== 'neutral' &&
      season.id !== 'aniversario' &&
      isSeasonEnabled(settings, season.id) &&
      isActiveByDate(season.id, key, settings),
  ).sort((a, b) => b.priority - a.priority)

  const anniversary = getSeason('aniversario')
  if (isSeasonEnabled(settings, anniversary.id) && isActiveByDate('aniversario', key, settings)) {
    active.push(anniversary)
    active.sort((a, b) => b.priority - a.priority)
  }

  return active[0] || getSeason('neutral')
}

export function formatAnniversaryDate(value: string): string {
  if (!/^\d{2}-\d{2}$/.test(value)) return ''
  const [month, day] = value.split('-')
  return `${day}/${month}`
}
