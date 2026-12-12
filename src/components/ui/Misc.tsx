import {
  useEffect,
  useRef,
  useState,
  type ButtonHTMLAttributes,
  type ComponentType,
  type ReactNode,
} from 'react'
import { createPortal } from 'react-dom'
import { ChevronRight, Copy, EllipsisVertical, Wrench, ShieldCheck, type LucideIcon } from 'lucide-react'
import { cn, copyText } from '../../lib/utils'
import { ORDER_STATUS_META, SERVICE_META, type Tone } from '../../lib/constants'
import type { OrderStatus, ServiceType } from '../../lib/types'
import { useToast } from './Toast'

// ------------------------------------------------------------------
// Badges
// ------------------------------------------------------------------
const toneClasses: Record<Tone, string> = {
  neutral: 'bg-canvas text-muted border-line',
  info: 'bg-info-soft text-info border-transparent',
  warn: 'bg-warn-soft text-warn border-transparent',
  brand: 'bg-brand-soft text-brand border-transparent',
  success: 'bg-eg-soft text-eg border-transparent',
  danger: 'bg-danger-soft text-danger border-transparent',
  accent: 'bg-accent-soft text-accent border-transparent',
}

export function Badge({
  children,
  tone = 'neutral',
  className,
  dot,
  icon: Icon,
}: {
  children: ReactNode
  tone?: Tone
  className?: string
  dot?: boolean
  icon?: LucideIcon
}) {
  return (
    <span
      className={cn(
        'inline-flex items-center gap-1.5 rounded-full border px-2 py-0.5 text-[11.5px] font-semibold leading-5',
        toneClasses[tone],
        className,
      )}
    >
      {dot && <span className="h-1.5 w-1.5 rounded-full bg-current" />}
      {Icon && <Icon className="h-3 w-3" strokeWidth={2.4} />}
      {children}
    </span>
  )
}

export function StatusBadge({ status, size = 'md' }: { status: OrderStatus; size?: 'sm' | 'md' }) {
  const meta = ORDER_STATUS_META[status]
  return (
    <span
      className={cn(
        'inline-flex items-center gap-1.5 rounded-full border font-semibold',
        toneClasses[meta.tone],
        size === 'sm' ? 'px-2 py-0.5 text-[11px]' : 'px-2.5 py-1 text-[11.5px]',
      )}
    >
      <span className="h-1.5 w-1.5 rounded-full bg-current" />
      {meta.label}
    </span>
  )
}

export function ServiceChip({ type, compact = false }: { type: ServiceType; compact?: boolean }) {
  const meta = SERVICE_META[type]
  const Icon = type === 'EG' ? ShieldCheck : Wrench
  return (
    <span
      className={cn(
        'inline-flex items-center gap-1.5 rounded-full font-bold',
        type === 'EG' ? 'bg-eg-soft text-eg' : 'bg-fg-soft text-fg',
        compact ? 'px-2 py-0.5 text-[10.5px]' : 'px-2.5 py-1 text-[11px]',
      )}
    >
      <Icon className={compact ? 'h-3 w-3' : 'h-3.5 w-3.5'} strokeWidth={2.4} />
      {compact ? meta.shortLabel : meta.fullLabel}
    </span>
  )
}

// ------------------------------------------------------------------
// Cards
// ------------------------------------------------------------------
export function Card({ children, className, onClick }: { children: ReactNode; className?: string; onClick?: () => void }) {
  return (
    <div
      className={cn('card', onClick && 'cursor-pointer transition-shadow hover:shadow-pop', className)}
      onClick={onClick}
    >
      {children}
    </div>
  )
}

export function SectionCard({
  title,
  description,
  action,
  icon: Icon,
  children,
  className,
  bodyClassName,
  padded = true,
}: {
  title?: ReactNode
  description?: ReactNode
  action?: ReactNode
  icon?: LucideIcon
  children: ReactNode
  className?: string
  bodyClassName?: string
  padded?: boolean
}) {
  return (
    <section className={cn('card overflow-hidden', className)}>
      {(title || action) && (
        <div className="flex items-start justify-between gap-3 border-b border-line px-4 py-3.5 sm:px-5">
          <div className="flex min-w-0 items-start gap-2.5">
            {Icon && (
              <div className="mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-brand-soft text-brand">
                <Icon className="h-4 w-4" strokeWidth={2.1} />
              </div>
            )}
            <div className="min-w-0">
              {title && <h2 className="truncate text-[14.5px] font-bold text-ink">{title}</h2>}
              {description && <p className="mt-0.5 text-xs leading-relaxed text-muted">{description}</p>}
            </div>
          </div>
          {action && <div className="shrink-0">{action}</div>}
        </div>
      )}
      <div className={cn(padded && 'p-4 sm:p-5', bodyClassName)}>{children}</div>
    </section>
  )
}

// ------------------------------------------------------------------
// Page header
// ------------------------------------------------------------------
export function PageHeader({
  title,
  subtitle,
  actions,
  eyebrow,
  icon: Icon,
  onBack,
}: {
  title: ReactNode
  subtitle?: ReactNode
  actions?: ReactNode
  eyebrow?: ReactNode
  icon?: LucideIcon
  onBack?: () => void
}) {
  return (
    <div className="mb-5 flex flex-col gap-3 sm:mb-6 sm:flex-row sm:items-end sm:justify-between">
      <div className="flex min-w-0 items-start gap-3">
        {onBack && (
          <button
            type="button"
            onClick={onBack}
            aria-label="Volver"
            className="mt-1 flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-line bg-surface text-muted transition-colors hover:text-ink"
          >
            <ChevronRight className="h-4 w-4 rotate-180" />
          </button>
        )}
        {Icon && (
          <div className="mt-0.5 hidden h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-brand-soft text-brand sm:flex">
            <Icon className="h-5 w-5" strokeWidth={2} />
          </div>
        )}
        <div className="min-w-0">
          {eyebrow && (
            <p className="mb-0.5 text-[11px] font-bold uppercase tracking-[0.14em] text-faint">{eyebrow}</p>
          )}
          <h1 className="truncate text-[24px] font-extrabold leading-tight text-ink sm:text-[28px]">{title}</h1>
          {subtitle && <p className="mt-1 max-w-2xl text-[13.5px] leading-relaxed text-muted">{subtitle}</p>}
        </div>
      </div>
      {actions && <div className="flex shrink-0 flex-wrap items-center gap-2">{actions}</div>}
    </div>
  )
}

// ------------------------------------------------------------------
// Stat card
// ------------------------------------------------------------------
export function StatCard({
  label,
  value,
  icon: Icon,
  hint,
  tone = 'brand',
  trend,
  onClick,
  className,
}: {
  label: ReactNode
  value: ReactNode
  icon: LucideIcon
  hint?: ReactNode
  tone?: 'brand' | 'success' | 'info' | 'warn' | 'danger' | 'neutral'
  trend?: { value: number; label?: string }
  onClick?: () => void
  className?: string
}) {
  const iconTone: Record<string, string> = {
    brand: 'bg-brand-soft text-brand',
    success: 'bg-eg-soft text-eg',
    info: 'bg-fg-soft text-fg',
    warn: 'bg-warn-soft text-warn',
    danger: 'bg-danger-soft text-danger',
    neutral: 'bg-canvas text-muted',
  }
  return (
    <div
      className={cn(
        'card relative overflow-hidden p-4 sm:p-5',
        onClick && 'cursor-pointer transition-transform hover:-translate-y-0.5',
        className,
      )}
      onClick={onClick}
    >
      <div className="flex items-start justify-between gap-2">
        <p className="text-[12.5px] font-semibold text-muted">{label}</p>
        <div className={cn('flex h-9 w-9 items-center justify-center rounded-xl', iconTone[tone])}>
          <Icon className="h-[18px] w-[18px]" strokeWidth={2.1} />
        </div>
      </div>
      <p className="mt-2.5 font-display text-[26px] font-extrabold leading-none tracking-tight text-ink">{value}</p>
      <div className="mt-2 flex min-h-4 items-center gap-1.5 text-[11.5px]">
        {trend && (
          <span
            className={cn(
              'inline-flex items-center gap-1 rounded-full px-1.5 py-0.5 font-semibold',
              trend.value >= 0 ? 'bg-eg-soft text-eg' : 'bg-danger-soft text-danger',
            )}
          >
            {trend.value >= 0 ? '+' : ''}
            {trend.value}%
          </span>
        )}
        {hint && <span className="truncate text-faint">{hint}</span>}
      </div>
    </div>
  )
}

// ------------------------------------------------------------------
// Empty / avatar / progress / skeleton
// ------------------------------------------------------------------
export function EmptyState({
  icon: Icon,
  title,
  description,
  action,
  className,
  compact,
}: {
  icon: LucideIcon
  title: string
  description?: string
  action?: ReactNode
  className?: string
  compact?: boolean
}) {
  return (
    <div className={cn('flex flex-col items-center justify-center px-6 text-center', compact ? 'py-8' : 'py-14', className)}>
      <div className="flex h-14 w-14 items-center justify-center rounded-2xl border border-line bg-canvas text-faint">
        <Icon className="h-6 w-6" strokeWidth={1.8} />
      </div>
      <h3 className="mt-3.5 text-[15px] font-bold text-ink">{title}</h3>
      {description && <p className="mt-1 max-w-sm text-[13px] leading-relaxed text-muted">{description}</p>}
      {action && <div className="mt-4">{action}</div>}
    </div>
  )
}

const avatarPalette = [
  'bg-[#e0e7ff] text-[#3730a3]',
  'bg-[#d1fae5] text-[#065f46]',
  'bg-[#fef3c7] text-[#92400e]',
  'bg-[#dbeafe] text-[#1e40af]',
  'bg-[#fae8ff] text-[#86198f]',
  'bg-[#ffe4e6] text-[#9f1239]',
]

export function Avatar({ name, size = 'md', className }: { name: string; size?: 'sm' | 'md' | 'lg'; className?: string }) {
  const initials =
    (name || '?')
      .trim()
      .split(/\s+/)
      .slice(0, 2)
      .map((p) => p[0] || '')
      .join('')
      .toUpperCase() || '?'
  let hash = 0
  for (const ch of name || '') hash = (hash + ch.charCodeAt(0)) % avatarPalette.length
  return (
    <div
      className={cn(
        'flex shrink-0 items-center justify-center rounded-full font-bold',
        avatarPalette[hash],
        size === 'sm' ? 'h-8 w-8 text-[11px]' : size === 'lg' ? 'h-12 w-12 text-sm' : 'h-10 w-10 text-[12.5px]',
        className,
      )}
    >
      {initials}
    </div>
  )
}

export function ProgressBar({
  value,
  tone = 'brand',
  className,
}: {
  value: number
  tone?: 'brand' | 'eg' | 'fg' | 'danger' | 'warn'
  className?: string
}) {
  const color =
    tone === 'eg'
      ? 'bg-eg'
      : tone === 'fg'
        ? 'bg-fg'
        : tone === 'danger'
          ? 'bg-danger'
          : tone === 'warn'
            ? 'bg-warn'
            : 'bg-brand'
  return (
    <div className={cn('h-1.5 w-full overflow-hidden rounded-full bg-line', className)}>
      <div className={cn('h-full rounded-full transition-all', color)} style={{ width: `${Math.min(100, Math.max(0, value))}%` }} />
    </div>
  )
}

export function Skeleton({ className }: { className?: string }) {
  return <div className={cn('animate-pulse rounded-lg bg-line/70', className)} />
}

// ------------------------------------------------------------------
// Tabs
// ------------------------------------------------------------------
export interface TabItem<T extends string = string> {
  value: T
  label: ReactNode
  count?: number
  icon?: LucideIcon
}

export function Tabs<T extends string>({
  value,
  onChange,
  items,
  className,
}: {
  value: T
  onChange: (value: T) => void
  items: TabItem<T>[]
  className?: string
}) {
  return (
    <div className={cn('no-scrollbar -mb-px flex gap-1 overflow-x-auto border-b border-line', className)}>
      {items.map((item) => {
        const active = item.value === value
        const Icon = item.icon
        return (
          <button
            key={item.value}
            type="button"
            onClick={() => onChange(item.value)}
            className={cn(
              'relative inline-flex shrink-0 items-center gap-1.5 border-b-2 px-3 py-2.5 text-[13px] font-semibold transition-colors',
              active ? 'border-brand text-ink' : 'border-transparent text-muted hover:text-ink',
            )}
          >
            {Icon && <Icon className="h-4 w-4" strokeWidth={2} />}
            {item.label}
            {typeof item.count === 'number' && (
              <span
                className={cn(
                  'rounded-full px-1.5 py-0.5 text-[10.5px] font-bold tabular-nums',
                  active ? 'bg-brand-soft text-brand' : 'bg-canvas text-faint',
                )}
              >
                {item.count}
              </span>
            )}
          </button>
        )
      })}
    </div>
  )
}

// ------------------------------------------------------------------
// Menu
// ------------------------------------------------------------------
export interface MenuItem {
  label: string
  icon?: LucideIcon
  onClick: () => void
  danger?: boolean
  disabled?: boolean
  separator?: boolean
}

export function Menu({
  items,
  trigger,
  align = 'end',
  label = 'Acciones',
}: {
  items: MenuItem[]
  trigger?: ReactNode
  align?: 'start' | 'end'
  label?: string
}) {
  const [open, setOpen] = useState(false)
  const [pos, setPos] = useState({ top: 0, left: 0 })
  const anchorRef = useRef<HTMLSpanElement>(null)
  const menuRef = useRef<HTMLDivElement>(null)

  useEffect(() => {
    if (!open) return
    const onDown = (e: MouseEvent) => {
      if (menuRef.current?.contains(e.target as Node) || anchorRef.current?.contains(e.target as Node)) return
      setOpen(false)
    }
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && setOpen(false)
    document.addEventListener('mousedown', onDown)
    document.addEventListener('keydown', onKey)
    const onScroll = () => setOpen(false)
    window.addEventListener('scroll', onScroll, true)
    window.addEventListener('resize', onScroll)
    return () => {
      document.removeEventListener('mousedown', onDown)
      document.removeEventListener('keydown', onKey)
      window.removeEventListener('scroll', onScroll, true)
      window.removeEventListener('resize', onScroll)
    }
  }, [open])

  const toggle = () => {
    const rect = anchorRef.current?.getBoundingClientRect()
    if (rect) {
      const width = 210
      let left = align === 'end' ? rect.right - width : rect.left
      left = Math.max(8, Math.min(left, window.innerWidth - width - 8))
      const top = Math.min(rect.bottom + 6, window.innerHeight - 8 - Math.min(items.length * 40 + 16, 380))
      setPos({ top, left })
    }
    setOpen((v) => !v)
  }

  return (
    <>
      <span ref={anchorRef} className="inline-flex" onClick={toggle}>
        {trigger ?? (
          <button
            type="button"
            aria-label={label}
            className="flex h-8 w-8 items-center justify-center rounded-lg text-muted transition-colors hover:bg-canvas hover:text-ink"
          >
            <EllipsisVertical className="h-4 w-4" />
          </button>
        )}
      </span>
      {open &&
        createPortal(
          <div
            ref={menuRef}
            style={{ top: pos.top, left: pos.left }}
            className="anim-pop fixed z-[120] w-[210px] overflow-hidden rounded-xl border border-line bg-surface p-1 shadow-pop"
          >
            {items.map((item) =>
              item.separator ? (
                <div key={item.label} className="my-1 border-t border-line" />
              ) : (
                <button
                  key={item.label}
                  type="button"
                  disabled={item.disabled}
                  onClick={() => {
                    setOpen(false)
                    item.onClick()
                  }}
                  className={cn(
                    'flex w-full items-center gap-2.5 rounded-lg px-2.5 py-2 text-left text-[13px] font-medium transition-colors disabled:opacity-40',
                    item.danger ? 'text-danger hover:bg-danger-soft' : 'text-ink hover:bg-canvas',
                  )}
                >
                  {item.icon && <item.icon className="h-4 w-4 shrink-0" strokeWidth={2} />}
                  {item.label}
                </button>
              ),
            )}
          </div>,
          document.body,
        )}
    </>
  )
}

// ------------------------------------------------------------------
// Copy button / info row
// ------------------------------------------------------------------
export function CopyButton({ value, label = 'Copiar' }: { value: string; label?: string }) {
  const toast = useToast()
  return (
    <button
      type="button"
      onClick={async () => {
        const ok = await copyText(value)
        if (ok) toast.success('Copiado al portapapeles')
        else toast.error('No se pudo copiar')
      }}
      aria-label={label}
      title={label}
      className="inline-flex h-7 w-7 items-center justify-center rounded-lg text-faint transition-colors hover:bg-canvas hover:text-ink"
    >
      <Copy className="h-3.5 w-3.5" />
    </button>
  )
}

export function InfoRow({ label, value, mono }: { label: ReactNode; value: ReactNode; mono?: boolean }) {
  return (
    <div className="flex items-baseline justify-between gap-3 py-1.5">
      <span className="text-[12.5px] text-muted">{label}</span>
      <span className={cn('text-right text-[13px] font-semibold text-ink', mono && 'num')}>{value}</span>
    </div>
  )
}

export function Divider({ className }: { className?: string }) {
  return <div className={cn('border-t border-line', className)} />
}
