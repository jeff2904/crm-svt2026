import { useEffect, useRef, useState } from 'react'
import {
  ArrowUpRight,
  CircleAlert,
  CircleCheck,
  History,
  PackageSearch,
  QrCode,
  ScanLine,
  ShieldCheck,
  Undo2,
  Wrench,
} from 'lucide-react'
import type { Order, Settings } from '../../lib/types'
import { db } from '../../lib/db'
import { findEquipmentByCode, getEquipmentOrders } from '../../lib/orders'
import { orderWorkSummary } from '../../lib/order-math'
import { equipmentUrl } from '../../lib/links'
import { cn, formatDate } from '../../lib/utils'
import { Field, Input } from '../../components/ui/Field'
import { Button } from '../../components/ui/Button'
import { Badge, StatusBadge } from '../../components/ui/Misc'
import type { IntakeFormState, StepErrors } from './types'
import { ScanEquipmentModal } from './ScanEquipmentModal'

export function EquipmentStep({
  form,
  update,
  settings,
  errors,
}: {
  form: IntakeFormState
  update: (patch: Partial<IntakeFormState>) => void
  settings: Settings
  errors: StepErrors
}) {
  const [scanOpen, setScanOpen] = useState(false)
  const [history, setHistory] = useState<Order[]>([])
  const [ownerName, setOwnerName] = useState<string | null>(null)
  const [lookup, setLookup] = useState<'idle' | 'loading' | 'found' | 'missing' | 'error'>('idle')
  const [message, setMessage] = useState<string | null>(null)
  const lastTried = useRef('')

  const loadHistory = async (equipmentId: string) => {
    const orders = await getEquipmentOrders(equipmentId)
    setHistory(orders)
    const equipment = await db.equipment.get(equipmentId)
    if (equipment) {
      const owner = await db.clients.get(equipment.clientId)
      setOwnerName(owner?.name ?? null)
    }
  }

  useEffect(() => {
    if (form.equipmentId) void loadHistory(form.equipmentId)
    else {
      setHistory([])
      setOwnerName(null)
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [form.equipmentId])

  const handleCode = async (raw: string) => {
    const code = raw.trim().toUpperCase()
    if (!code) return
    setLookup('loading')
    setMessage(null)
    lastTried.current = code
    try {
      const equipment = await findEquipmentByCode(code)
      if (!equipment) {
        update({ equipmentId: undefined, equipmentCode: code, reentry: false })
        setLookup('missing')
        setMessage(`No existe el equipo ${code}. Se registrará uno nuevo con un correlativo EQ si continúas.`)
        setHistory([])
        setOwnerName(null)
        return
      }
      update({
        equipmentId: equipment.id,
        equipmentCode: equipment.code,
        equipmentType: equipment.type,
        brand: equipment.brand,
        model: equipment.model,
        serial: equipment.serial,
        reentry: true,
      })
      setLookup('found')
      setMessage(null)
      await loadHistory(equipment.id)
    } catch (error) {
      setLookup('error')
      setMessage(error instanceof Error ? error.message : 'No se pudo buscar el equipo.')
    }
  }

  useEffect(() => {
    if (
      form.equipmentCode &&
      !form.equipmentId &&
      form.equipmentCode !== lastTried.current &&
      /^EQ-\d{4}-\d+$/i.test(form.equipmentCode)
    ) {
      void handleCode(form.equipmentCode)
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  const clearEquipment = () => {
    update({
      equipmentId: undefined,
      equipmentCode: '',
      equipmentType: '',
      brand: '',
      model: '',
      serial: '',
      reentry: false,
    })
    setHistory([])
    setOwnerName(null)
    setLookup('idle')
    setMessage(null)
    lastTried.current = ''
  }

  const nextCode = `${settings.counters.EQ.prefix || 'EQ'}-${new Date().getFullYear()}-${String(
    Math.max(1, settings.counters.EQ.next),
  ).padStart(Math.max(1, settings.counters.EQ.padding || 4), '0')}`

  return (
    <div className="space-y-4">
      <div className="grid gap-3 sm:grid-cols-2">
        {(['EG', 'FG'] as const).map((type) => {
          const active = form.serviceType === type
          const meta =
            type === 'EG'
              ? {
                  icon: ShieldCheck,
                  title: 'En garantía',
                  code: 'EG',
                  description: 'Cubierto por garantía del fabricante o tienda.',
                  detail: 'Costo al cliente: S/ 0.00',
                }
              : {
                  icon: Wrench,
                  title: 'Fuera de garantía',
                  code: 'FG',
                  description: 'Servicio particular con diagnóstico y cotización.',
                  detail: `Diagnóstico: S/ ${settings.pricing.diagnosticFee.toFixed(2)}`,
                }
          const Icon = meta.icon
          return (
            <button
              key={type}
              type="button"
              onClick={() => update({ serviceType: type })}
              className={cn(
                'group relative overflow-hidden rounded-2xl border-2 p-4 text-left transition-all',
                active
                  ? type === 'EG'
                    ? 'border-eg bg-eg-soft'
                    : 'border-fg bg-fg-soft'
                  : 'border-line bg-surface hover:border-line-strong',
              )}
            >
              <div className="flex items-start justify-between gap-2">
                <div
                  className={cn(
                    'flex h-10 w-10 items-center justify-center rounded-xl',
                    type === 'EG' ? 'bg-eg text-white' : 'bg-fg text-white',
                  )}
                >
                  <Icon className="h-5 w-5" />
                </div>
                <div className="flex items-center gap-1.5">
                  <Badge tone={type === 'EG' ? 'success' : 'info'}>{meta.code}</Badge>
                  {active && <CircleCheck className={cn('h-4 w-4', type === 'EG' ? 'text-eg' : 'text-fg')} />}
                </div>
              </div>
              <p className="mt-3 text-[14px] font-bold text-ink">{meta.title}</p>
              <p className="mt-0.5 text-[11.5px] leading-relaxed text-muted">{meta.description}</p>
              <p className={cn('mt-2 text-[11.5px] font-bold', type === 'EG' ? 'text-eg' : 'text-fg')}>{meta.detail}</p>
              <span className="pointer-events-none absolute -bottom-6 -right-4 font-display text-[68px] font-black text-ink/[0.03]">
                {meta.code}
              </span>
            </button>
          )
        })}
      </div>

      <div className="card p-4 sm:p-5">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="flex items-start gap-2.5">
            <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-brand-soft text-brand">
              <QrCode className="h-[18px] w-[18px]" />
            </div>
            <div>
              <h3 className="text-[13.5px] font-bold text-ink">Código QR del activo</h3>
              <p className="text-[11.5px] text-muted">Escanea la etiqueta adhesiva o escribe el código EQ.</p>
            </div>
          </div>
          <div className="flex items-center gap-2">
            <Button variant="secondary" size="sm" leftIcon={ScanLine} onClick={() => setScanOpen(true)}>
              Escanear
            </Button>
            <Button
              variant="soft"
              size="sm"
              leftIcon={PackageSearch}
              loading={lookup === 'loading'}
              onClick={() => void handleCode(form.equipmentCode)}
              disabled={!form.equipmentCode.trim()}
            >
              Buscar
            </Button>
          </div>
        </div>

        <div className="mt-3 grid gap-2 sm:grid-cols-[1fr_auto] sm:items-end">
          <Field label="Código EQ" hint={`Si es equipo nuevo se asignará ${nextCode}.`}>
            <Input
              value={form.equipmentCode}
              onChange={(e) => update({ equipmentCode: e.target.value.toUpperCase() })}
              placeholder={nextCode}
              className="font-mono uppercase"
              onKeyDown={(e) => {
                if (e.key === 'Enter') {
                  e.preventDefault()
                  void handleCode(form.equipmentCode)
                }
              }}
            />
          </Field>
          <Button variant="ghost" size="md" leftIcon={Undo2} onClick={clearEquipment}>
            Nuevo equipo
          </Button>
        </div>

        {lookup === 'found' && (
          <div className="mt-2 flex items-start gap-2 rounded-xl border border-warn/30 bg-warn-soft px-3 py-2.5">
            <History className="mt-0.5 h-4 w-4 shrink-0 text-warn" />
            <div className="min-w-0 flex-1">
              <p className="text-[12px] font-bold text-warn">Reingreso detectado</p>
              <p className="text-[11.5px] text-muted">
                {history.length > 0
                  ? `Este equipo tiene ${history.length} servicio(s) previo(s).`
                  : 'Equipo registrado previamente.'}
                {ownerName && ` Registrado a nombre de ${ownerName}.`}
              </p>
            </div>
          </div>
        )}
        {lookup === 'missing' && message && (
          <div className="mt-2 flex items-start gap-2 rounded-xl border border-info/25 bg-info-soft px-3 py-2.5">
            <CircleAlert className="mt-0.5 h-4 w-4 shrink-0 text-info" />
            <p className="text-[11.5px] text-muted">{message}</p>
          </div>
        )}
        {lookup === 'error' && message && (
          <div className="mt-2 flex items-start gap-2 rounded-xl border border-danger/25 bg-danger-soft px-3 py-2.5">
            <CircleAlert className="mt-0.5 h-4 w-4 shrink-0 text-danger" />
            <p className="text-[11.5px] text-muted">{message}</p>
          </div>
        )}

        {history.length > 0 && (
          <div className="mt-3 rounded-xl border border-line">
            <div className="flex items-center justify-between gap-2 border-b border-line px-3 py-2">
              <p className="text-[11px] font-bold uppercase tracking-wider text-faint">Historial del equipo</p>
              <button
                type="button"
                onClick={() => window.open(equipmentUrl(form.equipmentCode), '_blank', 'noopener')}
                className="inline-flex items-center gap-1 text-[10.5px] font-semibold text-brand hover:underline"
              >
                Ver completo <ArrowUpRight className="h-3 w-3" />
              </button>
            </div>
            {history[0] && (
              <div className="border-b border-line bg-canvas/50 px-3 py-2.5">
                <p className="text-[9.5px] font-bold uppercase tracking-wider text-faint">Último servicio · {formatDate(history[0].createdAt)}</p>
                <p className="mt-0.5 text-[11.5px] text-ink">
                  <span className="font-semibold">Falla:</span> {history[0].issue || '—'}
                </p>
                <p className="mt-0.5 text-[11.5px] text-muted">
                  <span className="font-semibold text-ink">Trabajo:</span> {orderWorkSummary(history[0])}
                </p>
              </div>
            )}
            <div className="divide-y divide-line">
              {history.slice(0, 4).map((order) => (
                <div key={order.id} className="flex items-center gap-2 px-3 py-2">
                  <span className="font-mono text-[11.5px] font-bold text-ink">{order.folio}</span>
                  <span className="text-[11px] text-muted">{formatDate(order.createdAt)}</span>
                  <span className="ml-auto">
                    <StatusBadge status={order.status} size="sm" />
                  </span>
                </div>
              ))}
            </div>
          </div>
        )}
      </div>

      <div className="card p-4 sm:p-5">
        <h3 className="mb-3 flex items-center gap-2 text-[13px] font-bold text-ink">
          <Wrench className="h-4 w-4 text-brand" /> Datos del equipo
        </h3>
        <div className="grid gap-3 sm:grid-cols-2">
          <Field label="Tipo de equipo" required error={errors.equipmentType}>
            <Input
              value={form.equipmentType}
              onChange={(e) => update({ equipmentType: e.target.value })}
              list="equipment-type-options"
              placeholder="Televisor, laptop, impresora…"
              invalid={Boolean(errors.equipmentType)}
            />
            <datalist id="equipment-type-options">
              {settings.operation.equipmentTypes.map((type) => (
                <option key={type} value={type} />
              ))}
            </datalist>
          </Field>
          <Field label="Marca" required error={errors.brand} hint="Catálogo editable en Ajustes.">
            <Input
              value={form.brand}
              onChange={(e) => update({ brand: e.target.value })}
              list="equipment-brand-options"
              placeholder="TCL, Philips, AOC…"
              invalid={Boolean(errors.brand)}
            />
            <datalist id="equipment-brand-options">
              {settings.operation.brands.map((brand) => (
                <option key={brand} value={brand} />
              ))}
            </datalist>
          </Field>
          <Field label="Modelo">
            <Input value={form.model} onChange={(e) => update({ model: e.target.value })} placeholder="Ej. 43S6500" />
          </Field>
          <Field label="Número de serie" hint="Opcional, pero recomendable para garantías.">
            <Input
              value={form.serial}
              onChange={(e) => update({ serial: e.target.value.toUpperCase() })}
              placeholder="Serie del fabricante"
              className="font-mono uppercase"
            />
          </Field>
        </div>
        <div className="mt-3 flex items-center justify-between gap-3 rounded-xl bg-canvas px-3 py-2.5">
          <div>
            <p className="text-[12px] font-semibold text-ink">Marcar como reingreso</p>
            <p className="text-[11px] text-muted">Actívalo si el equipo ya fue atendido antes, aunque no tengas su QR.</p>
          </div>
          <button
            type="button"
            role="switch"
            aria-checked={form.reentry}
            onClick={() => update({ reentry: !form.reentry })}
            className={cn(
              'relative h-6 w-11 shrink-0 rounded-full transition-colors',
              form.reentry ? 'bg-brand' : 'bg-line-strong',
            )}
          >
            <span
              className={cn(
                'absolute left-0.5 top-0.5 h-5 w-5 rounded-full bg-white shadow transition-transform',
                form.reentry ? 'translate-x-5' : 'translate-x-0',
              )}
            />
          </button>
        </div>
      </div>

      <ScanEquipmentModal open={scanOpen} onClose={() => setScanOpen(false)} onFound={(code) => void handleCode(code)} />
    </div>
  )
}
