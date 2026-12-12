import { cn, mixColor } from '../../lib/utils'
import { useSettings } from '../../providers/SettingsProvider'

const sizes = {
  xs: 'h-7 w-7 rounded-lg text-[13px]',
  sm: 'h-9 w-9 rounded-xl text-base',
  md: 'h-11 w-11 rounded-2xl text-lg',
  lg: 'h-14 w-14 rounded-2xl text-2xl',
  xl: 'h-20 w-20 rounded-[22px] text-3xl',
}

export function Logo({
  size = 'md',
  className,
  showName = false,
  nameClassName,
  subtitle,
}: {
  size?: keyof typeof sizes
  className?: string
  showName?: boolean
  nameClassName?: string
  subtitle?: string
}) {
  const { settings } = useSettings()
  const brand = settings.branding.brandColor
  const logo = settings.branding.logoDataUrl
  const monogram = (settings.branding.monogram || settings.business.name.charAt(0) || 'S').slice(0, 2).toUpperCase()

  const mark = logo ? (
    <div className={cn('flex shrink-0 items-center justify-center overflow-hidden bg-white', sizes[size], className)}>
      <img src={logo} alt={settings.business.name} className="h-full w-full object-contain p-0.5" />
    </div>
  ) : (
    <div
      className={cn('relative flex shrink-0 items-center justify-center overflow-hidden font-display font-extrabold text-white shadow-sm', sizes[size], className)}
      style={{ background: `linear-gradient(145deg, ${brand}, ${mixColor(brand, '#000000', 0.3)})` }}
      aria-hidden
    >
      <span className="relative z-10 tracking-tight">{monogram}</span>
      <span className="absolute inset-x-2 bottom-1 h-px bg-white/25" />
    </div>
  )

  if (!showName) return mark

  return (
    <div className={cn('flex min-w-0 items-center gap-2.5', className)}>
      {mark}
      <div className="min-w-0">
        <p className={cn('truncate font-display text-[15px] font-extrabold leading-tight text-ink', nameClassName)}>
          {settings.business.name}
        </p>
        <p className="truncate text-[11px] font-medium text-faint">
          {subtitle ?? settings.business.tagline ?? 'Servicio Técnico'}
        </p>
      </div>
    </div>
  )
}

export function Seal({ size = 'md', className }: { size?: 'sm' | 'md' | 'lg'; className?: string }) {
  const { settings } = useSettings()
  const seal = settings.branding.sealDataUrl
  const dim = size === 'sm' ? 'h-16 w-16 text-[6px]' : size === 'lg' ? 'h-32 w-32 text-[10px]' : 'h-24 w-24 text-[8px]'
  if (seal) {
    return (
      <div className={cn('overflow-hidden', dim, className)}>
        <img src={seal} alt="Sello del taller" className="h-full w-full object-contain" />
      </div>
    )
  }
  const brand = settings.branding.brandColor
  return (
    <div
      className={cn(
        'flex shrink-0 flex-col items-center justify-center rounded-full border-2 border-dashed p-2 text-center font-bold uppercase leading-tight',
        dim,
        className,
      )}
      style={{ borderColor: brand, color: brand }}
    >
      <span className="line-clamp-2">{settings.business.name}</span>
      <span className="mt-0.5 h-px w-8" style={{ background: brand }} />
      <span className="mt-0.5 opacity-80">RUC {settings.business.ruc}</span>
      <span className="mt-0.5 opacity-80">Servicio Técnico</span>
    </div>
  )
}
