import { useState } from 'react'
import { ChevronDown, ClipboardList, Wrench } from 'lucide-react'
import type { Order } from '../../lib/types'
import {
  diagnosisPaid,
  orderBalance,
  orderCharge,
  orderPaid,
  orderWorkSummary,
} from '../../lib/order-math'
import { formatDate, formatDateTime, money } from '../../lib/utils'
import { Badge, InfoRow, ServiceChip, StatusBadge } from '../ui/Misc'
import { Button } from '../ui/Button'
import { cn } from '../../lib/utils'

const DECISION_LABEL: Record<Order['diagnosis']['decision'], string> = {
  pending: 'Diagnóstico pendiente',
  accepted: 'Reparación aceptada',
  rejected: 'Reparación rechazada',
  irreparable: 'Equipo irreparable',
}

export function OrderHistoryItem({
  order,
  defaultOpen = false,
  onOpen,
}: {
  order: Order
  defaultOpen?: boolean
  onOpen?: () => void
}) {
  const [open, setOpen] = useState(defaultOpen)
  const work = orderWorkSummary(order)
  const charge = orderCharge(order)
  const paid = orderPaid(order)
  const balance = orderBalance(order)
  const hasDetails =
    Boolean(order.issue) ||
    Boolean(work) ||
    order.quote.items.length > 0 ||
    Boolean(order.repairTechnician) ||
    Boolean(order.warrantyUntil) ||
    Boolean(order.notes)

  return (
    <details
      open={open}
      onToggle={(event) => setOpen(event.currentTarget.open)}
      className="group rounded-xl border border-line bg-surface transition-colors open:border-brand/30"
    >
      <summary className="flex cursor-pointer list-none items-center gap-3 p-3 [&::-webkit-details-marker]:hidden">
        <div
          className={cn(
            'flex h-9 w-9 shrink-0 items-center justify-center rounded-xl',
            order.type === 'EG' ? 'bg-eg-soft text-eg' : 'bg-fg-soft text-fg',
          )}
        >
          <Wrench className="h-4 w-4" />
        </div>
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-1.5">
            <span className="font-mono text-[11.5px] font-bold text-ink">{order.folio}</span>
            <ServiceChip type={order.type} compact />
            <StatusBadge status={order.status} size="sm" />
          </div>
          <p className="mt-0.5 truncate text-[11.5px] text-muted">
            {formatDate(order.createdAt)} · {order.issue || 'Sin falla descrita'}
          </p>
        </div>
        <div className="shrink-0 text-right">
          <p className="font-mono text-[12px] font-semibold text-ink">{money(charge)}</p>
          <p className="text-[10px] text-faint">{order.type === 'EG' ? 'Garantía' : 'Particular'}</p>
        </div>
        <ChevronDown className="h-4 w-4 shrink-0 text-faint transition-transform group-open:rotate-180" />
      </summary>

      {hasDetails && (
        <div className="space-y-3 border-t border-line px-3.5 py-3">
          <div className="grid gap-3 sm:grid-cols-2">
            <div>
              <p className="text-[10px] font-bold uppercase tracking-wider text-faint">Falla reportada</p>
              <p className="mt-0.5 text-[12px] leading-relaxed text-ink">{order.issue || 'Sin detalle.'}</p>
            </div>
            <div>
              <p className="text-[10px] font-bold uppercase tracking-wider text-faint">Trabajo realizado</p>
              <p className="mt-0.5 text-[12px] leading-relaxed text-ink">{work}</p>
            </div>
          </div>

          {order.quote.items.length > 0 && (
            <div className="overflow-hidden rounded-lg border border-line">
              <table className="w-full text-[11.5px]">
                <thead className="bg-canvas text-[9.5px] uppercase tracking-wider text-faint">
                  <tr>
                    <th className="px-2.5 py-1.5 text-left font-bold">Repuesto / trabajo</th>
                    <th className="px-2 py-1.5 text-center font-bold">Cant.</th>
                    <th className="px-2.5 py-1.5 text-right font-bold">Precio</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-line">
                  {order.quote.items.map((item) => (
                    <tr key={item.id}>
                      <td className="px-2.5 py-1.5 text-ink">{item.name}</td>
                      <td className="px-2 py-1.5 text-center font-mono text-muted">{item.qty}</td>
                      <td className="px-2.5 py-1.5 text-right font-mono text-ink">{money(item.unitPrice)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}

          <div className="grid gap-x-6 gap-y-0 sm:grid-cols-2">
            <InfoRow label="Diagnóstico" value={`${money(order.diagnosis.fee)} · ${DECISION_LABEL[order.diagnosis.decision]}`} />
            <InfoRow label="Pagado" value={money(paid)} mono />
            <InfoRow label="Saldo" value={money(Math.max(0, balance))} mono />
            <InfoRow label="Técnico" value={order.repairTechnician || '—'} />
            {order.deliveredAt && <InfoRow label="Entregado" value={formatDateTime(order.deliveredAt)} />}
            {order.warrantyUntil && <InfoRow label="Garantía hasta" value={formatDate(order.warrantyUntil)} />}
          </div>

          {order.deliveryObservations && (
            <p className="rounded-lg bg-canvas px-2.5 py-2 text-[11px] leading-relaxed text-muted">
              <strong className="text-ink">Entrega:</strong> {order.deliveryObservations}
            </p>
          )}
          {order.notes && (
            <p className="rounded-lg bg-canvas px-2.5 py-2 text-[11px] leading-relaxed text-muted">
              <strong className="text-ink">Notas internas:</strong> {order.notes}
            </p>
          )}

          <div className="flex items-center justify-between gap-2 border-t border-line pt-2.5">
            <div className="flex items-center gap-1.5">
              {order.diagnosis.chargedAtIntake && diagnosisPaid(order) > 0 && (
                <Badge tone="info">Diagnóstico abonado {money(diagnosisPaid(order))}</Badge>
              )}
            </div>
            {onOpen && (
              <Button variant="secondary" size="sm" leftIcon={ClipboardList} onClick={onOpen}>
                Ver orden completa
              </Button>
            )}
          </div>
        </div>
      )}
    </details>
  )
}
