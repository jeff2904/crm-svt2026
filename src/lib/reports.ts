import type { Order, Sale, Settings, Transaction, TransactionCategory } from './types'
import { orderCost, orderRevenue, orderCharge, orderPaid, isOrderClosed } from './order-math'
import { dateKey, inDateRange, round2 } from './utils'
import { TRANSACTION_CATEGORY_LABELS } from './constants'

export interface ReportLine {
  key: string
  label: string
  amount: number
  count: number
}

export interface PnlReport {
  from: string
  to: string
  revenue: ReportLine[]
  totalRevenue: number
  directCosts: ReportLine[]
  totalDirectCosts: number
  grossProfit: number
  grossMargin: number
  operatingExpenses: ReportLine[]
  totalOperatingExpenses: number
  netProfit: number
  netMargin: number
  cashIncome: number
  cashExpense: number
  cashNet: number
  purchaseMemo: number
  orderCounts: {
    closed: number
    delivered: number
    notRepaired: number
    inProgress: number
    pendingBalance: number
  }
  salesCount: number
  ticketAverage: number
}

export function buildPnl(
  orders: Order[],
  sales: Sale[],
  transactions: Transaction[],
  settings: Settings,
  from: string,
  to: string,
): PnlReport {
  const active = orders.filter((o) => !o.deleted)
  const closed = active.filter(
    (o) => isOrderClosed(o) && inDateRange(o.closedAt || o.deliveredAt || o.updatedAt, from, to),
  )
  const salesInRange = sales.filter((s) => !s.deleted && inDateRange(s.date, from, to))
  const txsInRange = transactions.filter((t) => !t.deleted && inDateRange(t.date, from, to))

  const repairOrders = closed.filter((o) => o.type === 'FG' && o.diagnosis.decision === 'accepted')
  const diagnosisOrders = closed.filter(
    (o) => o.type === 'FG' && (o.diagnosis.decision === 'rejected' || o.diagnosis.decision === 'irreparable'),
  )
  const egOrders = closed.filter((o) => o.type === 'EG')

  const repairRevenue = round2(repairOrders.reduce((acc, o) => acc + orderRevenue(o), 0))
  const diagnosisRevenue = round2(diagnosisOrders.reduce((acc, o) => acc + orderRevenue(o), 0))
  const salesRevenue = round2(salesInRange.reduce((acc, s) => acc + s.total, 0))
  const egRevenue = round2(egOrders.reduce((acc, o) => acc + orderRevenue(o), 0))

  const revenue: ReportLine[] = [
    { key: 'reparaciones', label: 'Reparaciones (FG)', amount: repairRevenue, count: repairOrders.length },
    { key: 'diagnosticos', label: 'Diagnósticos no reembolsables', amount: diagnosisRevenue, count: diagnosisOrders.length },
    { key: 'ventas', label: 'Ventas de mostrador', amount: salesRevenue, count: salesInRange.length },
    { key: 'liquidaciones', label: 'Liquidaciones de garantía (EG)', amount: egRevenue, count: egOrders.length },
  ]
  const totalRevenue = round2(revenue.reduce((acc, r) => acc + r.amount, 0))

  const partsCost = round2(repairOrders.reduce((acc, o) => acc + orderCost(o), 0))
  const salesCost = round2(salesInRange.reduce((acc, s) => acc + s.cost, 0))
  const directCosts: ReportLine[] = [
    { key: 'repuestos', label: 'Repuestos utilizados (FG)', amount: partsCost, count: repairOrders.length },
    { key: 'costo_ventas', label: 'Costo de ventas de mostrador', amount: salesCost, count: salesInRange.length },
  ]
  const totalDirectCosts = round2(partsCost + salesCost)
  const grossProfit = round2(totalRevenue - totalDirectCosts)
  const grossMargin = totalRevenue ? round2((grossProfit / totalRevenue) * 100) : 0

  const expenseMap = new Map<TransactionCategory, { amount: number; count: number }>()
  let purchaseMemo = 0
  for (const tx of txsInRange) {
    if (tx.kind !== 'gasto') continue
    if (tx.category === 'compra_repuesto') {
      purchaseMemo += tx.amount
      continue
    }
    const bucket = expenseMap.get(tx.category) || { amount: 0, count: 0 }
    bucket.amount += tx.amount
    bucket.count += 1
    expenseMap.set(tx.category, bucket)
  }
  const operatingExpenses: ReportLine[] = Array.from(expenseMap.entries())
    .map(([category, v]) => ({
      key: category,
      label: TRANSACTION_CATEGORY_LABELS[category] || category,
      amount: round2(v.amount),
      count: v.count,
    }))
    .sort((a, b) => b.amount - a.amount)
  const totalOperatingExpenses = round2(operatingExpenses.reduce((acc, e) => acc + e.amount, 0))
  const netProfit = round2(grossProfit - totalOperatingExpenses)
  const netMargin = totalRevenue ? round2((netProfit / totalRevenue) * 100) : 0

  const cashIncome = round2(txsInRange.filter((t) => t.kind === 'ingreso').reduce((acc, t) => acc + t.amount, 0))
  const cashExpense = round2(txsInRange.filter((t) => t.kind === 'gasto').reduce((acc, t) => acc + t.amount, 0))

  const inProgress = active.filter((o) => !isOrderClosed(o))
  const pendingBalance = round2(
    inProgress.reduce((acc, o) => {
      const charge = o.type === 'FG' ? orderCharge(o) : 0
      return acc + Math.max(0, charge - orderPaid(o))
    }, 0),
  )

  const tickets = repairOrders.length + diagnosisOrders.length + salesInRange.length

  return {
    from,
    to,
    revenue,
    totalRevenue,
    directCosts,
    totalDirectCosts,
    grossProfit,
    grossMargin,
    operatingExpenses,
    totalOperatingExpenses,
    netProfit,
    netMargin,
    cashIncome,
    cashExpense,
    cashNet: round2(cashIncome - cashExpense),
    purchaseMemo: round2(purchaseMemo),
    orderCounts: {
      closed: closed.length,
      delivered: closed.filter((o) => o.status === 'entregado').length,
      notRepaired: diagnosisOrders.length,
      inProgress: inProgress.length,
      pendingBalance,
    },
    salesCount: salesInRange.length,
    ticketAverage: tickets ? round2(totalRevenue / tickets) : 0,
  }
}

export interface DayPoint {
  key: string
  label: string
  income: number
  expense: number
  repairRevenue: number
}

export function dailySeries(
  transactions: Transaction[],
  orders: Order[],
  days: number,
  todayKeyValue: string,
): DayPoint[] {
  const points: DayPoint[] = []
  const activeTxs = transactions.filter((t) => !t.deleted)
  const activeOrders = orders.filter((o) => !o.deleted && isOrderClosed(o))
  for (let i = days - 1; i >= 0; i--) {
    const d = new Date(`${todayKeyValue}T12:00:00`)
    d.setDate(d.getDate() - i)
    const key = dateKey(d)
    const txs = activeTxs.filter((t) => dateKey(t.date) === key)
    const closed = activeOrders.filter((o) => dateKey(o.closedAt || o.deliveredAt || '') === key)
    points.push({
      key,
      label: new Intl.DateTimeFormat('es-PE', { weekday: 'short', timeZone: 'America/Lima' }).format(d),
      income: round2(txs.filter((t) => t.kind === 'ingreso').reduce((acc, t) => acc + t.amount, 0)),
      expense: round2(txs.filter((t) => t.kind === 'gasto').reduce((acc, t) => acc + t.amount, 0)),
      repairRevenue: round2(closed.reduce((acc, o) => acc + orderRevenue(o), 0)),
    })
  }
  return points
}

export function revenueByCategory(transactions: Transaction[], from: string, to: string): ReportLine[] {
  const map = new Map<string, { amount: number; count: number }>()
  for (const tx of transactions) {
    if (tx.deleted || tx.kind !== 'ingreso' || !inDateRange(tx.date, from, to)) continue
    const bucket = map.get(tx.category) || { amount: 0, count: 0 }
    bucket.amount += tx.amount
    bucket.count += 1
    map.set(tx.category, bucket)
  }
  return Array.from(map.entries()).map(([key, v]) => ({
    key,
    label: TRANSACTION_CATEGORY_LABELS[key as TransactionCategory] || key,
    amount: round2(v.amount),
    count: v.count,
  }))
}

export function topProducts(sales: Sale[], from: string, to: string, limit = 5) {
  const map = new Map<string, { name: string; qty: number; revenue: number }>()
  for (const sale of sales) {
    if (sale.deleted || !inDateRange(sale.date, from, to)) continue
    for (const item of sale.items) {
      const bucket = map.get(item.name) || { name: item.name, qty: 0, revenue: 0 }
      bucket.qty += item.qty
      bucket.revenue += item.qty * item.unitPrice
      map.set(item.name, bucket)
    }
  }
  return Array.from(map.values())
    .map((v) => ({ ...v, revenue: round2(v.revenue) }))
    .sort((a, b) => b.revenue - a.revenue)
    .slice(0, limit)
}

export function cashByMethod(transactions: Transaction[], from: string, to: string) {
  const map = new Map<string, { income: number; expense: number }>()
  for (const tx of transactions) {
    if (tx.deleted || !inDateRange(tx.date, from, to)) continue
    const bucket = map.get(tx.method) || { income: 0, expense: 0 }
    if (tx.kind === 'ingreso') bucket.income += tx.amount
    else bucket.expense += tx.amount
    map.set(tx.method, bucket)
  }
  return Array.from(map.entries()).map(([method, v]) => ({
    method,
    income: round2(v.income),
    expense: round2(v.expense),
    net: round2(v.income - v.expense),
  }))
}

export function topBrands(orders: Order[], from: string, to: string, limit = 6) {
  const map = new Map<string, number>()
  for (const order of orders) {
    if (order.deleted || !inDateRange(order.createdAt, from, to)) continue
    const brand = order.equipment.brand?.trim() || 'Sin marca'
    map.set(brand, (map.get(brand) || 0) + 1)
  }
  return Array.from(map.entries())
    .map(([brand, count]) => ({ brand, count }))
    .sort((a, b) => b.count - a.count)
    .slice(0, limit)
}
