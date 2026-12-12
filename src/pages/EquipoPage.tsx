import { useNavigate, useParams } from 'react-router-dom'
import { useLiveQuery } from 'dexie-react-hooks'
import {
  ArrowLeft,
  ArrowUpRight,
  CalendarClock,
  CircleAlert,
  History,
  Package,
  PackagePlus,
  Printer,
  QrCode,
  UserRound,
  Wrench,
} from 'lucide-react'
import { db } from '../lib/db'
import { formatDate, formatDateTime, money } from '../lib/utils'
import { orderCharge, orderTitle, orderWorkSummary } from '../lib/order-math'
import { equipmentUrl } from '../lib/links'
import { useSettings } from '../providers/SettingsProvider'
import { usePrint } from '../providers/PrintProvider'
import { PageHeader, EmptyState, StatusBadge, ServiceChip, SectionCard, InfoRow, Badge } from '../components/ui/Misc'
import { Button } from '../components/ui/Button'
import { QrCode as QrView } from '../components/ui/QrCode'
import { EtiquetaEquipo } from '../components/print/documents'
import { OrderHistoryItem } from '../components/orders/OrderHistoryItem'

export default function EquipoPage() {
  const { code = '' } = useParams()
  const navigate = useNavigate()
  const { settings } = useSettings()
  const { openPrint } = usePrint()

  const data = useLiveQuery(async () => {
    const matches = await db.equipment.where('code').equals(code.toUpperCase()).toArray()
    const equipment = matches.find((e) => !e.deleted)
    if (!equipment) return { equipment: null, client: null, orders: [] }
    const [client, orders] = await Promise.all([
      db.clients.get(equipment.clientId),
      db.orders.where('equipmentId').equals(equipment.id).toArray(),
    ])
    return {
      equipment,
      client: client && !client.deleted ? client : null,
      orders: orders.filter((o) => !o.deleted).sort((a, b) => b.createdAt.localeCompare(a.createdAt)),
    }
  }, [code])

  if (data === undefined) {
    return <div className="card p-8 text-center text-[13px] text-muted">Buscando el equipo {code}…</div>
  }

  if (!data.equipment) {
    return (
      <div className="card">
        <EmptyState
          icon={Package}
          title={`No encontramos el equipo ${code}`}
          description="La etiqueta puede pertenecer a otro taller o el equipo fue eliminado. Puedes registrar un reingreso nuevo."
          action={
            <div className="flex flex-wrap justify-center gap-2">
              <Button leftIcon={PackagePlus} onClick={() => navigate(`/recepcion?equipo=${encodeURIComponent(code)}`)}>
                Registrar reingreso
              </Button>
              <Button variant="secondary" leftIcon={ArrowLeft} onClick={() => navigate('/ordenes')}>
                Ir a órdenes
              </Button>
            </div>
          }
        />
      </div>
    )
  }

  const { equipment, client, orders } = data
  const lastOrder = orders[0]

  return (
    <div className="anim-fade-up">
      <PageHeader
        title={equipment.code}
        subtitle={`${equipment.type} ${equipment.brand} ${equipment.model} · ${orders.length} servicio(s)`}
        eyebrow="Ficha del equipo"
        onBack={() => navigate(-1)}
        actions={
          <>
            {lastOrder && (
              <Button
                variant="secondary"
                leftIcon={Printer}
                onClick={() =>
                  openPrint({
                    title: `Etiqueta ${equipment.code}`,
                    subtitle: 'Etiqueta adhesiva con QR del activo',
                    initialFormat: '80',
                    formats: ['80'],
                    render: () => <EtiquetaEquipo order={lastOrder} settings={settings} />,
                    fileName: `etiqueta-${equipment.code}`,
                  })
                }
              >
                Etiqueta
              </Button>
            )}
            <Button leftIcon={PackagePlus} onClick={() => navigate(`/recepcion?equipo=${encodeURIComponent(equipment.code)}`)}>
              Nuevo reingreso
            </Button>
          </>
        }
      />

      <div className="grid gap-4 lg:grid-cols-[340px_1fr]">
        <div className="space-y-3">
          <div className="card overflow-hidden">
            <div className="flex flex-col items-center border-b border-line bg-canvas/60 px-4 py-5">
              <QrView value={equipmentUrl(equipment.code)} size={132} />
              <p className="mt-2 font-mono text-[18px] font-extrabold text-ink">{equipment.code}</p>
              <p className="text-[11.5px] text-muted">
                {equipment.type} · {equipment.brand}
              </p>
              {client && <Badge tone="brand" className="mt-2">{client.name}</Badge>}
            </div>
            <div className="p-4">
              <InfoRow label="Modelo" value={equipment.model || '—'} />
              <InfoRow label="N.° de serie" value={equipment.serial || '—'} mono />
              <InfoRow label="Registrado" value={formatDate(equipment.createdAt)} />
              <InfoRow label="Servicios" value={orders.length} />
              {client && (
                <div className="mt-3 border-t border-line pt-2.5">
                  <button
                    type="button"
                    onClick={() => navigate(`/clientes/${client.id}`)}
                    className="flex w-full items-center gap-2 rounded-lg px-1 py-1.5 text-left hover:bg-canvas"
                  >
                    <UserRound className="h-4 w-4 text-brand" />
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-[12px] font-semibold text-ink">{client.name}</p>
                      <p className="text-[10.5px] text-muted">
                        {client.docType} {client.docNumber} · {client.phone}
                      </p>
                    </div>
                    <ArrowUpRight className="h-3.5 w-3.5 text-faint" />
                  </button>
                </div>
              )}
            </div>
          </div>

          {lastOrder && (
            <div className="card p-4">
              <p className="text-[11px] font-bold uppercase tracking-wider text-faint">Último servicio</p>
              <button type="button" onClick={() => navigate(`/ordenes/${lastOrder.id}`)} className="mt-1 flex w-full items-start gap-2 text-left">
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-1.5">
                    <span className="font-mono text-[11.5px] font-bold text-ink">{lastOrder.folio}</span>
                    <ServiceChip type={lastOrder.type} compact />
                    <StatusBadge status={lastOrder.status} size="sm" />
                  </div>
                  <p className="mt-0.5 line-clamp-2 text-[11.5px] text-muted">{lastOrder.issue}</p>
                  <p className="mt-0.5 line-clamp-2 text-[11px] text-faint">{orderWorkSummary(lastOrder)}</p>
                </div>
                <ArrowUpRight className="h-3.5 w-3.5 shrink-0 text-faint" />
              </button>
            </div>
          )}
        </div>

        <SectionCard title="Historial de servicios" description="Todas las órdenes asociadas a este activo." icon={History} padded={false}>
          {orders.length === 0 ? (
            <EmptyState
              icon={Wrench}
              title="Sin servicios registrados"
              description="Registra el primer ingreso de este equipo."
              action={<Button leftIcon={PackagePlus} onClick={() => navigate(`/recepcion?equipo=${encodeURIComponent(equipment.code)}`)}>Nueva recepción</Button>}
            />
          ) : (
            <div className="space-y-2 p-3">
              {orders.map((order, index) => (
                <OrderHistoryItem
                  key={order.id}
                  order={order}
                  defaultOpen={index === 0}
                  onOpen={() => navigate(`/ordenes/${order.id}`)}
                />
              ))}
            </div>
          )}
        </SectionCard>
      </div>
    </div>
  )
}
