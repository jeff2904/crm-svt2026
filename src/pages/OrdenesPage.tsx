import { useMemo, useState } from 'react'
import { useNavigate, useSearchParams } from 'react-router-dom'
import { useLiveQuery } from 'dexie-react-hooks'
import {
  ArrowUpRight,
  CalendarClock,
  ChevronRight,
  CircleAlert,
  ClipboardList,
  Clock,
  Filter,
  MessageCircle,
  PackagePlus,
  Printer,
  Search,
  ShieldCheck,
  TrendingUp,
  TriangleAlert,
  Wrench,
} from 'lucide-react'
import { db } from '../lib/db'
import type { Order, OrderStatus, ServiceType } from '../lib/types'
import { ORDER_STATUS_META, SERVICE_META } from '../lib/constants'
import { abandonmentInfo, daysInShop, orderBalance, orderCharge, orderPaid, orderTitle } from '../lib/order-math'
import { ALERT_LABELS, alertPriority, orderAlerts, type AlertKind } from '../lib/alerts'
import { useNow } from '../lib/use-now'
import { formatDate, money, normalizeSearch, onlyDigits, round2, sum } from '../lib/utils'
import { trackingMessage } from '../lib/links'
import { useSettings } from '../providers/SettingsProvider'
import { usePrint } from '../providers/PrintProvider'
import { PageHeader, EmptyState, StatCard, ServiceChip, StatusBadge, Menu } from '../components/ui/Misc'
import { Button } from '../components/ui/Button'
import { SearchInput, Segmented, Select } from '../components/ui/Field'
import { TicketIngreso } from '../components/print/documents'
import { cn } from '../lib/utils'

const STATUS_OPTIONS: { value: OrderStatus | 'active' | 'all'; label: string }[] = [
  { value: 'active', label: 'Órdenes activas' },
  ...(Object.keys(ORDER_STATUS_META) as OrderStatus[]).map((status) => ({
    value: status,
    label: ORDER_STATUS_META[status].label,
  })),
  { value: 'all', label: 'Todas (incluye cerradas)' },
]

export default function OrdenesPage() {
  const { settings } = useSettings()
  const navigate = useNavigate()
  const now = useNow()
  const [searchParams] = useSearchParams()
  const initialStatus = (searchParams.get('tab') as OrderStatus | null) || 'active'
  const [status, setStatus] = useState<OrderStatus | 'active' | 'all'>(initialStatus)
  const [type, setType] = useState<ServiceType | 'all'>('all')
  const [query, setQuery] = useState('')
  const [riskOnly, setRiskOnly] = useState(false)
  const [alertFilter, setAlertFilter] = useState<AlertKind | 'all'>('all')
  const [sort, setSort] = useState<'recent' | 'oldest' | 'days'>('recent')
  const { openPrint } = usePrint()

  const orders = useLiveQuery(async () => (await db.orders.toArray()).filter((o) => !o.deleted), []) ?? []

  const stats = useMemo(() => {
    const active = orders.filter(
      (o) => o.status !== 'entregado' && o.status !== 'no_reparado' && o.status !== 'cancelado' && o.status !== 'garantia_rechazada',
    )
    const risk = active.filter((o) => abandonmentInfo(o, settings).level === 'over')
    const pending = active.reduce((acc, o) => acc + Math.max(0, orderBalance(o)), 0)
    const ready = orders.filter((o) => o.status === 'listo')
    return { active: active.length, risk: risk.length, pending: round2(pending), ready: ready.length }
  }, [orders, settings])

  const filtered = useMemo(() => {
    const q = normalizeSearch(query)
    const digits = onlyDigits(query)
    const rows = orders.filter((order) => {
      if (status === 'active') {
        if (
          order.status === 'entregado' ||
          order.status === 'no_reparado' ||
          order.status === 'cancelado' ||
          order.status === 'garantia_rechazada'
        )
          return false
      } else if (status !== 'all' && order.status !== status) {
        return false
      }
      if (type !== 'all' && order.type !== type) return false
      if (riskOnly && !(abandonmentInfo(order, settings).level === 'over' && order.status !== 'entregado')) return false
      if (alertFilter !== 'all' && !orderAlerts(order, settings, now).some((alert) => alert.kind === alertFilter)) return false
      if (q) {
        const haystack = normalizeSearch(
          [
            order.folio,
            order.client.name,
            order.client.docNumber,
            order.client.phone,
            order.equipment.brand,
            order.equipment.model,
            order.equipment.serial,
            order.equipmentCode,
            order.issue,
          ].join(' '),
        )
        if (!haystack.includes(q) && !(digits.length >= 3 && haystack.includes(digits))) return false
      }
      return true
    })
    return [...rows].sort((a, b) => {
      if (sort === 'oldest') return a.createdAt.localeCompare(b.createdAt)
      if (sort === 'days') return daysInShop(b) - daysInShop(a)
      return b.createdAt.localeCompare(a.createdAt)
    })
  }, [orders, status, type, riskOnly, alertFilter, query, sort, settings, now])

  const printTicket = (order: Order) =>
    openPrint({
      title: `Ticket ${order.folio}`,
      subtitle: `${order.client.name} · ${order.equipment.brand} ${order.equipment.model}`,
      initialFormat: settings.documents.printFormat,
      formats: ['80', '58', 'letter'],
      render: (format) => <TicketIngreso order={order} settings={settings} format={format} />,
      whatsapp: {
        phone: order.client.phone,
        text: trackingMessage(order, settings),
        country: settings.integrations.whatsappCountry,
      },
      fileName: `ticket-${order.folio}`,
    })

  return (
    <div className="anim-fade-up">
      <PageHeader
        title="Órdenes"
        subtitle="Recepciones EG y FG, estados, abandono y saldos pendientes."
        icon={ClipboardList}
        actions={
          <Button leftIcon={PackagePlus} onClick={() => navigate('/recepcion')}>
            Nueva recepción
          </Button>
        }
      />

      <div className="mb-4 grid grid-cols-2 gap-2.5 lg:grid-cols-4">
        <StatCard label="Órdenes activas" value={stats.active} icon={Wrench} hint="En taller ahora" tone="brand" />
        <StatCard label="Listas para entregar" value={stats.ready} icon={ShieldCheck} hint="Avisa por WhatsApp" tone="success" />
        <StatCard
          label="Riesgo de abandono"
          value={stats.risk}
          icon={TriangleAlert}
          hint={`Más de ${settings.operation.abandonmentDays} días`}
          tone={stats.risk ? 'danger' : 'neutral'}
        />
        <StatCard label="Saldo por cobrar" value={money(stats.pending)} icon={TrendingUp} hint="Órdenes activas" tone="info" />
      </div>

      <div className="card mb-4 p-3 sm:p-4">
        <div className="grid gap-2.5 lg:grid-cols-[1fr_180px_170px_160px]">
          <SearchInput value={query} onValueChange={setQuery} placeholder="Buscar folio, cliente, DNI, serie o código EQ…" />
          <Select
            value={status}
            onValueChange={(value) => setStatus(value as OrderStatus | 'active' | 'all')}
            options={STATUS_OPTIONS}
            inputSize="sm"
            className="h-9"
          />
          <Segmented
            value={type}
            onChange={(value) => setType(value as ServiceType | 'all')}
            options={[
              { value: 'all', label: 'Todos' },
              { value: 'EG', label: 'EG' },
              { value: 'FG', label: 'FG' },
            ]}
            size="sm"
          />
          <Select
            value={sort}
            onValueChange={(value) => setSort(value as typeof sort)}
            options={[
              { value: 'recent', label: 'Más recientes' },
              { value: 'oldest', label: 'Más antiguas' },
              { value: 'days', label: 'Más días en taller' },
            ]}
            inputSize="sm"
            className="h-9"
          />
        </div>
        <div className="mt-2.5 flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => setRiskOnly((v) => !v)}
            className={cn(
              'inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1.5 text-[11.5px] font-semibold transition-colors',
              riskOnly ? 'border-danger/40 bg-danger-soft text-danger' : 'border-line text-muted hover:text-ink',
            )}
          >
            <TriangleAlert className="h-3.5 w-3.5" /> Solo riesgo de abandono
          </button>
          <Select
            value={alertFilter}
            onValueChange={(value) => setAlertFilter(value as AlertKind | 'all')}
            options={[
              { value: 'all', label: 'Todas las alertas' },
              ...(Object.keys(ALERT_LABELS) as AlertKind[]).map((kind) => ({
                value: kind,
                label: ALERT_LABELS[kind],
              })),
            ]}
            inputSize="sm"
            className="h-8 w-60"
          />
          <span className="inline-flex items-center gap-1.5 text-[11.5px] text-faint">
            <Filter className="h-3.5 w-3.5" /> {filtered.length} resultado(s)
          </span>
          {(query || status !== 'active' || type !== 'all' || riskOnly || alertFilter !== 'all') && (
            <button
              type="button"
              onClick={() => {
                setQuery('')
                setStatus('active')
                setType('all')
                setRiskOnly(false)
                setAlertFilter('all')
              }}
              className="ml-auto text-[11.5px] font-semibold text-brand hover:underline"
            >
              Limpiar filtros
            </button>
          )}
        </div>
      </div>

      {filtered.length === 0 ? (
        <div className="card">
          <EmptyState
            icon={ClipboardList}
            title="No hay órdenes con estos filtros"
            description="Registra una nueva recepción o cambia los filtros para ver otras órdenes."
            action={
              <Button leftIcon={PackagePlus} onClick={() => navigate('/recepcion')}>
                Nueva recepción
              </Button>
            }
          />
        </div>
      ) : (
        <div className="space-y-2">
          {filtered.map((order) => (
            <OrderRow
              key={order.id}
              order={order}
              settings={settings}
              onOpen={() => navigate(`/ordenes/${order.id}`)}
              onPrint={() => printTicket(order)}
            />
          ))}
        </div>
      )}
    </div>
  )
}

function OrderRow({
  order,
  settings,
  onOpen,
  onPrint,
}: {
  order: Order
  settings: ReturnType<typeof useSettings>['settings']
  onOpen: () => void
  onPrint: () => void
}) {
  const abandonment = abandonmentInfo(order, settings)
  const balance = orderBalance(order)
  const closed = order.status === 'entregado' || order.status === 'no_reparado' || order.status === 'cancelado' || order.status === 'garantia_rechazada'
  const alerts = orderAlerts(order, settings)
    .filter((alert) => alert.kind !== 'abandonment')
    .sort((a, b) => alertPriority(a) - alertPriority(b) || b.days - a.days)
  return (
    <div
      onClick={onOpen}
      role="button"
      tabIndex={0}
      data-order-id={order.id}
      onKeyDown={(event) => {
        if (event.key === 'Enter' || event.key === ' ') {
          event.preventDefault()
          onOpen()
        }
      }}
      className="group card cursor-pointer p-3.5 transition-all hover:border-brand/30 hover:shadow-pop focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-brand-ring sm:p-4"
    >
      <div className="flex items-start gap-3">
        <div
          className={cn(
            'flex h-10 w-10 shrink-0 items-center justify-center rounded-xl',
            order.type === 'EG' ? 'bg-eg-soft text-eg' : 'bg-fg-soft text-fg',
          )}
        >
          {order.type === 'EG' ? <ShieldCheck className="h-[18px] w-[18px]" /> : <Wrench className="h-[18px] w-[18px]" />}
        </div>
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-1.5">
            <span className="font-mono text-[12.5px] font-extrabold text-ink">{order.folio}</span>
            <ServiceChip type={order.type} compact />
            <StatusBadge status={order.status} size="sm" />
            {order.reentry && <span className="rounded bg-warn-soft px-1.5 py-0.5 text-[10px] font-bold text-warn">Reingreso</span>}
            {abandonment.level === 'over' && !closed && (
              <span className="inline-flex items-center gap-1 rounded bg-danger-soft px-1.5 py-0.5 text-[10px] font-bold text-danger">
                <TriangleAlert className="h-3 w-3" /> {abandonment.days} días
              </span>
            )}
            {abandonment.level === 'warning' && !closed && (
              <span className="inline-flex items-center gap-1 rounded bg-warn-soft px-1.5 py-0.5 text-[10px] font-bold text-warn">
                <Clock className="h-3 w-3" /> {abandonment.remaining} días
              </span>
            )}
          </div>
          <p className="mt-1 truncate text-[13.5px] font-semibold text-ink">
            {order.client.name} <span className="font-normal text-muted">· {orderTitle(order)}</span>
          </p>
          <p className="mt-0.5 truncate text-[11.5px] text-muted">
            <span className="font-mono">{order.equipmentCode}</span> · {order.issue || 'Sin falla descrita'}
          </p>
          <div className="mt-1.5 flex flex-wrap items-center gap-x-3 gap-y-1 text-[11px] text-faint">
            <span className="inline-flex items-center gap-1">
              <CalendarClock className="h-3 w-3" /> {formatDate(order.createdAt)}
            </span>
            <span className="inline-flex items-center gap-1">
              <Clock className="h-3 w-3" /> {daysInShop(order)} día(s) en taller
            </span>
            {alerts.slice(0, 2).map((alert) => (
              <span
                key={alert.kind}
                className="inline-flex items-center gap-1 font-semibold text-danger"
                title={alert.message}
              >
                <CircleAlert className="h-3 w-3" /> {alert.label}: {alert.days} día(s) hábiles
              </span>
            ))}
          </div>
        </div>
        <div className="flex shrink-0 flex-col items-end gap-1.5">
          {order.type === 'EG' ? (
            <span className="text-[11px] font-bold text-eg">S/ 0.00</span>
          ) : (
            <>
              <span className="font-mono text-[13px] font-bold text-ink">{money(orderCharge(order))}</span>
              {!closed && balance > 0 && <span className="text-[10.5px] text-faint">Saldo {money(balance)}</span>}
              {balance <= 0 && orderPaid(order) > 0 && <span className="text-[10.5px] font-semibold text-eg">Pagado</span>}
            </>
          )}
          <div className="flex items-center gap-0.5 opacity-100 sm:opacity-0 sm:transition-opacity sm:group-hover:opacity-100">
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation()
                onPrint()
              }}
              className="flex h-7 w-7 items-center justify-center rounded-lg text-faint hover:bg-canvas hover:text-ink"
              aria-label="Imprimir ticket"
            >
              <Printer className="h-3.5 w-3.5" />
            </button>
            <div onClick={(e) => e.stopPropagation()}>
              <Menu
              label="Acciones"
              items={[
                { label: 'Ver detalle', icon: ArrowUpRight, onClick: onOpen },
                { label: 'Imprimir ticket', icon: Printer, onClick: onPrint },
                {
                  label: 'WhatsApp',
                  icon: MessageCircle,
                  onClick: () =>
                    window.open(
                      `https://wa.me/${settings.integrations.whatsappCountry}${order.client.phone.replace(/\D/g, '')}?text=${encodeURIComponent(
                        trackingMessage(order, settings),
                      )}`,
                      '_blank',
                    ),
                },
              ]}
              trigger={
                <button
                  type="button"
                  className="flex h-7 w-7 items-center justify-center rounded-lg text-faint hover:bg-canvas hover:text-ink"
                  aria-label="Más acciones"
                >
                  <ChevronRight className="h-4 w-4" />
                </button>
              }
            />
            </div>
          </div>
        </div>
      </div>
    </div>
  )
}
