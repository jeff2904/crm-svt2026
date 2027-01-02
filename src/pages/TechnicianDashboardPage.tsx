import { Link, useNavigate } from 'react-router-dom'
import { useLiveQuery } from 'dexie-react-hooks'
import { CircleCheck, ClipboardList, FileText, PackagePlus, TriangleAlert, Users, Wrench } from 'lucide-react'
import { db, activeRows } from '../lib/db'
import { orderTitle } from '../lib/order-math'
import { formatDate, formatTime } from '../lib/utils'
import { useSettings } from '../providers/SettingsProvider'
import { useAuth } from '../providers/AuthProvider'
import { PageHeader, StatCard, StatusBadge, SectionCard, EmptyState } from '../components/ui/Misc'
import { Button } from '../components/ui/Button'

export default function TechnicianDashboardPage() {
  const { settings } = useSettings()
  const { account } = useAuth()
  const navigate = useNavigate()
  const orders = useLiveQuery(async () => activeRows(await db.orders.toArray()), []) ?? []
  const active = orders.filter(
    (order) =>
      order.status !== 'entregado' &&
      order.status !== 'no_reparado' &&
      order.status !== 'cancelado' &&
      order.status !== 'garantia_rechazada',
  )
  const ready = active.filter((order) => order.status === 'listo')
  const diagnosis = active.filter((order) => order.status === 'diagnostico')
  const alerts = active.filter((order) => {
    const days = Math.floor((Date.now() - new Date(order.createdAt).getTime()) / 86_400_000)
    return days >= settings.operation.abandonmentDays
  })
  const recent = [...orders].sort((a, b) => b.createdAt.localeCompare(a.createdAt)).slice(0, 8)

  const shortcuts = [
    { label: 'Órdenes', icon: ClipboardList, to: '/ordenes' },
    { label: 'Clientes', icon: Users, to: '/clientes' },
    { label: 'Informes', icon: FileText, to: '/informes' },
  ]

  return (
    <div className="anim-fade-up">
      <PageHeader
        title={`Panel de ${account?.name || 'técnico'}`}
        subtitle="Vista operativa del taller: órdenes, diagnósticos, informes y evidencias. Sin información financiera."
        icon={Wrench}
        actions={
          <Button leftIcon={PackagePlus} onClick={() => navigate('/recepcion')}>
            Nueva recepción
          </Button>
        }
      />

      <div className="mb-4 grid grid-cols-2 gap-2.5 lg:grid-cols-4">
        <StatCard label="Órdenes activas" value={active.length} icon={Wrench} hint="En proceso" tone="brand" onClick={() => navigate('/ordenes')} />
        <StatCard label="Listas para entregar" value={ready.length} icon={CircleCheck} hint="Esperando entrega" tone="success" onClick={() => navigate('/ordenes?tab=listo')} />
        <StatCard label="En diagnóstico" value={diagnosis.length} icon={ClipboardList} hint="Pendientes de evaluación" tone="info" onClick={() => navigate('/ordenes')} />
        <StatCard label="Con alerta de abandono" value={alerts.length} icon={TriangleAlert} hint={`Plazo ${settings.operation.abandonmentDays} días`} tone={alerts.length ? 'warn' : 'success'} onClick={() => navigate('/ordenes')} />
      </div>

      <div className="mb-4 grid grid-cols-3 gap-2">
        {shortcuts.map((item) => (
          <Link
            key={item.label}
            to={item.to}
            className="flex items-center gap-2.5 rounded-2xl border border-line bg-surface p-3 text-[12px] font-semibold text-ink transition-colors hover:border-brand/40"
          >
            <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-brand-soft text-brand">
              <item.icon className="h-4 w-4" />
            </span>
            {item.label}
          </Link>
        ))}
      </div>

      <SectionCard title="Órdenes recientes" description="Actividad operativa reciente del taller." icon={ClipboardList}>
        {recent.length === 0 ? (
          <EmptyState
            icon={ClipboardList}
            compact
            title="Aún no hay órdenes"
            description="Registra la primera recepción para comenzar."
            action={
              <Button size="sm" leftIcon={PackagePlus} onClick={() => navigate('/recepcion')}>
                Nueva recepción
              </Button>
            }
          />
        ) : (
          <div className="divide-y divide-line">
            {recent.map((order) => (
              <Link
                key={order.id}
                to={`/ordenes/${order.id}`}
                className="flex items-center gap-3 py-3 transition-colors hover:text-brand"
              >
                <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-brand-soft text-brand">
                  <Wrench className="h-4 w-4" />
                </span>
                <div className="min-w-0 flex-1">
                  <p className="truncate text-[12.5px] font-semibold text-ink">
                    {order.client.name} · {orderTitle(order)}
                  </p>
                  <p className="text-[10.5px] text-muted">
                    <span className="font-mono">{order.folio}</span> · {formatDate(order.createdAt)} · {formatTime(order.createdAt)}
                  </p>
                </div>
                <StatusBadge status={order.status} size="sm" />
              </Link>
            ))}
          </div>
        )}
      </SectionCard>
    </div>
  )
}
