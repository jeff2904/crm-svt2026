import { db } from './db'
import type { CashSession, PaymentMethod, Transaction, TransactionCategory } from './types'
import { dateKey, nowIso, notifyDataChange, round2, todayKey, uuid } from './utils'
import { makeTransaction } from './ledger'

export interface CashSummary {
  date: string
  openingCash: number
  income: number
  expense: number
  net: number
  byMethod: { method: PaymentMethod; income: number; expense: number; net: number }[]
  cashIncome: number
  cashExpense: number
  expectedCash: number
  countedCash: number | null
  difference: number | null
  transactionCount: number
  closedAt: string | null
}

export async function getCashSession(date: string): Promise<CashSession | undefined> {
  const rows = await db.cashSessions.where('date').equals(date).toArray()
  return rows.find((r) => !r.deleted)
}

export async function openCashSession(date: string, openingCash: number, notes = ''): Promise<CashSession> {
  const existing = await getCashSession(date)
  const now = nowIso()
  if (existing) {
    const next: CashSession = {
      ...existing,
      openingCash: round2(openingCash),
      notes,
      updatedAt: now,
    }
    await db.cashSessions.put(next)
    notifyDataChange()
    return next
  }
  const session: CashSession = {
    id: uuid(),
    date,
    openingCash: round2(openingCash),
    countedCash: null,
    closedAt: null,
    notes,
    createdAt: now,
    updatedAt: now,
  }
  await db.cashSessions.put(session)
  notifyDataChange()
  return session
}

export async function closeCashSession(date: string, countedCash: number, notes = ''): Promise<void> {
  const existing = await getCashSession(date)
  const now = nowIso()
  if (existing) {
    await db.cashSessions.put({
      ...existing,
      countedCash: round2(countedCash),
      closedAt: now,
      notes: notes || existing.notes,
      updatedAt: now,
    })
    notifyDataChange()
    return
  }
  await db.cashSessions.put({
    id: uuid(),
    date,
    openingCash: 0,
    countedCash: round2(countedCash),
    closedAt: now,
    notes,
    createdAt: now,
    updatedAt: now,
  })
  notifyDataChange()
}

export async function addManualTransaction(input: {
  date: string
  kind: 'ingreso' | 'gasto'
  category: TransactionCategory
  method: PaymentMethod
  amount: number
  description: string
}): Promise<Transaction> {
  const amount = round2(Number(input.amount) || 0)
  if (amount <= 0) throw new Error('El monto debe ser mayor a cero.')
  if (!input.description.trim()) throw new Error('Describe el movimiento.')
  const tx = makeTransaction({
    kind: input.kind,
    category: input.category,
    method: input.method,
    amount,
    description: input.description.trim(),
    date: input.date === todayKey() ? nowIso() : new Date(`${input.date}T12:00:00`).toISOString(),
  })
  await db.transactions.add(tx)
  notifyDataChange()
  return tx
}

export async function deleteTransaction(id: string): Promise<void> {
  const tx = await db.transactions.get(id)
  if (!tx) return
  await db.transactions.put({ ...tx, deleted: true, updatedAt: nowIso() })
  notifyDataChange()
}

export function summarizeCash(
  date: string,
  transactions: Transaction[],
  session: CashSession | undefined,
  methods: PaymentMethod[],
): CashSummary {
  const rows = transactions.filter((t) => !t.deleted && dateKey(t.date) === date)
  const byMethodMap = new Map<PaymentMethod, { income: number; expense: number }>()
  for (const method of methods) byMethodMap.set(method, { income: 0, expense: 0 })
  let income = 0
  let expense = 0
  let cashIncome = 0
  let cashExpense = 0
  for (const tx of rows) {
    const bucket = byMethodMap.get(tx.method) || { income: 0, expense: 0 }
    if (tx.kind === 'ingreso') {
      income += tx.amount
      bucket.income += tx.amount
      if (tx.method === 'efectivo') cashIncome += tx.amount
    } else {
      expense += tx.amount
      bucket.expense += tx.amount
      if (tx.method === 'efectivo') cashExpense += tx.amount
    }
    byMethodMap.set(tx.method, bucket)
  }
  const openingCash = round2(session?.openingCash || 0)
  const expectedCash = round2(openingCash + cashIncome - cashExpense)
  const counted = session?.countedCash ?? null
  return {
    date,
    openingCash,
    income: round2(income),
    expense: round2(expense),
    net: round2(income - expense),
    byMethod: Array.from(byMethodMap.entries()).map(([method, v]) => ({
      method,
      income: round2(v.income),
      expense: round2(v.expense),
      net: round2(v.income - v.expense),
    })),
    cashIncome: round2(cashIncome),
    cashExpense: round2(cashExpense),
    expectedCash,
    countedCash: counted,
    difference: counted == null ? null : round2(counted - expectedCash),
    transactionCount: rows.length,
    closedAt: session?.closedAt ?? null,
  }
}
