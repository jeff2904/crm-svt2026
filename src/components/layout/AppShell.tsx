import { useEffect, useMemo, useState } from 'react'
import { Link, NavLink, Outlet, useLocation, useNavigate } from 'react-router-dom'
import { useLiveQuery } from 'dexie-react-hooks'
import {
  Bell,
  Boxes,
  ChartNoAxesColumn,
  ChevronRight,
  ClipboardList,
  Cloud,
  CloudOff,
  Download,
  FileText,
  LayoutDashboard,
  Landmark,
  LockKeyhole,
  LogOut,
  Menu as MenuIcon,
  Monitor,
  Moon,
  PackagePlus,
  RefreshCw,
  Search,
  Settings,
  ShoppingCart,
  Sun,
  Users,
  WifiOff,
  type LucideIcon,
} from 'lucide-react'
import { db } from '../../lib/db'
import { activeRows } from '../../lib/db'
import { cn, isStandalone } from '../../lib/utils'
import { APP_NAV, ORDER_STATUS_META } from '../../lib/constants'
import { useSettings } from '../../providers/SettingsProvider'
import { useSync } from '../../providers/SyncProvider'
import { useAuth } from '../../providers/AuthProvider'
import { Logo } from '../brand/Logo'
import { Button, IconButton } from '../ui/Button'
import { Badge } from '../ui/Misc'
import { Modal } from '../ui/Modal'

const NAV_ICONS: Record<string, LucideIcon> = {
  'layout-dashboard': LayoutDashboard,
  'package-plus': PackagePlus,
  'clipboard-list': ClipboardList,
  'file-text': FileText,
  users: Users,
  'shopping-cart': ShoppingCart,
  boxes: Boxes,
  landmark: Landmark,
  'chart-no-axes-column': ChartNoAxesColumn,
  settings: Settings,
}

const ROUTE_LABELS: Record<string, string> = {
  '': 'Panel',
  recepcion: 'Recepción',
  ordenes: 'Órdenes',
  informes: 'Informes',
  clientes: 'Clientes',
  ventas: 'Ventas',
  inventario: 'Inventario',
  caja: 'Caja',
  reportes: 'Reportes',
  ajustes: 'Ajustes',
  e: 'Equipo',
  s: 'Seguimiento',
}

function ThemeToggle() {
  const { settings, update } = useSettings()
  const mode = settings.branding.theme
  const next = mode === 'auto' ? 'light' : mode === 'light' ? 'dark' : 'auto'
  const Icon = mode === 'auto' ? Monitor : mode === 'dark' ? Moon : Sun
  const label = mode === 'auto' ? 'Automático (sistema)' : mode === 'dark' ? 'Oscuro' : 'Claro'
  return (
    <IconButton
      icon={Icon}
      label={`Tema: ${label}. Cambiar a ${next === 'auto' ? 'automático' : next === 'dark' ? 'oscuro' : 'claro'}`}
      onClick={() => void update((draft) => (draft.branding.theme = next))}
    />
  )
}

function SyncBadge() {
  const sync = useSync()
  const map = {
    disabled: { icon: CloudOff, label: 'Solo local', tone: 'text-faint' },
    idle: { icon: Cloud, label: 'Nube al día', tone: 'text-eg' },
    syncing: { icon: RefreshCw, label: 'Sincronizando', tone: 'text-info animate-spin' },
    error: { icon: CloudOff, label: 'Error de sync', tone: 'text-danger' },
    offline: { icon: WifiOff, label: 'Sin conexión', tone: 'text-warn' },
    needs_login: { icon: CloudOff, label: 'Inicia sesión', tone: 'text-warn' },
  } as const
  const meta = map[sync.status]
  const Icon = meta.icon
  return (
    <Link
      to="/ajustes"
      title={sync.error || meta.label}
      className="flex h-9 items-center gap-1.5 rounded-xl border border-line bg-surface px-2.5 text-[11.5px] font-semibold text-muted transition-colors hover:text-ink"
    >
      <Icon className={cn('h-4 w-4', meta.tone)} />
      <span className="hidden xl:inline">{meta.label}</span>
    </Link>
  )
}

function useOnline() {
  const [online, setOnline] = useState(() => (typeof navigator === 'undefined' ? true : navigator.onLine))
  useEffect(() => {
    const up = () => setOnline(true)
    const down = () => setOnline(false)
    window.addEventListener('online', up)
    window.addEventListener('offline', down)
    return () => {
      window.removeEventListener('online', up)
      window.removeEventListener('offline', down)
    }
  }, [])
  return online
}

function InstallPromptButton({ className }: { className?: string }) {
  const [prompt, setPrompt] = useState<{ prompt: () => Promise<void> } | null>(null)
  const [installed, setInstalled] = useState(isStandalone())
  useEffect(() => {
    const handler = (event: Event) => {
      event.preventDefault()
      setPrompt(event as unknown as { prompt: () => Promise<void> })
    }
    window.addEventListener('beforeinstallprompt', handler)
    const onInstalled = () => {
      setInstalled(true)
      setPrompt(null)
    }
    window.addEventListener('appinstalled', onInstalled)
    return () => {
      window.removeEventListener('beforeinstallprompt', handler)
      window.removeEventListener('appinstalled', onInstalled)
    }
  }, [])
  if (installed || !prompt) return null
  return (
    <button
      type="button"
      onClick={async () => {
        await prompt.prompt()
        setPrompt(null)
      }}
      className={cn(
        'flex w-full items-center gap-2 rounded-xl border border-line bg-surface px-3 py-2 text-left text-[12.5px] font-semibold text-muted hover:text-ink',
        className,
      )}
    >
      <Download className="h-4 w-4" />
      Instalar en este dispositivo
    </button>
  )
}

export function AppShell() {
  const { settings } = useSettings()
  const { account, lock, signOut, role } = useAuth()
  const isAdmin = role === 'admin'
  const location = useLocation()
  const navigate = useNavigate()
  const online = useOnline()
  const [moreOpen, setMoreOpen] = useState(false)

  const logout = () => {
    setMoreOpen(false)
    signOut()
    navigate('/login', { replace: true })
  }
  const accountName = account?.name || 'Administrador'
  const accountSubtitle = account?.email?.endsWith('@taller.local') ? 'Dispositivo vinculado' : account?.email || ''
  const initials = accountName
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((part) => part[0]?.toUpperCase())
    .join('')

  const counts = useLiveQuery(async () => {
    const orders = activeRows(await db.orders.toArray())
    const active = orders.filter(
      (o) => o.status !== 'entregado' && o.status !== 'no_reparado' && o.status !== 'cancelado' && o.status !== 'garantia_rechazada',
    )
    return {
      active: active.length,
      ready: active.filter((o) => o.status === 'listo').length,
      alerts: active.filter((o) => {
        const days = Math.floor((Date.now() - new Date(o.createdAt).getTime()) / 86_400_000)
        return days >= settings.operation.abandonmentDays
      }).length,
    }
  }, [settings.operation.abandonmentDays])

  const section = useMemo(() => {
    const part = location.pathname.split('/').filter(Boolean)[0] || ''
    return ROUTE_LABELS[part] || 'Panel'
  }, [location.pathname])

  useEffect(() => {
    window.scrollTo({ top: 0, behavior: 'instant' as ScrollBehavior })
  }, [location.pathname])

  useEffect(() => {
    setMoreOpen(false)
  }, [location.pathname])

  const navItems = useMemo(
    () =>
      APP_NAV.filter((item) => isAdmin || !['/ventas', '/inventario', '/caja', '/reportes', '/ajustes'].includes(item.to)).map((item) => {
        return { ...item, Icon: NAV_ICONS[item.icon] ?? Search }
      }),
    [isAdmin],
  )

  const today = new Intl.DateTimeFormat('es-PE', {
    weekday: 'long',
    day: 'numeric',
    month: 'long',
    timeZone: 'America/Lima',
  }).format(new Date())
  const todayLabel = today.charAt(0).toLocaleUpperCase('es-PE') + today.slice(1)

  return (
    <div className="min-h-dvh bg-canvas">
      {/* Sidebar desktop */}
      <aside className="fixed inset-y-0 left-0 z-40 hidden w-[264px] flex-col border-r border-line bg-surface lg:flex">
        <div className="flex h-[72px] items-center px-5">
          <Link to="/" className="flex min-w-0 items-center gap-2.5">
            <Logo size="md" />
            <div className="min-w-0">
              <p className="truncate font-display text-[14.5px] font-extrabold leading-tight text-ink">
                {settings.business.name}
              </p>
              <p className="truncate text-[10.5px] font-medium text-faint">{settings.business.tagline}</p>
            </div>
          </Link>
        </div>

        <nav className="flex-1 overflow-y-auto px-3 pb-4">
          <p className="px-2 pb-2 pt-1 text-[10.5px] font-bold uppercase tracking-[0.14em] text-faint">Operación</p>
          <div className="space-y-1">
            {navItems.map((item) => {
              const Icon = item.Icon
              return (
                <NavLink
                  key={item.to}
                  to={item.to}
                  end={item.end}
                  className={({ isActive }) =>
                    cn(
                      'group flex h-10 items-center gap-2.5 rounded-xl px-2.5 text-[13px] font-semibold transition-colors',
                      isActive ? 'bg-brand-soft text-brand' : 'text-muted hover:bg-canvas hover:text-ink',
                    )
                  }
                >
                  {({ isActive }) => (
                    <>
                      <Icon className="h-[18px] w-[18px]" strokeWidth={isActive ? 2.4 : 2} />
                      <span className="flex-1">{item.label}</span>
                      {item.to === '/ordenes' && counts?.active ? (
                        <span className="rounded-full bg-canvas px-1.5 py-0.5 text-[10px] font-bold tabular-nums text-muted">
                          {counts.active}
                        </span>
                      ) : null}
                    </>
                  )}
                </NavLink>
              )
            })}
          </div>

          {isAdmin && (
            <div className="mt-5 rounded-2xl border border-line bg-canvas p-3">
              <div className="flex items-center gap-2 text-[11.5px] font-bold text-ink">
                <span className={cn('flex h-2 w-2 rounded-full', online ? 'bg-eg' : 'bg-warn')} />
                {online ? 'Trabajando local + nube' : 'Modo sin conexión'}
              </div>
              <p className="mt-1 text-[11px] leading-relaxed text-muted">
                Todos los datos se guardan en este dispositivo. La nube es un espejo opcional.
              </p>
              <Link
                to="/ajustes"
                className="mt-2 inline-flex items-center gap-1 text-[11.5px] font-semibold text-brand hover:underline"
              >
                Configurar sincronización <ChevronRight className="h-3 w-3" />
              </Link>
            </div>
          )}

          <div className="mt-3">
            <InstallPromptButton />
          </div>
        </nav>

        <div className="border-t border-line p-3">
          <div className="flex items-center gap-2 rounded-xl px-1 py-1">
            <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-brand-soft text-[11px] font-extrabold text-brand">
              {initials || 'A'}
            </div>
            <div className="min-w-0 flex-1">
              <p className="truncate text-[11.5px] font-semibold text-ink">{accountName}</p>
              <p className="truncate text-[10px] text-faint">{accountSubtitle}</p>
            </div>
            <IconButton icon={LockKeyhole} label="Bloquear sesión" size="sm" onClick={lock} />
            <IconButton icon={LogOut} label="Cerrar sesión" size="sm" onClick={logout} />
          </div>
          <p className="mt-1.5 px-1 text-[10px] text-faint">SERVITEC · v1.0 · Offline-first</p>
        </div>
      </aside>

      {/* Main */}
      <div className="lg:pl-[264px]">
        <header className="sticky top-0 z-30 border-b border-line bg-surface/85 backdrop-blur-xl">
          <div className="mx-auto flex h-[64px] w-full max-w-[1280px] items-center gap-3 px-4 sm:px-6 lg:h-[72px] lg:px-8">
            <Link to="/" className="flex items-center gap-2 lg:hidden">
              <Logo size="sm" />
              <span className="max-w-[150px] truncate font-display text-[13.5px] font-extrabold text-ink">
                {settings.business.name}
              </span>
            </Link>

            <div className="hidden min-w-0 items-center gap-2 lg:flex">
              <span className="text-[12px] font-medium text-faint">{section}</span>
              <ChevronRight className="h-3.5 w-3.5 text-faint" />
              <span className="truncate text-[12px] font-semibold text-ink">{todayLabel}</span>
            </div>

            <div className="ml-auto flex items-center gap-1.5 sm:gap-2">
              {!online && (
                <Badge tone="warn" icon={WifiOff} className="hidden sm:inline-flex">
                  Sin conexión
                </Badge>
              )}
              <Link
                to="/ordenes?tab=listo"
                className="relative hidden h-9 w-9 items-center justify-center rounded-xl border border-line bg-surface text-muted transition-colors hover:text-ink sm:flex"
                title="Órdenes listas para entregar"
              >
                <Bell className="h-[18px] w-[18px]" />
                {Boolean(counts?.ready) && (
                  <span className="absolute -right-1 -top-1 flex h-4 min-w-4 items-center justify-center rounded-full bg-danger px-1 text-[9px] font-bold text-white">
                    {counts?.ready}
                  </span>
                )}
              </Link>
              {isAdmin && <SyncBadge />}
              <ThemeToggle />
              <button
                type="button"
                onClick={() => setMoreOpen(true)}
                aria-label="Abrir menú"
                className="flex h-9 w-9 items-center justify-center rounded-xl border border-line bg-surface text-muted lg:hidden"
              >
                <MenuIcon className="h-[18px] w-[18px]" />
              </button>
              <Link
                to="/recepcion"
                className="ml-1 hidden h-9 items-center gap-1.5 rounded-xl bg-brand px-3 text-[12.5px] font-semibold text-brand-ink shadow-sm transition-all hover:brightness-105 sm:inline-flex"
              >
                <PackagePlus className="h-4 w-4" />
                Nueva recepción
              </Link>
            </div>
          </div>
          {!online && (
            <div className="border-t border-warn/20 bg-warn-soft px-4 py-1.5 text-center text-[11.5px] font-semibold text-warn sm:hidden">
              Sin conexión · trabajando con datos locales
            </div>
          )}
        </header>

        <main className="mx-auto w-full max-w-[1280px] px-4 pb-28 pt-5 sm:px-6 sm:pt-6 lg:px-8 lg:pb-12 lg:pt-7">
          <Outlet />
        </main>
      </div>

      {/* Bottom nav mobile */}
      <nav className="fixed inset-x-0 bottom-0 z-40 border-t border-line bg-surface/95 pb-safe backdrop-blur-xl lg:hidden">
        <div className="grid grid-cols-5 items-end px-1 pt-1">
          <NavLink to="/" end className={({ isActive }) => cn('flex flex-col items-center gap-0.5 rounded-lg py-1.5 text-[10px] font-semibold', isActive ? 'text-brand' : 'text-faint')}>
            <LayoutDashboard className="h-[21px] w-[21px]" strokeWidth={2} />
            Panel
          </NavLink>
          <NavLink to="/ordenes" className={({ isActive }) => cn('flex flex-col items-center gap-0.5 rounded-lg py-1.5 text-[10px] font-semibold', isActive ? 'text-brand' : 'text-faint')}>
            <ClipboardList className="h-[21px] w-[21px]" strokeWidth={2} />
            Órdenes
          </NavLink>
          <div className="flex justify-center">
            <Link
              to="/recepcion"
              className="pulse-ring -mt-6 flex h-[54px] w-[54px] items-center justify-center rounded-2xl border-4 border-canvas bg-brand text-brand-ink shadow-lg"
              aria-label="Nueva recepción"
            >
              <PackagePlus className="h-6 w-6" strokeWidth={2.2} />
            </Link>
          </div>
          <NavLink to={isAdmin ? '/ventas' : '/informes'} className={({ isActive }) => cn('flex flex-col items-center gap-0.5 rounded-lg py-1.5 text-[10px] font-semibold', isActive ? 'text-brand' : 'text-faint')}>
            {isAdmin ? <ShoppingCart className="h-[21px] w-[21px]" strokeWidth={2} /> : <FileText className="h-[21px] w-[21px]" strokeWidth={2} />}
            {isAdmin ? 'Ventas' : 'Informes'}
          </NavLink>
          <button
            type="button"
            onClick={() => setMoreOpen(true)}
            className="flex flex-col items-center gap-0.5 rounded-lg py-1.5 text-[10px] font-semibold text-faint"
          >
            <MenuIcon className="h-[21px] w-[21px]" strokeWidth={2} />
            Más
          </button>
        </div>
      </nav>

      <Modal open={moreOpen} onClose={() => setMoreOpen(false)} title="Menú del taller" size="sm" icon={MenuIcon}>
        <div className="grid grid-cols-3 gap-2">
          {navItems.map((item) => {
            const Icon = item.Icon
            return (
              <Link
                key={item.to}
                to={item.to}
                onClick={() => setMoreOpen(false)}
                className="flex flex-col items-center gap-1.5 rounded-2xl border border-line bg-surface px-2 py-3 text-center text-[11.5px] font-semibold text-muted transition-colors hover:border-brand/40 hover:text-brand"
              >
                <Icon className="h-5 w-5" strokeWidth={2} />
                {item.label}
              </Link>
            )
          })}
        </div>
        <div className="mt-3 space-y-2">
          <InstallPromptButton />
          <div className="flex items-center justify-between rounded-xl border border-line px-3 py-2.5">
            <span className="text-[12.5px] font-semibold text-muted">Tema de la aplicación</span>
            <ThemeToggle />
          </div>
          {isAdmin && (
            <Link
              to="/ajustes"
              onClick={() => setMoreOpen(false)}
              className="flex items-center justify-between rounded-xl border border-line px-3 py-2.5 text-[12.5px] font-semibold text-muted hover:text-ink"
            >
              <span className="flex items-center gap-2">
                <Settings className="h-4 w-4" /> Configuración
              </span>
              <ChevronRight className="h-4 w-4" />
            </Link>
          )}
          <div className="rounded-xl border border-line bg-canvas p-3">
            <div className="flex items-center gap-2">
              <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-brand-soft text-[10px] font-extrabold text-brand">
                {initials || 'A'}
              </div>
              <div className="min-w-0 flex-1">
                <p className="truncate text-[12px] font-semibold text-ink">{accountName}</p>
                <p className="truncate text-[10.5px] text-faint">{accountSubtitle}</p>
              </div>
            </div>
            <div className="mt-2 grid grid-cols-2 gap-2">
              <Button
                variant="secondary"
                size="sm"
                leftIcon={LockKeyhole}
                onClick={() => {
                  setMoreOpen(false)
                  lock()
                }}
              >
                Bloquear
              </Button>
              <Button variant="secondary" size="sm" leftIcon={LogOut} onClick={logout}>
                Salir
              </Button>
            </div>
          </div>
          {counts?.alerts ? (
            <div className="rounded-xl bg-danger-soft px-3 py-2.5 text-[12px] font-semibold text-danger">
              {counts.alerts} equipo(s) en riesgo de abandono ({settings.operation.abandonmentDays} días).
            </div>
          ) : null}
        </div>
      </Modal>
    </div>
  )
}


