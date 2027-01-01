import { useMemo, useState } from 'react'
import { useNavigate, useParams } from 'react-router-dom'
import { useLiveQuery } from 'dexie-react-hooks'
import {
  ArrowLeft,
  ArrowUpRight,
  Boxes,
  CalendarDays,
  ClipboardList,
  MapPin,
  MessageCircle,
  PackagePlus,
  Pencil,
  Phone,
  QrCode,
  Receipt,
  Trash2,
  UserRound,
  Users,
  Wrench,
} from 'lucide-react'
import { db } from '../lib/db'
import type { Client } from '../lib/types'
import { deleteClient } from '../lib/clients'
import { orderBalance, orderCharge, orderTitle } from '../lib/order-math'
import { formatDate, formatDateTime, money } from '../lib/utils'
import { useSettings } from '../providers/SettingsProvider'
import { useToast } from '../components/ui/Toast'
import { useConfirm } from '../components/ui/Modal'
import { PageHeader, StatCard, Avatar, Badge, StatusBadge, ServiceChip, EmptyState, SectionCard, InfoRow } from '../components/ui/Misc'
import { Button } from '../components/ui/Button'
import { ClientFormModal } from '../components/clients/ClientFormModal'

export default function ClienteDetallePage() {
  const { id = '' } = useParams()
  const { settings } = useSettings()
  const navigate = useNavigate()
  const toast = useToast()
  const confirm = useConfirm()
  const [editOpen, setEditOpen] = useState(false)

  const client = useLiveQuery(async () => {
    const row = await db.clients.get(id)
    return row && !row.deleted ? row : undefined
  }, [id])

  const orders = useLiveQuery(async () => {
    const rows = await db.orders.where('clientId').equals(id).toArray()
    return rows.filter((o) => !o.deleted).sort((a, b) => b.createdAt.localeCompare(a.createdAt))
  }, [id]) ?? []

  const equipment = useLiveQuery(async () => {
    const rows = await db.equipment.where('clientId').equals(id).toArray()
    return rows.filter((e) => !e.deleted)
  }, [id]) ?? []

  const stats = useMemo(() => {
    const closed = orders.filter((o) => o.status === 'entregado' && o.type === 'FG')
    const spent = closed.reduce((acc, o) => acc + o.quote.agreedTotal, 0)
    const pending = orders
      .filter((o) => o.status !== 'entregado' && o.status !== 'no_reparado' && o.status !== 'cancelado' && o.status !== 'garantia_rechazada')
      .reduce((acc, o) => acc + Math.max(0, orderBalance(o)), 0)
    return {
      total: orders.length,
      equipment: equipment.length,
      spent,
      pending,
      last: orders[0]?.createdAt,
    }
  }, [orders, equipment])

  if (!client) {
    return (
      <div className="card">
        <EmptyState
          icon={UserRound}
          title="Cliente no encontrado"
          description="Puede que haya sido eliminado o que el enlace esté incompleto."
          action={
            <Button leftIcon={ArrowLeft} onClick={() => navigate('/clientes')}>
              Volver a clientes
            </Button>
          }
        />
      </div>
    )
  }

  const remove = async () => {
    if (orders.length) {
      toast.warning('No se puede eliminar', 'El cliente tiene órdenes asociadas. Conserva el historial.')
      return
    }
    const ok = await confirm({
      title: '¿Eliminar cliente?',
      description: `${client.name} se ocultará del sistema.`,
      tone: 'danger',
      confirmText: 'Eliminar',
      icon: Trash2,
    })
    if (!ok) return
    await deleteClient(client.id)
    toast.success('Cliente eliminado')
    navigate('/clientes')
  }

  const ordersByEquipment = new Map<string, typeof orders>()
  for (const order of orders) {
    const list = ordersByEquipment.get(order.equipmentId) || []
    list.push(order)
    ordersByEquipment.set(order.equipmentId, list)
  }

  return (
    <div className="anim-fade-up">
      <PageHeader
        title={client.name}
        subtitle={`${client.docType} ${client.docNumber || '—'} · ${client.city}`}
        eyebrow="Ficha del cliente"
        onBack={() => navigate('/clientes')}
        actions={
          <>
            <Button variant="secondary" leftIcon={Pencil} onClick={() => setEditOpen(true)}>
              Editar
            </Button>
            <Button
              variant="secondary"
              leftIcon={MessageCircle}
              onClick={() =>
                window.open(
                  `https://wa.me/${settings.integrations.whatsappCountry}${client.phone.replace(/\D/g, '')}?text=${encodeURIComponent(
                    `Hola ${client.name.split(' ')[0]}, le escribimos de ${settings.business.name}.`,
                  )}`,
                  '_blank',
                )
              }
            >
              WhatsApp
            </Button>
            <Button leftIcon={PackagePlus} onClick={() => navigate(`/recepcion?cliente=${client.id}`)}>
              Nueva recepción
            </Button>
          </>
        }
      />

      <div className="mb-4 grid items-start gap-3 lg:grid-cols-[1.2fr_1fr]">
        <div className="card flex flex-wrap items-center gap-4 p-4 sm:p-5">
          <Avatar name={client.name} size="lg" />
          <div className="min-w-0 flex-1">
            <p className="font-display text-[18px] font-extrabold text-ink">{client.name}</p>
            <div className="mt-1 flex flex-wrap items-center gap-x-4 gap-y-1 text-[12px] text-muted">
              <span className="flex items-center gap-1">
                <UserRound className="h-3.5 w-3.5" /> {client.docType} {client.docNumber || '—'}
              </span>
              <span className="flex items-center gap-1">
                <Phone className="h-3.5 w-3.5" /> {client.phone || '—'}
              </span>
              <span className="flex items-center gap-1">
                <MapPin className="h-3.5 w-3.5" /> {client.city}
              </span>
              <span className="flex items-center gap-1">
                <CalendarDays className="h-3.5 w-3.5" /> Cliente desde {formatDate(client.createdAt)}
              </span>
            </div>
            {client.address && <p className="mt-1 text-[11.5px] text-muted">{client.address}</p>}
            {client.notes && <p className="mt-1 rounded-lg bg-canvas px-2 py-1 text-[11.5px] text-muted">{client.notes}</p>}
          </div>
          <div className="flex gap-1.5">
            <Button variant="ghost" size="sm" leftIcon={Trash2} className="text-danger hover:bg-danger-soft" onClick={remove}>
              Eliminar
            </Button>
          </div>
        </div>

        <div className="grid grid-cols-2 gap-2.5">
          <StatCard label="Servicios" value={stats.total} icon={ClipboardList} tone="brand" hint={stats.last ? `Últ. ${formatDate(stats.last)}` : 'Sin servicios'} />
          <StatCard label="Equipos" value={stats.equipment} icon={Boxes} tone="info" hint="Con código QR" />
          <StatCard label="Consumido" value={money(stats.spent)} icon={Receipt} tone="success" hint="Servicios pagados FG" />
          <StatCard label="Por cobrar" value={money(stats.pending)} icon={Wrench} tone={stats.pending ? 'warn' : 'neutral'} hint="Órdenes activas" />
        </div>
      </div>

      <div className="grid gap-4 lg:grid-cols-[1fr_1fr]">
        <SectionCard
          title="Equipos del cliente"
          description="Escanea el QR del equipo para reingresarlo sin escribir datos."
          icon={Boxes}
          action={<Badge tone="neutral">{equipment.length}</Badge>}
          bodyClassName="space-y-2"
        >
          {equipment.length === 0 ? (
            <EmptyState icon={Boxes} compact title="Sin equipos registrados" description="Se crean automáticamente al registrar una recepción." />
          ) : (
            equipment.map((eq) => {
              const history = ordersByEquipment.get(eq.id) || []
              return (
                <div key={eq.id} className="rounded-xl border border-line p-3">
                  <div className="flex items-start gap-2.5">
                    <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-brand-soft text-brand">
                      <QrCode className="h-4 w-4" />
                    </div>
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-[12.5px] font-bold text-ink">
                        {eq.type} {eq.brand} {eq.model}
                      </p>
                      <p className="text-[10.5px] text-muted">
                        <span className="font-mono">{eq.code}</span>
                        {eq.serial ? ` · S/N ${eq.serial}` : ''} · {history.length} servicio(s)
                      </p>
                    </div>
                    <div className="flex items-center gap-1">
                      <Button variant="ghost" size="xs" onClick={() => navigate(`/e/${eq.code}`)}>
                        Historial
                      </Button>
                      <Button
                        variant="soft"
                        size="xs"
                        leftIcon={PackagePlus}
                        onClick={() => navigate(`/recepcion?equipo=${eq.code}`)}
                      >
                        Reingreso
                      </Button>
                    </div>
                  </div>
                  {history[0] && (
                    <div className="mt-2 flex items-center gap-2 rounded-lg bg-canvas px-2.5 py-1.5">
                      <StatusBadge status={history[0].status} size="sm" />
                      <span className="text-[10.5px] text-muted">
                        {history[0].folio} · {formatDate(history[0].createdAt)}
                      </span>
                    </div>
                  )}
                </div>
              )
            })
          )}
        </SectionCard>

        <SectionCard
          title="Historial de servicios"
          description="Órdenes EG y FG del cliente."
          icon={ClipboardList}
          action={<Badge tone="neutral">{orders.length}</Badge>}
          bodyClassName="space-y-1.5"
        >
          {orders.length === 0 ? (
            <EmptyState icon={ClipboardList} compact title="Sin servicios" description="Aún no hay órdenes para este cliente." />
          ) : (
            orders.map((order) => (
              <button
                key={order.id}
                type="button"
                onClick={() => navigate(`/ordenes/${order.id}`)}
                className="flex w-full items-center gap-2.5 rounded-xl border border-line p-2.5 text-left transition-colors hover:border-brand/40 hover:bg-canvas/50"
              >
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-1.5">
                    <span className="font-mono text-[11.5px] font-bold text-ink">{order.folio}</span>
                    <ServiceChip type={order.type} compact />
                    <StatusBadge status={order.status} size="sm" />
                  </div>
                  <p className="mt-0.5 truncate text-[11px] text-muted">
                    {orderTitle(order)} · {formatDateTime(order.createdAt)}
                  </p>
                </div>
                <div className="shrink-0 text-right">
                  <p className="font-mono text-[12px] font-semibold text-ink">{money(orderCharge(order))}</p>
                  <p className="text-[10px] text-faint">{order.status === 'entregado' ? 'Cerrada' : 'Activa'}</p>
                </div>
                <ArrowUpRight className="h-3.5 w-3.5 shrink-0 text-faint" />
              </button>
            ))
          )}
        </SectionCard>
      </div>

      <div className="mt-4 card p-4">
        <p className="mb-2 text-[11px] font-bold uppercase tracking-wider text-faint">Datos de contacto</p>
        <div className="grid gap-2 sm:grid-cols-2">
          <InfoRow label="Documento" value={`${client.docType} ${client.docNumber || '—'}`} mono />
          <InfoRow label="Teléfono" value={client.phone || '—'} mono />
          <InfoRow label="Ciudad" value={client.city || '—'} />
          <InfoRow label="Correo" value={client.email || '—'} />
          <InfoRow label="Dirección" value={client.address || '—'} />
        </div>
      </div>

      <ClientFormModal open={editOpen} onClose={() => setEditOpen(false)} client={client} settings={settings} />
    </div>
  )
}

