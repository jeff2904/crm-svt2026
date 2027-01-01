import { useMemo } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { useLiveQuery } from 'dexie-react-hooks'
import {
  ArrowRight,
  ArrowUpRight,
  Boxes,
  CalendarDays,
  CircleCheck,
  ClipboardList,
  Clock,
  Landmark,
  PackagePlus,
  Receipt,
  ShoppingCart,
  Sparkles,
  TrendingDown,
  TrendingUp,
  TriangleAlert,
  Wallet,
  Wrench,
} from 'lucide-react'
import { db } from '../lib/db'
import { ALERT_LABELS, alertPriority, orderAlerts, type AlertKind } from '../lib/alerts'
import { orderBalance, orderTitle } from '../lib/order-math'
import { useNow } from '../lib/use-now'
import { useSeasonalTheme } from '../providers/SeasonalThemeProvider'
import { SeasonChip, SeasonOrnament } from '../components/season/SeasonOrnament'
import { buildPnl, dailySeries } from '../lib/reports'
import { summarizeCash } from '../lib/cash'
import { activeRows } from '../lib/db'
import { dateKey, formatDate, formatDateOnly, formatTime, money, percent, round2, todayKey } from '../lib/utils'
import type { PaymentMethod } from '../lib/types'
import { ORDER_STATUS_META } from '../lib/constants'
import { useSettings } from '../providers/SettingsProvider'
import { PageHeader, StatCard, StatusBadge, ServiceChip, EmptyState, SectionCard, ProgressBar } from '../components/ui/Misc'
import { Button } from '../components/ui/Button'
import { cn } from '../lib/utils'

function greeting(): string {
  const hour = Number(
    new Intl.DateTimeFormat('en-US', { hour: 'numeric', hour12: false, timeZone: 'America/Lima' }).format(new Date()),
  )
  if (hour < 12) return 'Buenos días'
  if (hour < 19) return 'Buenas tardes'
  return 'Buenas noches'
}

export default function DashboardPage() {
  const { settings } = useSettings()
  const navigate = useNavigate()
  const now = useNow()
  const { season } = useSeasonalTheme()

  const orders = useLiveQuery(async () => activeRows(await db.orders.toArray()), []) ?? []
  const transactions = useLiveQuery(async () => activeRows(await db.transactions.toArray()), []) ?? []
  const sales = useLiveQuery(async () => activeRows(await db.sales.toArray()), []) ?? []
  const products = useLiveQuery(async () => activeRows(await db.products.toArray()), []) ?? []
  const cashSession = useLiveQuery(async () => {
    const rows = await db.cashSessions.where('date').equals(todayKey()).toArray()
    return rows.find((r) => !r.deleted)
  }, []) ?? undefined

  const today = todayKey()
  const active = orders.filter(
    (o) => o.status !== 'entregado' && o.status !== 'no_reparado' && o.status !== 'cancelado' && o.status !== 'garantia_rechazada',
  )
  const ready = orders.filter((o) => o.status === 'listo')
  const monthStart = `${today.slice(0, 7)}-01`
  const pnl = useMemo(
    () => buildPnl(orders, sales, transactions, settings, monthStart, today),
    [orders, sales, transactions, settings, monthStart, today],
  )
  const cash = useMemo(
    () =>
      summarizeCash(
        today,
        transactions,
        cashSession,
        settings.operation.paymentMethods.filter((m) => m.enabled).map((m) => m.id as PaymentMethod),
      ),
    [today, transactions, cashSession, settings.operation.paymentMethods],
  )
  const series = useMemo(() => dailySeries(transactions, orders, 7, today), [transactions, orders, today])
  const alertRows = active
    .map((order) => ({ order, alerts: orderAlerts(order, settings, now) }))
    .filter((row) => row.alerts.length > 0)
    .sort((a, b) => {
      const priorityA = Math.min(...a.alerts.map(alertPriority))
      const priorityB = Math.min(...b.alerts.map(alertPriority))
      if (priorityA !== priorityB) return priorityA - priorityB
      return Math.max(...b.alerts.map((alert) => alert.days)) - Math.max(...a.alerts.map((alert) => alert.days))
    })
  const alertCounts = alertRows.reduce<Record<AlertKind, number>>(
    (acc, row) => {
      for (const alert of row.alerts) acc[alert.kind] += 1
      return acc
    },
    { diagnosis: 0, approval: 0, part: 0, repair: 0, ready: 0, abandonment: 0 },
  )
  const lowStock = products.filter((p) => p.active && p.stock <= p.minStock)
  const receivables = round2(active.reduce((acc, o) => acc + Math.max(0, orderBalance(o)), 0))
  const recent = [...orders].sort((a, b) => b.createdAt.localeCompare(a.createdAt)).slice(0, 6)
  const maxSeries = Math.max(...series.map((p) => Math.max(p.income, p.expense)), 1)
  const onboarding = orders.length === 0
  const technician =
    settings.business.technician && settings.business.technician !== 'Responsable técnico'
      ? settings.business.technician.split(' ')[0]
      : null

  return (
    <div className="anim-fade-up">
      <div
        className={cn(
          'relative mb-4 overflow-hidden rounded-3xl border bg-surface p-5 sm:p-6',
          season.id === 'neutral' ? 'border-line' : 'border-season/25',
        )}
      >
        <div
          className="pointer-events-none absolute inset-0"
          style={{
            background:
              'linear-gradient(135deg, color-mix(in oklab, var(--season-soft) 72%, transparent), transparent 58%)',
          }}
        />
        <div
          className="pointer-events-none absolute -right-20 -top-24 h-64 w-64 rounded-full opacity-70 blur-2xl"
          style={{ background: 'color-mix(in oklab, var(--season-accent) 22%, transparent)' }}
        />
        <div className="pointer-events-none absolute -bottom-24 right-32 h-48 w-48 rounded-full bg-eg/10 blur-2xl" />
        <SeasonOrnament
          season={season}
          className="absolute -bottom-10 right-1 h-40 w-40 text-season opacity-[0.13] sm:h-48 sm:w-48"
        />
        <div className="relative z-10 flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <p className="flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-[0.14em] text-brand">
                <Sparkles className="h-3.5 w-3.5" /> Panel del taller
              </p>
              <SeasonChip season={season} />
            </div>
            <h1 className="mt-1.5 font-display text-[25px] font-extrabold leading-tight text-ink sm:text-[30px]">
              {greeting()}
              {technician ? `, ${technician}` : ''}.
            </h1>
            <p className="mt-1 max-w-xl text-[13px] text-muted">
              {settings.business.name} · <span className="capitalize">{formatDate(new Date())}</span>{' '}
              {settings.business.city ? `· ${settings.business.city}` : ''}
            </p>
            <div className="mt-3 flex flex-wrap items-center gap-x-4 gap-y-1 text-[11.5px]">
              <span className="flex items-center gap-1.5 text-muted">
                <span className={cn('h-2 w-2 rounded-full', cashSession ? (cash.closedAt ? 'bg-info' : 'bg-eg') : 'bg-warn')} />
                Caja {cashSession ? (cash.closedAt ? 'cerrada' : 'abierta') : 'sin apertura'} · {money(cash.income)} ingresos hoy
              </span>
              <span className="flex items-center gap-1.5 text-muted">
                <Clock className="h-3.5 w-3.5" /> {settings.business.schedule.split('|')[0]}
              </span>
            </div>
          </div>
          <div className="flex flex-wrap gap-2">
            <Button leftIcon={PackagePlus} onClick={() => navigate('/recepcion')}>
              Nueva recepción
            </Button>
            <Button variant="secondary" leftIcon={ShoppingCart} onClick={() => navigate('/ventas')}>
              Venta rápida
            </Button>
          </div>
        </div>
      </div>

      <div className="mb-4 grid grid-cols-2 gap-2.5 lg:grid-cols-4">
        <StatCard label="Ingresos de hoy" value={money(cash.income)} icon={Wallet} hint={`${cash.transactionCount} movimiento(s)`} tone="success" />
        <StatCard
          label="Órdenes activas"
          value={active.length}
          icon={Wrench}
          hint={`${ready.length} listas para entregar`}
          tone="brand"
          onClick={() => navigate('/ordenes')}
        />
        <StatCard
          label="Por cobrar"
          value={money(receivables)}
          icon={Receipt}
          hint="Saldos de órdenes activas"
          tone="info"
          onClick={() => navigate('/ordenes')}
        />
        <StatCard
          label="Resultado del mes"
          value={money(pnl.netProfit)}
          icon={pnl.netProfit >= 0 ? TrendingUp : TrendingDown}
          hint={`Ingresos ${money(pnl.totalRevenue)}`}
          tone={pnl.netProfit >= 0 ? 'success' : 'danger'}
          onClick={() => navigate('/reportes')}
        />
      </div>

      {onboarding && (
        <div className="card mb-4 overflow-hidden">
          <div className="border-b border-line px-4 py-3.5">
            <h2 className="text-[14px] font-bold text-ink">Primeros pasos</h2>
            <p className="text-[11.5px] text-muted">Deja el sistema listo para tu mostrador en pocos minutos.</p>
          </div>
          <div className="grid gap-2 p-4 sm:grid-cols-3">
            {[
              { icon: Wrench, title: 'Personaliza tu marca', text: 'Logo, colores, RUC y horarios.', to: '/ajustes' },
              { icon: Boxes, title: 'Carga tu inventario', text: 'Productos con precio y costo.', to: '/inventario' },
              { icon: PackagePlus, title: 'Registra tu primer equipo', text: 'Wizard de 4 pasos con firma y QR.', to: '/recepcion' },
            ].map((item) => (
              <Link
                key={item.title}
                to={item.to}
                className="group flex items-start gap-2.5 rounded-xl border border-line p-3 transition-colors hover:border-brand/40"
              >
                <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-brand-soft text-brand">
                  <item.icon className="h-4 w-4" />
                </div>
                <div className="min-w-0">
                  <p className="text-[12.5px] font-bold text-ink">{item.title}</p>
                  <p className="text-[11px] leading-relaxed text-muted">{item.text}</p>
                </div>
                <ArrowRight className="ml-auto mt-1 h-3.5 w-3.5 shrink-0 text-faint transition-transform group-hover:translate-x-0.5" />
              </Link>
            ))}
          </div>
        </div>
      )}

      <div className="grid gap-4 lg:grid-cols-[1.4fr_1fr]">
        <SectionCard
          title="Ingresos de los últimos 7 días"
          description="Cobros registrados en caja (todas las categorías)."
          icon={TrendingUp}
          action={
            <button type="button" onClick={() => navigate('/reportes')} className="text-[11px] font-semibold text-brand hover:underline">
              Ver reportes
            </button>
          }
        >
          <div className="flex items-end gap-2 sm:gap-3">
            {series.map((point) => {
              const incomeH = Math.max(4, Math.round((point.income / maxSeries) * 100))
              const expenseH = Math.max(2, Math.round((point.expense / maxSeries) * 100))
              return (
                <div key={point.key} className="flex min-w-0 flex-1 flex-col items-center gap-1.5">
                  <div className="flex h-28 w-full items-end justify-center gap-1">
                    <div
                      className="w-[38%] max-w-4 rounded-t bg-brand transition-all"
                      style={{ height: `${incomeH}%` }}
                      title={`Ingresos ${money(point.income)}`}
                    />
                    <div
                      className="w-[38%] max-w-4 rounded-t bg-danger/50 transition-all"
                      style={{ height: `${expenseH}%` }}
                      title={`Gastos ${money(point.expense)}`}
                    />
                  </div>
                  <span className="truncate text-[10px] font-semibold capitalize text-muted">{point.label}</span>
                </div>
              )
            })}
          </div>
          <div className="mt-3 flex items-center justify-between border-t border-line pt-3">
            <div className="flex items-center gap-3 text-[11px] text-muted">
              <span className="flex items-center gap-1.5">
                <span className="h-2 w-2 rounded-sm bg-brand" /> Ingresos
              </span>
              <span className="flex items-center gap-1.5">
                <span className="h-2 w-2 rounded-sm bg-danger/50" /> Gastos
              </span>
            </div>
            <span className="text-[11.5px] font-semibold text-ink">
              7 días: <span className="font-mono">{money(round2(series.reduce((acc, p) => acc + p.income, 0)))}</span>
            </span>
          </div>
        </SectionCard>

        <SectionCard
          title="Alertas del taller"
          description="Diagnóstico, esperas, reparación, entrega y abandono."
          icon={TriangleAlert}
          action={
            <span className="rounded-full bg-danger-soft px-2 py-0.5 text-[10.5px] font-bold text-danger">
              {alertRows.length + lowStock.length}
            </span>
          }
          bodyClassName="space-y-2"
        >
          {alertRows.length === 0 && lowStock.length === 0 ? (
            <div className="flex flex-col items-center py-6 text-center">
              <div className="flex h-11 w-11 items-center justify-center rounded-2xl bg-eg-soft text-eg">
                <CircleCheck className="h-5 w-5" />
              </div>
              <p className="mt-2 text-[12.5px] font-semibold text-ink">Todo bajo control</p>
              <p className="text-[11px] text-muted">No hay alertas pendientes hoy.</p>
            </div>
          ) : (
            <>
              {alertRows.length > 0 && (
                <div className="flex flex-wrap gap-1.5 pb-1">
                  {(Object.keys(ALERT_LABELS) as AlertKind[])
                    .filter((kind) => alertCounts[kind] > 0)
                    .map((kind) => (
                      <span
                        key={kind}
                        className="rounded-full bg-canvas px-2 py-0.5 text-[10px] font-semibold text-muted"
                      >
                        {ALERT_LABELS[kind]} {alertCounts[kind]}
                      </span>
                    ))}
                </div>
              )}
              {alertRows.slice(0, 4).map(({ order, alerts }) => {
                const alert = [...alerts].sort((a, b) => alertPriority(a) - alertPriority(b) || b.days - a.days)[0]
                return (
                  <Link
                    key={order.id}
                    to={`/ordenes/${order.id}`}
                    className={cn(
                      'flex items-center gap-2.5 rounded-xl border px-3 py-2.5 transition-colors',
                      alert.severity === 'danger'
                        ? 'border-danger/25 bg-danger-soft hover:border-danger/50'
                        : 'border-warn/25 bg-warn-soft hover:border-warn/50',
                    )}
                  >
                    <TriangleAlert className={cn('h-4 w-4 shrink-0', alert.severity === 'danger' ? 'text-danger' : 'text-warn')} />
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-[12px] font-semibold text-ink">
                        {order.folio} · {alert.label}
                      </p>
                      <p className="text-[10.5px] text-muted">
                        {alert.kind === 'abandonment'
                          ? `${alert.days} días calendario · plazo ${alert.limit}`
                          : `${alert.days} días hábiles · plazo ${alert.limit}`}{' '}
                        · {orderTitle(order)}
                      </p>
                    </div>
                    <ArrowUpRight className="h-3.5 w-3.5 shrink-0 text-faint" />
                  </Link>
                )
              })}
              {lowStock.slice(0, 2).map((product) => (
                <Link
                  key={product.id}
                  to="/inventario"
                  className="flex items-center gap-2.5 rounded-xl border border-line px-3 py-2.5 transition-colors hover:border-brand/40"
                >
                  <Boxes className="h-4 w-4 shrink-0 text-faint" />
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-[12px] font-semibold text-ink">{product.name}</p>
                    <p className="text-[10.5px] text-muted">Stock {product.stock} · mínimo {product.minStock}</p>
                  </div>
                </Link>
              ))}
            </>
          )}
        </SectionCard>
      </div>

      <div className="mt-4 grid gap-4 lg:grid-cols-[1.4fr_1fr]">
        <SectionCard
          title="Últimas recepciones"
          description="Actividad reciente del mostrador."
          icon={ClipboardList}
          action={
            <button type="button" onClick={() => navigate('/ordenes')} className="text-[11px] font-semibold text-brand hover:underline">
              Ver todas
            </button>
          }
          padded={false}
        >
          {recent.length === 0 ? (
            <EmptyState
              icon={ClipboardList}
              compact
              title="Aún no hay órdenes"
              description="Registra la primera recepción para comenzar a medir tu operación."
              action={
                <Button size="sm" leftIcon={PackagePlus} onClick={() => navigate('/recepcion')}>
                  Nueva recepción
                </Button>
              }
            />
          ) : (
            <div className="divide-y divide-line">
              {recent.map((order) => (
                <button
                  key={order.id}
                  type="button"
                  onClick={() => navigate(`/ordenes/${order.id}`)}
                  className="flex w-full items-center gap-3 px-4 py-3 text-left transition-colors hover:bg-canvas/60"
                >
                  <div
                    className={cn(
                      'flex h-9 w-9 shrink-0 items-center justify-center rounded-xl',
                      order.type === 'EG' ? 'bg-eg-soft text-eg' : 'bg-fg-soft text-fg',
                    )}
                  >
                    {order.type === 'EG' ? <CircleCheck className="h-4 w-4" /> : <Wrench className="h-4 w-4" />}
                  </div>
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-[12.5px] font-semibold text-ink">
                      {order.client.name} · {orderTitle(order)}
                    </p>
                    <p className="text-[10.5px] text-muted">
                      <span className="font-mono">{order.folio}</span> · {formatDate(order.createdAt)} · {formatTime(order.createdAt)}
                    </p>
                  </div>
                  <StatusBadge status={order.status} size="sm" />
                </button>
              ))}
            </div>
          )}
        </SectionCard>

        <div className="space-y-4">
          <SectionCard title="Resumen del mes" description={`${formatDateOnly(monthStart)} — ${formatDateOnly(today)}`} icon={Receipt}>
            <div className="space-y-2">
              {pnl.revenue.map((line) => (
                <div key={line.key} className="flex items-center justify-between gap-2 text-[12px]">
                  <span className="truncate text-muted">{line.label}</span>
                  <span className="shrink-0 font-mono font-semibold text-ink">{money(line.amount)}</span>
                </div>
              ))}
              <div className="border-t border-line pt-2">
                <div className="flex items-center justify-between gap-2 text-[12.5px] font-bold">
                  <span className="text-ink">Utilidad neta</span>
                  <span className={cn('font-mono', pnl.netProfit >= 0 ? 'text-eg' : 'text-danger')}>{money(pnl.netProfit)}</span>
                </div>
                <div className="mt-1.5 flex items-center gap-2">
                  <ProgressBar value={Math.max(0, Math.min(100, pnl.netMargin))} tone={pnl.netProfit >= 0 ? 'eg' : 'danger'} />
                  <span className="shrink-0 text-[10.5px] text-faint">{pnl.netMargin}%</span>
                </div>
              </div>
            </div>
          </SectionCard>

          <div className="grid grid-cols-2 gap-2">
            {[
              { label: 'Caja del día', icon: Landmark, to: '/caja', tone: 'text-info bg-info-soft' },
              { label: 'Inventario', icon: Boxes, to: '/inventario', tone: 'text-brand bg-brand-soft' },
              { label: 'Clientes', icon: Wrench, to: '/clientes', tone: 'text-fg bg-fg-soft' },
              { label: 'Ajustes', icon: CalendarDays, to: '/ajustes', tone: 'text-warn bg-warn-soft' },
            ].map((item) => (
              <Link
                key={item.label}
                to={item.to}
                className="flex items-center gap-2.5 rounded-2xl border border-line bg-surface p-3 transition-colors hover:border-brand/40"
              >
                <div className={cn('flex h-9 w-9 items-center justify-center rounded-xl', item.tone)}>
                  <item.icon className="h-4 w-4" />
                </div>
                <span className="text-[12px] font-semibold text-ink">{item.label}</span>
              </Link>
            ))}
          </div>
        </div>
      </div>
    </div>
  )
}
