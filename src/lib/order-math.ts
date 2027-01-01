import type { Order, PartItem, Settings } from './types'
import { round2 } from './utils'
import { calendarDaysBetween } from './business-days'

export function partsPriceTotal(items: PartItem[]): number {
  return round2(items.reduce((acc, item) => acc + (Number(item.qty) || 0) * (Number(item.unitPrice) || 0), 0))
}

export function partsCostTotal(items: PartItem[]): number {
  return round2(items.reduce((acc, item) => acc + (Number(item.qty) || 0) * (Number(item.unitCost) || 0), 0))
}

export function suggestedQuoteTotal(quote: Order['quote']): number {
  return round2(partsPriceTotal(quote.items) + (Number(quote.labor) || 0) - (Number(quote.discount) || 0))
}

/** Lo que se le cobra al cliente por la orden. */
export function orderCharge(order: Order): number {
  if (order.type === 'EG') return 0
  if (order.diagnosis.decision === 'accepted') {
    return round2(order.quote.agreedTotal || suggestedQuoteTotal(order.quote))
  }
  if (order.diagnosis.decision === 'rejected' || order.diagnosis.decision === 'irreparable') {
    return round2(Math.max(0, order.diagnosis.fee || 0))
  }
  return round2(order.quote.agreedTotal || suggestedQuoteTotal(order.quote))
}

export function orderPaid(order: Order): number {
  return round2((order.payments || []).reduce((acc, p) => acc + (Number(p.amount) || 0), 0))
}

export function diagnosisPaid(order: Order): number {
  return round2((order.payments || []).filter((p) => p.kind === 'diagnostico').reduce((acc, p) => acc + (Number(p.amount) || 0), 0))
}

export function orderBalance(order: Order): number {
  return round2(orderCharge(order) - orderPaid(order))
}

export function isOrderClosed(order: Order): boolean {
  return (
    Boolean(order.closedAt) ||
    order.status === 'entregado' ||
    order.status === 'no_reparado' ||
    order.status === 'cancelado' ||
    order.status === 'garantia_rechazada'
  )
}

/** Ingreso reconocido (devengado) al cierre. 0 si aún no se cierra. */
export function orderRevenue(order: Order): number {
  if (!isOrderClosed(order)) return 0
  if (order.type === 'EG') return round2(order.liquidation?.amount || 0)
  if (order.status === 'cancelado') return round2(diagnosisPaid(order))
  if (order.diagnosis.decision === 'accepted') {
    return round2(order.quote.agreedTotal || suggestedQuoteTotal(order.quote))
  }
  if (order.diagnosis.decision === 'rejected' || order.diagnosis.decision === 'irreparable') {
    return round2(Math.max(0, order.diagnosis.fee || 0))
  }
  return 0
}

export function orderCost(order: Order): number {
  if (order.type === 'EG') return 0
  if (order.diagnosis.decision !== 'accepted') return 0
  return partsCostTotal(order.quote.items)
}

export function orderTitle(order: Order): string {
  const parts = [order.equipment.brand, order.equipment.model].filter(Boolean)
  if (parts.length) return parts.join(' ')
  return order.equipment.type || 'Equipo'
}

export function daysInShop(order: Order): number {
  return calendarDaysBetween(order.createdAt, order.deliveredAt ?? new Date())
}

export interface AbandonmentInfo {
  days: number
  limit: number
  remaining: number
  level: 'ok' | 'warning' | 'over'
  isOpen: boolean
}

export function abandonmentInfo(order: Order, settings: Settings): AbandonmentInfo {
  const limit = Math.max(1, settings.operation.abandonmentDays || 30)
  const days = daysInShop(order)
  const open =
    !order.deliveredAt &&
    order.status !== 'entregado' &&
    order.status !== 'cancelado'
  const remaining = limit - days
  let level: AbandonmentInfo['level'] = 'ok'
  if (open && remaining <= 0) level = 'over'
  else if (open && remaining <= 7) level = 'warning'
  return { days, limit, remaining, level, isOpen: open }
}

export function isAbandonedOrder(order: Order, settings: Settings): boolean {
  return abandonmentInfo(order, settings).level === 'over'
}

export function isDeliveryBlocked(order: Order, settings: Settings): boolean {
  return isAbandonedOrder(order, settings) && !order.deliveryUnlockedAt
}

export function warrantyDaysFor(order: Order, settings: Settings): number {
  if (order.type === 'EG') return 0
  if (order.diagnosis.decision !== 'accepted') return 0
  return Math.max(0, settings.documents.warrantyDaysFg || 30)
}

export function quoteItemsCount(order: Order): number {
  return order.quote.items.length
}

/** Resumen legible del trabajo realizado; usa el campo explícito o los repuestos cotizados. */
export function orderWorkSummary(order: Order): string {
  if (order.workPerformed?.trim()) return order.workPerformed.trim()
  const parts = order.quote.items
    .filter((item) => item.name?.trim())
    .map((item) => `${item.qty}× ${item.name.trim()}`)
    .join(', ')
  if (parts) return order.quote.labor > 0 ? `${parts} · mano de obra` : parts
  if (order.type === 'EG') return 'Servicio técnico cubierto por garantía.'
  if (order.diagnosis.decision === 'accepted') return 'Reparación realizada según diagnóstico; sin repuestos detallados.'
  if (order.diagnosis.decision === 'rejected') return 'Diagnóstico realizado; el cliente rechazó la reparación.'
  if (order.diagnosis.decision === 'irreparable') return 'Diagnóstico realizado; equipo declarado irreparable.'
  return 'Aún sin trabajo técnico registrado.'
}

export function orderPartsSummary(order: Order): string {
  return order.quote.items
    .filter((item) => item.name?.trim())
    .map((item) => `${item.qty}× ${item.name.trim()}`)
    .join(', ')
}
