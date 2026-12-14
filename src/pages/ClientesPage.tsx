import { useMemo, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { useLiveQuery } from 'dexie-react-hooks'
import {
  ArrowUpRight,
  MessageCircle,
  PackagePlus,
  Pencil,
  Phone,
  Search,
  UserPlus,
  UserRound,
  Users,
} from 'lucide-react'
import { db } from '../lib/db'
import type { Client } from '../lib/types'
import { deleteClient } from '../lib/clients'
import { cn, formatDate, normalizeSearch, onlyDigits } from '../lib/utils'
import { useSettings } from '../providers/SettingsProvider'
import { useToast } from '../components/ui/Toast'
import { useConfirm } from '../components/ui/Modal'
import { PageHeader, StatCard, EmptyState, Avatar, Badge, Menu } from '../components/ui/Misc'
import { Button } from '../components/ui/Button'
import { SearchInput } from '../components/ui/Field'
import { ClientFormModal } from '../components/clients/ClientFormModal'

export default function ClientesPage() {
  const { settings } = useSettings()
  const navigate = useNavigate()
  const toast = useToast()
  const confirm = useConfirm()
  const [query, setQuery] = useState('')
  const [formOpen, setFormOpen] = useState(false)
  const [editing, setEditing] = useState<Client | null>(null)
  const [sort, setSort] = useState<'recent' | 'name' | 'orders'>('recent')

  const clients = useLiveQuery(async () => (await db.clients.toArray()).filter((c) => !c.deleted), []) ?? []
  const orders = useLiveQuery(async () => (await db.orders.toArray()).filter((o) => !o.deleted), []) ?? []
  const equipment = useLiveQuery(async () => (await db.equipment.toArray()).filter((e) => !e.deleted), []) ?? []

  const stats = useMemo(() => {
    const map = new Map<string, { orders: number; equipment: number; last?: string; spent: number }>()
    for (const client of clients) map.set(client.id, { orders: 0, equipment: 0, spent: 0 })
    for (const eq of equipment) {
      const row = map.get(eq.clientId)
      if (row) row.equipment += 1
    }
    for (const order of orders) {
      const row = map.get(order.clientId)
      if (!row) continue
      row.orders += 1
      if (!row.last || order.createdAt > row.last) row.last = order.createdAt
      if (order.status === 'entregado' && order.type === 'FG') row.spent += order.quote.agreedTotal
    }
    return map
  }, [clients, equipment, orders])

  const filtered = useMemo(() => {
    const q = normalizeSearch(query)
    const digits = onlyDigits(query)
    const rows = clients.filter((client) => {
      if (!q) return true
      return (
        normalizeSearch(client.name).includes(q) ||
        client.docNumber.includes(digits) ||
        client.phone.includes(digits) ||
        (q.length >= 2 && normalizeSearch(client.city).includes(q))
      )
    })
    return rows.sort((a, b) => {
      if (sort === 'name') return a.name.localeCompare(b.name)
      if (sort === 'orders') return (stats.get(b.id)?.orders || 0) - (stats.get(a.id)?.orders || 0)
      const lastA = stats.get(a.id)?.last || a.createdAt
      const lastB = stats.get(b.id)?.last || b.createdAt
      return lastB.localeCompare(lastA)
    })
  }, [clients, query, sort, stats])

  const openNew = () => {
    setEditing(null)
    setFormOpen(true)
  }

  const remove = async (client: Client) => {
    const statsRow = stats.get(client.id)
    if (statsRow?.orders) {
      toast.warning('No se puede eliminar', 'El cliente tiene órdenes asociadas. Conserva el historial.')
      return
    }
    const ok = await confirm({
      title: '¿Eliminar cliente?',
      description: `${client.name} se ocultará de la lista. Sus equipos sin órdenes quedarán sin cliente visible.`,
      tone: 'danger',
      confirmText: 'Eliminar',
      icon: UserRound,
    })
    if (!ok) return
    await deleteClient(client.id)
    toast.success('Cliente eliminado')
  }

  const thisMonth = new Date().toISOString().slice(0, 7)

  return (
    <div className="anim-fade-up">
      <PageHeader
        title="Clientes"
        subtitle="Historial de clientes, equipos y servicios sin depender de internet."
        icon={Users}
        actions={
          <Button leftIcon={UserPlus} onClick={openNew}>
            Nuevo cliente
          </Button>
        }
      />

      <div className="mb-4 grid grid-cols-2 gap-2.5 lg:grid-cols-4">
        <StatCard label="Clientes registrados" value={clients.length} icon={Users} hint="Base local" tone="brand" />
        <StatCard
          label="Recurrentes"
          value={clients.filter((c) => (stats.get(c.id)?.orders || 0) > 1).length}
          icon={UserPlus}
          hint="Más de un servicio"
          tone="success"
        />
        <StatCard
          label="Nuevos este mes"
          value={clients.filter((c) => c.createdAt.slice(0, 7) === thisMonth).length}
          icon={UserRound}
          hint="Alta de clientes"
          tone="info"
        />
        <StatCard
          label="Equipos registrados"
          value={equipment.length}
          icon={PackagePlus}
          hint="Con código QR"
          tone="neutral"
        />
      </div>

      <div className="card mb-3 flex flex-col gap-2 p-3 sm:flex-row sm:items-center">
        <SearchInput value={query} onValueChange={setQuery} placeholder="Buscar por nombre, DNI, RUC o teléfono⬦" className="flex-1" />
        <div className="flex gap-1.5">
          {(
            [
              { value: 'recent', label: 'Recientes' },
              { value: 'orders', label: 'Más servicios' },
              { value: 'name', label: 'A-Z' },
            ] as const
          ).map((option) => (
            <button
              key={option.value}
              type="button"
              onClick={() => setSort(option.value)}
              className={cn(
                'rounded-lg border px-2.5 py-1.5 text-[11.5px] font-semibold transition-colors',
                sort === option.value ? 'border-brand bg-brand-soft text-brand' : 'border-line text-muted hover:text-ink',
              )}
            >
              {option.label}
            </button>
          ))}
        </div>
      </div>

      {filtered.length === 0 ? (
        <div className="card">
          <EmptyState
            icon={Users}
            title={query ? 'Sin resultados' : 'Aún no hay clientes'}
            description={query ? 'Prueba con otro nombre, documento o teléfono.' : 'Registra tu primer cliente desde una recepción o con el botón Nuevo cliente.'}
            action={
              <Button leftIcon={UserPlus} onClick={openNew}>
                Nuevo cliente
              </Button>
            }
          />
        </div>
      ) : (
        <div className="grid gap-2.5 sm:grid-cols-2">
          {filtered.map((client) => {
            const row = stats.get(client.id)
            return (
              <div key={client.id} className="card p-3.5 transition-shadow hover:shadow-pop">
                <div className="flex items-start gap-3">
                  <Avatar name={client.name} />
                  <div className="min-w-0 flex-1">
                    <button type="button" onClick={() => navigate(`/clientes/${client.id}`)} className="block max-w-full text-left">
                      <p className="truncate text-[13.5px] font-bold text-ink">{client.name}</p>
                      <p className="truncate text-[11px] text-muted">
                        {client.docType} {client.docNumber || '—'} · {client.city}
                      </p>
                    </button>
                    <div className="mt-1.5 flex flex-wrap items-center gap-1">
                      <Badge tone="neutral">{row?.orders || 0} órdenes</Badge>
                      <Badge tone={row?.equipment ? 'brand' : 'neutral'}>{row?.equipment || 0} equipos</Badge>
                      {row?.last && <span className="text-[10.5px] text-faint">Últ. {formatDate(row.last)}</span>}
                    </div>
                  </div>
                  <Menu
                    label="Acciones del cliente"
                    items={[
                      { label: 'Ver ficha', icon: ArrowUpRight, onClick: () => navigate(`/clientes/${client.id}`) },
                      { label: 'Editar', icon: Pencil, onClick: () => { setEditing(client); setFormOpen(true) } },
                      {
                        label: 'Nueva recepción',
                        icon: PackagePlus,
                        onClick: () => navigate(`/recepcion?cliente=${client.id}`),
                      },
                      { label: 'Eliminar', icon: UserRound, onClick: () => void remove(client), danger: true, separator: true },
                    ]}
                  />
                </div>
                <div className="mt-3 flex items-center gap-1.5 border-t border-line pt-2.5">
                  {client.phone && (
                    <a
                      href={`tel:${client.phone}`}
                      className="inline-flex items-center gap-1 rounded-lg px-2 py-1 text-[11px] font-medium text-muted hover:bg-canvas hover:text-ink"
                    >
                      <Phone className="h-3 w-3" /> {client.phone}
                    </a>
                  )}
                  <button
                    type="button"
                    onClick={() =>
                      window.open(
                        `https://wa.me/${settings.integrations.whatsappCountry}${client.phone.replace(/\D/g, '')}?text=${encodeURIComponent(
                          `Hola ${client.name.split(' ')[0]}, le escribimos de ${settings.business.name}.`,
                        )}`,
                        '_blank',
                      )
                    }
                    disabled={!client.phone}
                    className="inline-flex items-center gap-1 rounded-lg px-2 py-1 text-[11px] font-medium text-muted hover:bg-canvas hover:text-ink disabled:opacity-40"
                  >
                    <MessageCircle className="h-3 w-3" /> WhatsApp
                  </button>
                  <Button
                    variant="ghost"
                    size="xs"
                    className="ml-auto"
                    leftIcon={PackagePlus}
                    onClick={() => navigate(`/recepcion?cliente=${client.id}`)}
                  >
                    Recepción
                  </Button>
                </div>
              </div>
            )
          })}
        </div>
      )}

      <ClientFormModal
        open={formOpen}
        onClose={() => setFormOpen(false)}
        client={editing}
        settings={settings}
        onSaved={() => toast.success('Cliente guardado')}
      />
    </div>
  )
}

