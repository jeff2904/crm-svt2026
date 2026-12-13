import { useEffect, type ReactNode } from 'react'
import { ChartNoAxesColumn, ShieldCheck, WifiOff, Wrench } from 'lucide-react'
import { useSettings } from '../../providers/SettingsProvider'
import { useSeasonalTheme } from '../../providers/SeasonalThemeProvider'
import { Logo } from '../brand/Logo'
import { SeasonChip, SeasonOrnament } from '../season/SeasonOrnament'

export function AuthSplash() {
  return (
    <div className="flex min-h-dvh flex-col items-center justify-center gap-4 bg-canvas">
      <Logo size="xl" className="animate-pulse" />
      <p className="text-[12.5px] font-medium text-muted">Preparando el acceso seguro…</p>
    </div>
  )
}

export function AuthLayout({
  title,
  subtitle,
  children,
  badge = 'Acceso privado',
}: {
  title: string
  subtitle: string
  children: ReactNode
  badge?: string
}) {
  const { settings } = useSettings()
  const { season } = useSeasonalTheme()
  const brand = settings.branding.brandColor || '#4f46e5'
  const year = new Date().getFullYear()

  useEffect(() => {
    document.title = `${title} — ${settings.business.name}`
    return () => {
      document.title = `${settings.business.name} — Gestión de Taller`
    }
  }, [title, settings.business.name])

  return (
    <div className="min-h-dvh bg-canvas text-ink lg:grid lg:grid-cols-[1.05fr_1fr]">
      <aside
        className="relative hidden min-h-dvh flex-col overflow-hidden p-10 lg:flex xl:p-14"
        style={{
          backgroundColor: '#070b15',
          backgroundImage: `radial-gradient(70% 55% at 12% 8%, ${brand}55 0%, transparent 60%), radial-gradient(60% 50% at 95% 90%, #2563eb33 0%, transparent 65%)`,
        }}
      >
        <div
          className="pointer-events-none absolute inset-0 opacity-[0.16]"
          style={{
            backgroundImage:
              'linear-gradient(rgba(255,255,255,.18) 1px, transparent 1px), linear-gradient(90deg, rgba(255,255,255,.18) 1px, transparent 1px)',
            backgroundSize: '44px 44px',
            maskImage: 'radial-gradient(75% 60% at 50% 40%, #000 20%, transparent 100%)',
          }}
        />

        <SeasonOrnament
          season={season}
          className="absolute -bottom-16 -right-10 h-72 w-72 text-season opacity-[0.13]"
        />

        <div className="relative z-10 flex items-center gap-3">
          <Logo size="md" />
          <div className="min-w-0">
            <p className="truncate font-display text-[16px] font-extrabold text-white">{settings.business.name}</p>
            <p className="truncate text-[11.5px] text-white/55">{settings.business.tagline}</p>
          </div>
        </div>

        <div className="relative z-10 my-auto max-w-[430px] py-12">
          <div className="flex flex-wrap items-center gap-2">
            <span className="inline-flex items-center gap-1.5 rounded-full border border-white/15 bg-white/[0.06] px-3 py-1 text-[10.5px] font-bold uppercase tracking-[0.16em] text-white/70">
              <ShieldCheck className="h-3.5 w-3.5" /> {badge}
            </span>
            <SeasonChip season={season} dark />
          </div>
          <h1 className="mt-5 font-display text-[38px] font-extrabold leading-[1.05] tracking-tight text-white xl:text-[44px]">
            Tu taller,
            <br />
            bajo control.
          </h1>
          <p className="mt-4 max-w-sm text-[13.5px] leading-relaxed text-white/60">
            Recepción, órdenes, caja y reportes en un solo lugar. Funciona sin internet y sincroniza cuando lo necesitas.
          </p>

          <div className="mt-8 space-y-3">
            {[
              { icon: WifiOff, title: 'Offline-first', text: 'Tus datos viven en el dispositivo, no dependen de la nube.' },
              { icon: Wrench, title: 'Historial técnico', text: 'Fallas, reparaciones y repuestos de cada equipo.' },
              { icon: ChartNoAxesColumn, title: 'Control real', text: 'Caja, inventario y estado de resultados al día.' },
            ].map((item) => {
              const Icon = item.icon
              return (
                <div key={item.title} className="flex items-start gap-3">
                  <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-white/10 bg-white/[0.06] text-white/80">
                    <Icon className="h-4 w-4" />
                  </div>
                  <div>
                    <p className="text-[12px] font-bold text-white/90">{item.title}</p>
                    <p className="text-[11.5px] leading-relaxed text-white/45">{item.text}</p>
                  </div>
                </div>
              )
            })}
          </div>
        </div>

        <div className="relative z-10 flex items-end justify-between gap-4 border-t border-white/10 pt-4 text-[10.5px] text-white/40">
          <span>
            {settings.business.name} · RUC {settings.business.ruc}
          </span>
          <span className="font-mono">v1.0 · {year}</span>
        </div>
      </aside>

      <main className="flex min-h-dvh flex-col">
        <header className="flex items-center justify-between gap-3 px-5 py-5 sm:px-8">
          <div className="lg:hidden">
            <Logo size="sm" showName subtitle={settings.business.tagline} />
          </div>
          <span className="ml-auto inline-flex items-center gap-1.5 rounded-full border border-line bg-surface px-2.5 py-1 text-[10.5px] font-semibold text-muted">
            <WifiOff className="h-3 w-3 text-eg" /> Funciona sin internet
          </span>
          <SeasonChip season={season} className="hidden sm:inline-flex" />
        </header>

        <div className="flex flex-1 items-center justify-center px-5 pb-10 sm:px-8">
          <div className="w-full max-w-[410px]">
            <p className="text-[10.5px] font-bold uppercase tracking-[0.18em] text-brand">{badge}</p>
            <h2 className="mt-2 font-display text-[27px] font-extrabold leading-tight tracking-tight text-ink">{title}</h2>
            <p className="mt-1.5 text-[12.5px] leading-relaxed text-muted">{subtitle}</p>
            <div className="mt-6">{children}</div>
          </div>
        </div>

        <footer className="px-5 pb-5 text-center text-[10.5px] leading-relaxed text-faint">
          © {year} {settings.business.name} · Datos guardados en este dispositivo
        </footer>
      </main>
    </div>
  )
}
