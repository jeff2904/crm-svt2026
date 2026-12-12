import type { Order, PaymentMethod, Transaction, TransactionCategory } from './types'
import { nowIso, round2, uuid } from './utils'

export interface NewTransactionInput {
  date?: string
  kind: 'ingreso' | 'gasto'
  category: TransactionCategory
  method: PaymentMethod
  amount: number
  description: string
  orderId?: string
  orderFolio?: string
  saleId?: string
  saleFolio?: string
}

export function makeTransaction(input: NewTransactionInput): Transaction {
  const now = nowIso()
  return {
    id: uuid(),
    date: input.date || now,
    kind: input.kind,
    category: input.category,
    method: input.method,
    amount: round2(Math.abs(input.amount)),
    description: input.description,
    orderId: input.orderId,
    orderFolio: input.orderFolio,
    saleId: input.saleId,
    saleFolio: input.saleFolio,
    createdAt: now,
    updatedAt: now,
  }
}

export function paymentTransaction(order: Order, amount: number, method: PaymentMethod, kind: 'diagnostico' | 'reparacion' | 'abono' | 'otro'): Transaction {
  const label =
    kind === 'diagnostico'
      ? 'Diagnóstico'
      : kind === 'abono'
        ? 'Abono'
        : kind === 'otro'
          ? 'Cobro'
          : 'Reparación'
  return makeTransaction({
    kind: 'ingreso',
    category: kind === 'diagnostico' ? 'diagnostico' : kind === 'abono' ? 'abono' : 'reparacion',
    method,
    amount,
    description: `${label} · ${order.folio} · ${order.equipment.brand} ${order.equipment.model}`.trim(),
    orderId: order.id,
    orderFolio: order.folio,
  })
}
