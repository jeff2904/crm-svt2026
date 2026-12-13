import { useId } from 'react'
import { Church, Flag, Gift, PartyPopper, Sparkles, Sun } from 'lucide-react'
import type { SeasonDefinition } from '../../lib/seasons'
import { cn } from '../../lib/utils'

function SeasonIcon({ season, className }: { season: SeasonDefinition; className?: string }) {
  const iconClass = cn('h-3.5 w-3.5', className)
  switch (season.chipIcon) {
    case 'gift':
      return <Gift className={iconClass} aria-hidden="true" />
    case 'sparkles':
      return <Sparkles className={iconClass} aria-hidden="true" />
    case 'flag':
      return <Flag className={iconClass} aria-hidden="true" />
    case 'church':
      return <Church className={iconClass} aria-hidden="true" />
    case 'party':
      return <PartyPopper className={iconClass} aria-hidden="true" />
    case 'sun':
      return <Sun className={iconClass} aria-hidden="true" />
    default:
      return null
  }
}

function ChristmasOrnament({ className }: { className?: string }) {
  const rawId = useId()
  const uid = rawId.replace(/[^a-zA-Z0-9_-]/g, '')
  const ballId = `svt-ball-${uid}`
  const goldId = `svt-gold-${uid}`

  return (
    <svg
      viewBox="0 0 180 220"
      className={cn('h-full w-full', className)}
      fill="none"
      aria-hidden="true"
      focusable="false"
    >
      <defs>
        <radialGradient id={ballId} cx="35%" cy="28%" r="72%">
          <stop offset="0" style={{ stopColor: 'var(--season-accent)', stopOpacity: 0.95 }} />
          <stop offset="0.52" style={{ stopColor: 'var(--season-accent)', stopOpacity: 0.78 }} />
          <stop offset="1" style={{ stopColor: 'var(--season-accent)', stopOpacity: 0.4 }} />
        </radialGradient>
        <linearGradient id={goldId} x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" style={{ stopColor: 'var(--season-decor)', stopOpacity: 0.95 }} />
          <stop offset="0.55" style={{ stopColor: 'var(--season-decor)', stopOpacity: 0.75 }} />
          <stop offset="1" style={{ stopColor: 'var(--season-accent)', stopOpacity: 0.65 }} />
        </linearGradient>
      </defs>
      <path d="M90 12v18" stroke={`url(#${goldId})`} strokeWidth="5" strokeLinecap="round" />
      <rect x="68" y="28" width="44" height="15" rx="5" fill={`url(#${goldId})`} />
      <circle cx="90" cy="122" r="68" fill={`url(#${ballId})`} stroke={`url(#${goldId})`} strokeWidth="4" />
      <path
        d="M70 60c8 5 12 11 15 20M110 60c-8 5-12 11-15 20"
        stroke="var(--season-decor)"
        strokeWidth="3"
        strokeLinecap="round"
        opacity="0.85"
      />
      <path
        d="M90 88l8 22 23 8-23 8-8 22-8-22-23-8 23-8 8-22z"
        fill={`url(#${goldId})`}
        opacity="0.95"
      />
      <circle cx="58" cy="150" r="5" fill="var(--season-decor)" opacity="0.9" />
      <circle cx="123" cy="158" r="4" fill="var(--season-decor)" opacity="0.8" />
      <path
        d="M42 36l4 10 10 4-10 4-4 10-4-10-10-4 10-4 4-10z"
        fill="var(--season-decor)"
        opacity="0.6"
      />
    </svg>
  )
}

export function SeasonOrnament({
  season,
  className,
  compact = false,
}: {
  season: SeasonDefinition
  className?: string
  compact?: boolean
}) {
  if (season.ornament === 'none') return null
  if (season.ornament === 'christmas' && !compact) {
    return (
      <div className={cn('svt-season-ornament pointer-events-none select-none', className)} aria-hidden="true">
        <ChristmasOrnament />
      </div>
    )
  }
  const Icon = season.chipIcon === 'gift' ? Gift : season.chipIcon === 'sparkles'
    ? Sparkles
    : season.chipIcon === 'flag'
      ? Flag
      : season.chipIcon === 'church'
        ? Church
        : season.chipIcon === 'party'
          ? PartyPopper
          : Sun
  return (
    <div className={cn('svt-season-ornament pointer-events-none select-none', className)} aria-hidden="true">
      <Icon className="h-full w-full" strokeWidth={1.25} />
    </div>
  )
}

export function SeasonChip({
  season,
  dark = false,
  className,
}: {
  season: SeasonDefinition
  dark?: boolean
  className?: string
}) {
  if (season.id === 'neutral') return null
  return (
    <span
      className={cn(
        'inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-[10.5px] font-bold',
        'svt-season-chip',
        dark
          ? 'border-white/15 bg-white/[0.07] text-white/70'
          : 'border-season/25 bg-season-soft text-season',
        className,
      )}
    >
      <SeasonIcon season={season} />
      {season.name}
    </span>
  )
}
