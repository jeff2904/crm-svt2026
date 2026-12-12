import { useEffect, useMemo, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { useLiveQuery } from 'dexie-react-hooks'
import {
  ArrowDownLeft,
  ArrowLeft,
  ArrowRight,
  ArrowUpRight,
  Banknote,
  CalendarDays,
  CircleAlert,
  CircleCheck,
  CreditCard,
  Landmark,
  Lock,
  Plus,
  Printer,
  Receipt,
  Trash2,
  Wallet,
} from 'lucide-react'
import { db } from '../lib/db'
import type { PaymentMethod, Transaction, TransactionCategory } from '../lib/types'
import {
  addManualTransaction,
  closeCashSession,
  deleteTransaction,
  openCashSession,
  summarizeCash,
} from '../lib/cash'
import { EXPENSE_CATEGORIES, INCOME_CATEGORIES, TRANSACTION_CATEGORY_LABELS } from '../lib/constants'
import { dateFromKey, dateKey, formatDate, formatDateOnly, formatTime, money, normalizeSearch, round2, todayKey } from '../lib/utils'
import { useSettings } from '../providers/SettingsProvider'
import { usePrint } from '../providers/PrintProvider'
import { useToast } from '../components/ui/Toast'
import { useConfirm } from '../components/ui/Modal'
import { Modal } from '../components/ui/Modal'
import { PageHeader, StatCard, EmptyState, Badge, SectionCard, Menu } from '../components/ui/Misc'
import { Button, IconButton } from '../components/ui/Button'
import { Field, Input, MoneyInput, SearchInput, Segmented, Select, Textarea } from '../components/ui/Field'
import { CierreCajaDoc } from '../components/print/documents'

export default function CajaPage() {
  const { settings } = useSettings()
  const toast = useToast()
  const confirm = useConfirm()
  const navigate = useNavigate()
  const { openPrint } = usePrint()

  const [date, setDate] = useState(todayKey())
  const [kindFilter, setKindFilter] = useState<'all' | 'ingreso' | 'gasto'>('all')
  const [query, setQuery] = useState('')
  const [openOpen, setOpenOpen] = useState(false)
  const [closeOpen, setCloseOpen] = useState(false)
  const [movementOpen, setMovementOpen] = useState(false)
  const [movementKind, setMovementKind] = useState<'ingreso' | 'gasto'>('ingreso')

  const session = useLiveQuery(async () => {
    const rows = await db.cashSessions.where('date').equals(date).toArray()
    return rows.find((r) => !r.deleted)
  }, [date])

  const transactions = useLiveQuery(async () => (await db.transactions.toArray()).filter((t) => !t.deleted), []) ?? []
  const methods = settings.operation.paymentMethods.filter((m) => m.enabled).map((m) => m.id as PaymentMethod)
  const dayTransactions = useMemo(() => transactions.filter((t) => dateKey(t.date) === date), [transactions, date])
  const summary = useMemo(() => summarizeCash(date, transactions, session, methods), [date, transactions, session, methods])
  const filtered = useMemo(() => {
    const q = normalizeSearch(query)
    return dayTransactions
      .filter((t) => (kindFilter === 'all' ? true : t.kind === kindFilter))
      .filter((t) => (!q ? true : normalizeSearch(`${t.description} ${t.category} ${t.method}`).includes(q)))
      .sort((a, b) => b.date.localeCompare(a.date))
  }, [dayTransactions, kindFilter, query])

  const isToday = date === todayKey()
  const shiftDate = (days: number) => {
    const next = dateFromKey(date)
    next.setDate(next.getDate() + days)
    const key = dateKey(next)
    if (key > todayKey()) return
    setDate(key)
  }

  const printClose = () =>
    openPrint({
      title: `Cierre de caja ${formatDateOnly(date)}`,
      subtitle: `Ingresos ${money(summary.income)} · Gastos ${money(summary.expense)}`,
      initialFormat: settings.documents.printFormat,
      formats: ['80', '58', 'letter'],
      render: (format) => (
        <CierreCajaDoc summary={summary} settings={settings} transactions={transactions} format={format} session={session} />
      ),
      fileName: `cierre-caja-${date}`,
    })

  const removeMovement = async (tx: Transaction) => {
    if (tx.orderId || tx.saleId) {
      toast.warning('Movimiento vinculado', 'Anula el pago desde la orden o venta correspondiente para mantener la trazabilidad.')
      return
    }
    const ok = await confirm({
      title: '¿Eliminar movimiento?',
      description: `${tx.description} · ${money(tx.amount)}`,
      tone: 'danger',
      confirmText: 'Eliminar',
      icon: Trash2,
    })
    if (!ok) return
    await deleteTransaction(tx.id)
    toast.success('Movimiento eliminado')
  }

  return (
    <div className="anim-fade-up">
      <PageHeader
        title="Caja diaria"
        subtitle="Ingresos, gastos y arqueo por medio de pago. Todo se registra localmente."
        icon={Landmark}
        actions={
          <>
            <Button variant="secondary" leftIcon={Printer} onClick={printClose}>
              Cierre
            </Button>
            <Button
              leftIcon={Plus}
              onClick={() => {
                setMovementKind('ingreso')
                setMovementOpen(true)
              }}
            >
              Registrar movimiento
            </Button>
          </>
        }
      />

      <div className="card mb-4 flex flex-col gap-3 p-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex items-center gap-1.5">
          <IconButton icon={ArrowLeft} label="Día anterior" onClick={() => shiftDate(-1)} />
          <div className="flex h-10 items-center gap-2 rounded-xl border border-line bg-surface px-3">
            <CalendarDays className="h-4 w-4 text-faint" />
            <input
              type="date"
              value={date}
              max={todayKey()}
              onChange={(e) => e.target.value && setDate(e.target.value)}
              className="bg-transparent text-[13px] font-semibold text-ink outline-none"
            />
          </div>
          <IconButton icon={ArrowRight} label="Día siguiente" onClick={() => shiftDate(1)} disabled={isToday} />
          {!isToday && (
            <Button variant="ghost" size="sm" onClick={() => setDate(todayKey())}>
              Hoy
            </Button>
          )}
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <Badge tone={session?.closedAt ? 'info' : session ? 'success' : 'neutral'} icon={session?.closedAt ? Lock : Wallet}>
            {session?.closedAt ? 'Caja cerrada' : session ? 'Caja abierta' : 'Sin apertura'}
          </Badge>
          {!session ? (
            <Button variant="secondary" size="sm" leftIcon={Wallet} onClick={() => setOpenOpen(true)}>
              Abrir caja
            </Button>
          ) : !session.closedAt ? (
            <Button variant="secondary" size="sm" leftIcon={Lock} onClick={() => setCloseOpen(true)}>
              Cerrar caja
            </Button>
          ) : (
            <Button variant="secondary" size="sm" leftIcon={Receipt} onClick={() => navigate('/reportes')}>
              Ver reportes
            </Button>
          )}
        </div>
      </div>

      <div className="mb-4 grid grid-cols-2 gap-2.5 lg:grid-cols-4">
        <StatCard label="Ingresos del día" value={money(summary.income)} icon={ArrowDownLeft} hint={`${summary.transactionCount} movimiento(s)`} tone="success" />
        <StatCard label="Gastos del día" value={money(summary.expense)} icon={ArrowUpRight} hint="Operativos y compras" tone="danger" />
        <StatCard label="Neto del día" value={money(summary.net)} icon={Wallet} hint={summary.net >= 0 ? 'Flujo positivo' : 'Flujo negativo'} tone={summary.net >= 0 ? 'brand' : 'warn'} />
        <StatCard label="Efectivo esperado" value={money(summary.expectedCash)} icon={Banknote} hint={`Fondo ${money(summary.openingCash)}`} tone="info" />
      </div>

      {!session && (
        <div className="mb-4 flex flex-wrap items-center gap-3 rounded-2xl border border-info/25 bg-info-soft px-4 py-3">
          <CircleAlert className="h-5 w-5 shrink-0 text-info" />
          <div className="min-w-0 flex-1">
            <p className="text-[12.5px] font-bold text-info">Aún no has abierto la caja de este día</p>
            <p className="text-[11.5px] text-muted">Registra el fondo inicial para calcular el efectivo esperado y el arqueo.</p>
          </div>
          <Button size="sm" leftIcon={Wallet} onClick={() => setOpenOpen(true)}>
            Abrir caja
          </Button>
        </div>
      )}

      <div className="grid gap-4 lg:grid-cols-[1fr_360px]">
        <div className="min-w-0">
          <div className="card mb-3 flex flex-col gap-2 p-3 sm:flex-row sm:items-center">
            <SearchInput value={query} onValueChange={setQuery} placeholder="Buscar movimiento…" className="flex-1" />
            <Segmented
              value={kindFilter}
              onChange={(value) => setKindFilter(value as typeof kindFilter)}
              options={[
                { value: 'all', label: 'Todos' },
                { value: 'ingreso', label: 'Ingresos' },
                { value: 'gasto', label: 'Gastos' },
              ]}
              size="sm"
              fullWidth={false}
            />
          </div>

          <div className="card overflow-hidden">
            <div className="flex items-center justify-between border-b border-line px-4 py-3">
              <div>
                <p className="text-[13px] font-bold text-ink">Movimientos · {formatDateOnly(date)}</p>
                <p className="text-[11px] text-muted">{filtered.length} registro(s)</p>
              </div>
              <Button
                variant="secondary"
                size="sm"
                leftIcon={Plus}
                onClick={() => {
                  setMovementKind('ingreso')
                  setMovementOpen(true)
                }}
              >
                Agregar
              </Button>
            </div>
            {filtered.length === 0 ? (
              <EmptyState
                icon={Wallet}
                title="Sin movimientos"
                description={
                  dayTransactions.length === 0
                    ? 'Los cobros de órdenes y ventas aparecen aquí automáticamente. También puedes registrar gastos.'
                    : 'No hay movimientos que coincidan con el filtro.'
                }
                action={
                  <Button variant="secondary" leftIcon={Plus} onClick={() => setMovementOpen(true)}>
                    Registrar movimiento
                  </Button>
                }
              />
            ) : (
              <div className="divide-y divide-line">
                {filtered.map((tx) => {
                  const linked = Boolean(tx.orderId || tx.saleId)
                  const method = settings.operation.paymentMethods.find((m) => m.id === tx.method)?.label || tx.method
                  return (
                    <div key={tx.id} className="flex items-center gap-2.5 px-4 py-2.5">
                      <div
                        className={
                          tx.kind === 'ingreso'
                            ? 'flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-eg-soft text-eg'
                            : 'flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-danger-soft text-danger'
                        }
                      >
                        {tx.kind === 'ingreso' ? <ArrowDownLeft className="h-4 w-4" /> : <ArrowUpRight className="h-4 w-4" />}
                      </div>
                      <div className="min-w-0 flex-1">
                        <p className="truncate text-[12.5px] font-semibold text-ink">{tx.description}</p>
                        <p className="text-[10.5px] text-muted">
                          {formatTime(tx.date)} · {method} · {TRANSACTION_CATEGORY_LABELS[tx.category] || tx.category}
                          {linked && ' · vinculado'}
                        </p>
                      </div>
                      <span className={tx.kind === 'ingreso' ? 'font-mono text-[13px] font-bold text-eg' : 'font-mono text-[13px] font-bold text-danger'}>
                        {tx.kind === 'ingreso' ? '+' : '−'} {money(tx.amount)}
                      </span>
                      {linked ? (
                        <span title="Vinculado a una orden o venta" className="flex h-7 w-7 items-center justify-center text-faint">
                          <Lock className="h-3.5 w-3.5" />
                        </span>
                      ) : (
                        <IconButton icon={Trash2} label="Eliminar" size="sm" onClick={() => void removeMovement(tx)} />
                      )}
                    </div>
                  )
                })}
              </div>
            )}
          </div>
        </div>

        <aside className="space-y-4">
          <SectionCard title="Resumen por medio de pago" icon={CreditCard} bodyClassName="space-y-1.5">
            {summary.byMethod.filter((m) => m.income || m.expense).length === 0 ? (
              <p className="rounded-lg bg-canvas px-3 py-2 text-[11.5px] text-muted">Sin movimientos este día.</p>
            ) : (
              summary.byMethod
                .filter((m) => m.income || m.expense)
                .map((row) => (
                  <div key={row.method} className="flex items-center justify-between gap-2 rounded-lg border border-line px-3 py-2">
                    <div>
                      <p className="text-[12px] font-semibold capitalize text-ink">
                        {settings.operation.paymentMethods.find((m) => m.id === row.method)?.label || row.method}
                      </p>
                      <p className="text-[10px] text-muted">
                        Ing. {money(row.income)} · Gast. {money(row.expense)}
                      </p>
                    </div>
                    <span className="font-mono text-[12px] font-bold text-ink">{money(row.net)}</span>
                  </div>
                ))
            )}
          </SectionCard>

          <SectionCard title="Arqueo de caja" icon={Banknote} bodyClassName="space-y-1.5">
            <div className="flex justify-between text-[12px]">
              <span className="text-muted">Fondo inicial</span>
              <span className="font-mono font-semibold text-ink">{money(summary.openingCash)}</span>
            </div>
            <div className="flex justify-between text-[12px]">
              <span className="text-muted">Efectivo ingresado</span>
              <span className="font-mono font-semibold text-eg">{money(summary.cashIncome)}</span>
            </div>
            <div className="flex justify-between text-[12px]">
              <span className="text-muted">Efectivo retirado</span>
              <span className="font-mono font-semibold text-danger">{money(summary.cashExpense)}</span>
            </div>
            <div className="flex justify-between border-t border-line pt-2 text-[13px] font-bold">
              <span>Esperado en caja</span>
              <span className="font-mono text-ink">{money(summary.expectedCash)}</span>
            </div>
            {session?.countedCash != null ? (
              <>
                <div className="flex justify-between text-[12px]">
                  <span className="text-muted">Contado</span>
                  <span className="font-mono font-semibold text-ink">{money(session.countedCash)}</span>
                </div>
                <div className="flex justify-between rounded-lg bg-canvas px-2 py-1.5 text-[12px] font-bold">
                  <span>Diferencia</span>
                  <span className={summary.difference && summary.difference < 0 ? 'font-mono text-danger' : 'font-mono text-eg'}>
                    {money(summary.difference || 0)}
                  </span>
                </div>
                {session.closedAt && (
                  <p className="flex items-center gap-1.5 text-[11px] text-eg">
                    <CircleCheck className="h-3.5 w-3.5" /> Cerrada a las {formatTime(session.closedAt)}
                  </p>
                )}
              </>
            ) : (
              <Button fullWidth variant="secondary" size="sm" leftIcon={Lock} onClick={() => setCloseOpen(true)} disabled={!session}>
                Cerrar caja y arquear
              </Button>
            )}
          </SectionCard>

          <div className="rounded-2xl border border-line bg-surface p-3.5">
            <p className="text-[11px] font-bold uppercase tracking-wider text-faint">Atajos</p>
            <button
              type="button"
              onClick={() => setMovementOpen(true)}
              className="mt-1 flex w-full items-center gap-2 rounded-lg px-2 py-2 text-[12px] font-medium text-muted hover:bg-canvas hover:text-ink"
            >
              <Plus className="h-4 w-4" /> Registrar gasto o ingreso
            </button>
            <button
              type="button"
              onClick={() => navigate('/reportes')}
              className="flex w-full items-center gap-2 rounded-lg px-2 py-2 text-[12px] font-medium text-muted hover:bg-canvas hover:text-ink"
            >
              <Receipt className="h-4 w-4" /> Estado de resultados
            </button>
            <button
              type="button"
              onClick={printClose}
              className="flex w-full items-center gap-2 rounded-lg px-2 py-2 text-[12px] font-medium text-muted hover:bg-canvas hover:text-ink"
            >
              <Printer className="h-4 w-4" /> Imprimir cierre de caja
            </button>
          </div>
        </aside>
      </div>

      <OpenCashModal open={openOpen} onClose={() => setOpenOpen(false)} date={date} onSaved={() => toast.success('Caja abierta')} />
      <CloseCashModal
        open={closeOpen}
        onClose={() => setCloseOpen(false)}
        summary={summary}
        date={date}
        onSaved={() => {
          toast.success('Caja cerrada', 'El arqueo quedó registrado. Puedes imprimir el cierre.')
        }}
      />
      <MovementModal
        open={movementOpen}
        onClose={() => setMovementOpen(false)}
        date={date}
        settings={settings}
        initialKind={movementKind}
        onSaved={() => toast.success('Movimiento registrado')}
      />
    </div>
  )
}

function OpenCashModal({
  open,
  onClose,
  date,
  onSaved,
}: {
  open: boolean
  onClose: () => void
  date: string
  onSaved: () => void
}) {
  const toast = useToast()
  const [amount, setAmount] = useState(0)
  const [saving, setSaving] = useState(false)

  useEffect(() => {
    if (open) setAmount(0)
  }, [open])

  return (
    <Modal
      open={open}
      onClose={onClose}
      title="Abrir caja"
      description={`Fondo inicial para ${formatDateOnly(date)}`}
      size="sm"
      icon={Wallet}
      footer={
        <>
          <Button variant="secondary" onClick={onClose}>
            Cancelar
          </Button>
          <Button
            loading={saving}
            onClick={async () => {
              setSaving(true)
              try {
                await openCashSession(date, amount)
                onSaved()
                onClose()
              } catch (error) {
                toast.error('No se pudo abrir', error instanceof Error ? error.message : undefined)
              } finally {
                setSaving(false)
              }
            }}
          >
            Abrir caja
          </Button>
        </>
      }
    >
      <Field label="Fondo inicial en efectivo" hint="Dinero con el que inicia el día para dar vuelto.">
        <MoneyInput value={amount} onValueChange={setAmount} autoFocus />
      </Field>
    </Modal>
  )
}

function CloseCashModal({
  open,
  onClose,
  summary,
  date,
  onSaved,
}: {
  open: boolean
  onClose: () => void
  summary: ReturnType<typeof summarizeCash>
  date: string
  onSaved: () => void
}) {
  const toast = useToast()
  const [counted, setCounted] = useState(summary.expectedCash)
  const [notes, setNotes] = useState('')
  const [saving, setSaving] = useState(false)
  const difference = round2(counted - summary.expectedCash)

  useEffect(() => {
    if (!open) return
    setCounted(summary.expectedCash)
    setNotes('')
  }, [open, summary.expectedCash])

  return (
    <Modal
      open={open}
      onClose={onClose}
      title="Cerrar caja"
      description={`Arqueo de ${formatDateOnly(date)}`}
      size="sm"
      icon={Lock}
      footer={
        <>
          <Button variant="secondary" onClick={onClose}>
            Cancelar
          </Button>
          <Button
            loading={saving}
            onClick={async () => {
              setSaving(true)
              try {
                await closeCashSession(date, counted, notes)
                onSaved()
                onClose()
              } catch (error) {
                toast.error('No se pudo cerrar', error instanceof Error ? error.message : undefined)
              } finally {
                setSaving(false)
              }
            }}
          >
            Cerrar y arquear
          </Button>
        </>
      }
    >
      <div className="space-y-3">
        <div className="grid grid-cols-2 gap-2 rounded-xl bg-canvas p-3">
          <div>
            <p className="text-[10.5px] font-bold uppercase tracking-wider text-faint">Esperado</p>
            <p className="font-mono text-[16px] font-bold text-ink">{money(summary.expectedCash)}</p>
          </div>
          <div>
            <p className="text-[10.5px] font-bold uppercase tracking-wider text-faint">Diferencia</p>
            <p className={difference === 0 ? 'font-mono text-[16px] font-bold text-eg' : 'font-mono text-[16px] font-bold text-danger'}>
              {money(difference)}
            </p>
          </div>
        </div>
        <Field label="Efectivo contado" hint="Cuenta los billetes y monedas de la caja.">
          <MoneyInput value={counted} onValueChange={setCounted} autoFocus />
        </Field>
        <Field label="Notas del cierre">
          <Textarea rows={2} value={notes} onChange={(e) => setNotes(e.target.value)} placeholder="Observaciones del arqueo…" />
        </Field>
        {difference !== 0 && (
          <p className="flex items-start gap-2 rounded-xl bg-warn-soft px-3 py-2 text-[11.5px] text-warn">
            <CircleAlert className="mt-0.5 h-4 w-4 shrink-0" />
            Hay una diferencia de {money(difference)}. Puedes continuar y quedará registrada en el cierre.
          </p>
        )}
      </div>
    </Modal>
  )
}

function MovementModal({
  open,
  onClose,
  date,
  settings,
  initialKind,
  onSaved,
}: {
  open: boolean
  onClose: () => void
  date: string
  settings: ReturnType<typeof useSettings>['settings']
  initialKind: 'ingreso' | 'gasto'
  onSaved: () => void
}) {
  const toast = useToast()
  const [kind, setKind] = useState<'ingreso' | 'gasto'>(initialKind)
  const [category, setCategory] = useState<TransactionCategory>(initialKind === 'ingreso' ? 'otro' : 'gasto_operativo')
  const [method, setMethod] = useState<PaymentMethod>('efectivo')
  const [amount, setAmount] = useState(0)
  const [description, setDescription] = useState('')
  const [saving, setSaving] = useState(false)

  useEffect(() => {
    if (!open) return
    setKind(initialKind)
    setCategory(initialKind === 'ingreso' ? 'otro' : 'gasto_operativo')
    setAmount(0)
    setDescription('')
    setMethod('efectivo')
  }, [open, initialKind])

  const options = (kind === 'ingreso'
    ? INCOME_CATEGORIES.filter((c) => ['abono', 'otro'].includes(c))
    : EXPENSE_CATEGORIES
  ).map((category) => ({ value: category, label: TRANSACTION_CATEGORY_LABELS[category] }))

  return (
    <Modal
      open={open}
      onClose={onClose}
      title="Registrar movimiento"
      description={`Caja del ${formatDateOnly(date)}`}
      size="sm"
      icon={Wallet}
      footer={
        <>
          <Button variant="secondary" onClick={onClose}>
            Cancelar
          </Button>
          <Button
            loading={saving}
            disabled={amount <= 0 || !description.trim()}
            onClick={async () => {
              setSaving(true)
              try {
                await addManualTransaction({ date, kind, category, method, amount, description })
                onSaved()
                onClose()
              } catch (error) {
                toast.error('No se pudo registrar', error instanceof Error ? error.message : undefined)
              } finally {
                setSaving(false)
              }
            }}
          >
            Registrar
          </Button>
        </>
      }
    >
      <div className="space-y-3">
        <Segmented
          value={kind}
          onChange={(value) => {
            setKind(value)
            setCategory(value === 'ingreso' ? 'otro' : 'gasto_operativo')
          }}
          options={[
            { value: 'ingreso', label: 'Ingreso' },
            { value: 'gasto', label: 'Gasto' },
          ]}
          tone={kind === 'ingreso' ? 'eg' : 'fg'}
        />
        <Field label="Monto">
          <MoneyInput value={amount} onValueChange={setAmount} autoFocus />
        </Field>
        <Field label="Descripción">
          <Input value={description} onChange={(e) => setDescription(e.target.value)} placeholder="Ej. compra de estaño, pago de luz…" />
        </Field>
        <div className="grid grid-cols-2 gap-2">
          <Field label="Categoría">
            <Select value={category} onValueChange={(value) => setCategory(value as TransactionCategory)} options={options} />
          </Field>
          <Field label="Medio">
            <Select
              value={method}
              onValueChange={(value) => setMethod(value as PaymentMethod)}
              options={settings.operation.paymentMethods.filter((m) => m.enabled).map((m) => ({ value: m.id, label: m.label }))}
            />
          </Field>
        </div>
      </div>
    </Modal>
  )
}
