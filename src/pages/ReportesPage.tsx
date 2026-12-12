import { useMemo, useState } from 'react'
import { useLiveQuery } from 'dexie-react-hooks'
import {
  ArrowDownRight,
  ArrowUpRight,
  BarChart3,
  CalendarRange,
  CircleCheck,
  Download,
  FileText,
  Landmark,
  Percent,
  Printer,
  Receipt,
  Scale,
  TrendingDown,
  TrendingUp,
  Wallet,
} from 'lucide-react'
import { db } from '../lib/db'
import { buildPnl, cashByMethod, topBrands, topProducts } from '../lib/reports'
import { dateKeyAdd, downloadFile, formatDateOnly, money, percent, startOfMonthKey, endOfMonthKey, todayKey, toCsv } from '../lib/utils'
import { useSettings } from '../providers/SettingsProvider'
import { usePrint } from '../providers/PrintProvider'
import { PageHeader, StatCard, SectionCard, Badge, ProgressBar, EmptyState, InfoRow } from '../components/ui/Misc'
import { Button } from '../components/ui/Button'
import { Input } from '../components/ui/Field'
import { cn } from '../lib/utils'
import { ReportePnlDoc } from '../components/print/ReportePnl'

type Preset = 'today' | '7d' | 'month' | 'prevMonth' | 'year' | 'custom'

const PRESETS: { value: Preset; label: string }[] = [
  { value: 'today', label: 'Hoy' },
  { value: '7d', label: '7 días' },
  { value: 'month', label: 'Este mes' },
  { value: 'prevMonth', label: 'Mes anterior' },
  { value: 'year', label: 'Este año' },
  { value: 'custom', label: 'Personalizado' },
]

function rangeFor(preset: Preset, current: { from: string; to: string }): { from: string; to: string } {
  const today = todayKey()
  if (preset === 'today') return { from: today, to: today }
  if (preset === '7d') return { from: dateKeyAdd(today, -6), to: today }
  if (preset === 'month') return { from: startOfMonthKey(0), to: today }
  if (preset === 'prevMonth') return { from: startOfMonthKey(-1), to: endOfMonthKey(-1) }
  if (preset === 'year') return { from: `${today.slice(0, 4)}-01-01`, to: today }
  return current
}

export default function ReportesPage() {
  const { settings } = useSettings()
  const { openPrint } = usePrint()
  const [preset, setPreset] = useState<Preset>('month')
  const [range, setRange] = useState(() => rangeFor('month', { from: startOfMonthKey(0), to: todayKey() }))

  const orders = useLiveQuery(async () => (await db.orders.toArray()).filter((o) => !o.deleted), []) ?? []
  const sales = useLiveQuery(async () => (await db.sales.toArray()).filter((s) => !s.deleted), []) ?? []
  const transactions = useLiveQuery(async () => (await db.transactions.toArray()).filter((t) => !t.deleted), []) ?? []

  const report = useMemo(() => buildPnl(orders, sales, transactions, settings, range.from, range.to), [orders, sales, transactions, settings, range])
  const cashMethods = useMemo(() => cashByMethod(transactions, range.from, range.to), [transactions, range])
  const products = useMemo(() => topProducts(sales, range.from, range.to, 5), [sales, range])
  const brands = useMemo(() => topBrands(orders, range.from, range.to, 6), [orders, range])
  const maxRevenue = Math.max(...report.revenue.map((r) => r.amount), 1)

  const changePreset = (next: Preset) => {
    setPreset(next)
    if (next !== 'custom') setRange(rangeFor(next, range))
  }

  const exportCsv = () => {
    const rows: (string | number)[][] = [
      ['Reporte', 'Estado de resultados'],
      ['Taller', settings.business.name],
      ['RUC', settings.business.ruc],
      ['Desde', range.from],
      ['Hasta', range.to],
      ['Generado', new Date().toISOString()],
      [],
      ['Sección', 'Concepto', 'Monto (S/)', 'Cantidad'],
      ...report.revenue.map((line) => ['Ingresos', line.label, line.amount, line.count]),
      ['Ingresos', 'TOTAL INGRESOS', report.totalRevenue, ''],
      ...report.directCosts.map((line) => ['Costos directos', line.label, line.amount, line.count]),
      ['Costos directos', 'TOTAL COSTOS', report.totalDirectCosts, ''],
      ['Resultado', 'Utilidad bruta', report.grossProfit, `${report.grossMargin}%`],
      ...report.operatingExpenses.map((line) => ['Gastos operativos', line.label, line.amount, line.count]),
      ['Gastos operativos', 'TOTAL GASTOS', report.totalOperatingExpenses, ''],
      ['Resultado', 'Utilidad neta', report.netProfit, `${report.netMargin}%`],
      [],
      ['Caja', 'Ingresos cobrados', report.cashIncome, ''],
      ['Caja', 'Gastos pagados', report.cashExpense, ''],
      ['Caja', 'Flujo neto', report.cashNet, ''],
      ['Caja', 'Compras de repuesto (memo)', report.purchaseMemo, ''],
      [],
      ['Indicadores', 'Órdenes cerradas', report.orderCounts.closed, ''],
      ['Indicadores', 'Ventas de mostrador', report.salesCount, ''],
      ['Indicadores', 'Ticket promedio', report.ticketAverage, ''],
      ['Indicadores', 'Saldo por cobrar (activas)', report.orderCounts.pendingBalance, ''],
    ]
    downloadFile(`estado-resultados-${range.from}-${range.to}.csv`, `\uFEFF${toCsv(rows)}`, 'text/csv')
  }

  const printReport = () =>
    openPrint({
      title: 'Estado de resultados',
      subtitle: `${formatDateOnly(range.from)} — ${formatDateOnly(range.to)}`,
      initialFormat: 'letter',
      formats: ['letter'],
      render: () => (
        <ReportePnlDoc
          report={report}
          settings={settings}
          cashMethods={cashMethods}
          top={products}
        />
      ),
      fileName: `estado-resultados-${range.from}-${range.to}`,
    })

  return (
    <div className="anim-fade-up">
      <PageHeader
        title="Reportes"
        subtitle="Estado de resultados, caja y rendimiento del taller en el período elegido."
        icon={BarChart3}
        actions={
          <>
            <Button variant="secondary" leftIcon={Download} onClick={exportCsv}>
              CSV
            </Button>
            <Button variant="secondary" leftIcon={Printer} onClick={printReport}>
              Imprimir
            </Button>
          </>
        }
      />

      <div className="card mb-4 p-3">
        <div className="flex flex-wrap items-center gap-1.5">
          {PRESETS.map((item) => (
            <button
              key={item.value}
              type="button"
              onClick={() => changePreset(item.value)}
              className={cn(
                'rounded-lg border px-2.5 py-1.5 text-[11.5px] font-semibold transition-colors',
                preset === item.value ? 'border-brand bg-brand-soft text-brand' : 'border-line text-muted hover:text-ink',
              )}
            >
              {item.label}
            </button>
          ))}
          <div className="ml-auto flex items-center gap-1.5">
            <CalendarRange className="h-4 w-4 text-faint" />
            <Input
              type="date"
              value={range.from}
              max={range.to}
              onChange={(e) => {
                setPreset('custom')
                setRange((r) => ({ ...r, from: e.target.value }))
              }}
              className="h-9 w-[145px] text-[12px]"
            />
            <span className="text-[11px] text-faint">a</span>
            <Input
              type="date"
              value={range.to}
              min={range.from}
              max={todayKey()}
              onChange={(e) => {
                setPreset('custom')
                setRange((r) => ({ ...r, to: e.target.value }))
              }}
              className="h-9 w-[145px] text-[12px]"
            />
          </div>
        </div>
      </div>

      <div className="mb-4 grid grid-cols-2 gap-2.5 lg:grid-cols-4">
        <StatCard label="Ingresos del período" value={money(report.totalRevenue)} icon={TrendingUp} hint={`${report.orderCounts.closed} órdenes cerradas`} tone="brand" />
        <StatCard label="Utilidad bruta" value={money(report.grossProfit)} icon={Scale} hint={`Margen ${report.grossMargin}%`} tone={report.grossProfit >= 0 ? 'success' : 'danger'} />
        <StatCard label="Gastos operativos" value={money(report.totalOperatingExpenses)} icon={ArrowDownRight} hint="Gastos registrados en caja" tone="warn" />
        <StatCard
          label="Utilidad neta"
          value={money(report.netProfit)}
          icon={report.netProfit >= 0 ? TrendingUp : TrendingDown}
          hint={`Margen neto ${report.netMargin}%`}
          tone={report.netProfit >= 0 ? 'success' : 'danger'}
        />
      </div>

      <div className="grid gap-4 lg:grid-cols-[1.25fr_1fr]">
        <div className="space-y-4">
          <SectionCard title="Ingresos reconocidos" description="Devengados al cierre de cada orden y venta." icon={Receipt}>
            <div className="space-y-3">
              {report.revenue.map((line) => (
                <div key={line.key}>
                  <div className="mb-1 flex items-center justify-between gap-2 text-[12px]">
                    <span className="text-muted">
                      {line.label} <span className="text-faint">· {line.count}</span>
                    </span>
                    <span className="font-mono font-semibold text-ink">{money(line.amount)}</span>
                  </div>
                  <ProgressBar value={percent(line.amount, maxRevenue)} tone={line.key === 'reparaciones' ? 'brand' : line.key === 'ventas' ? 'fg' : line.key === 'liquidaciones' ? 'eg' : 'warn'} />
                </div>
              ))}
              <div className="flex items-center justify-between border-t border-line pt-2.5">
                <span className="text-[13px] font-bold text-ink">Total ingresos</span>
                <span className="font-mono text-[15px] font-bold text-ink">{money(report.totalRevenue)}</span>
              </div>
            </div>
          </SectionCard>

          <div className="grid gap-4 sm:grid-cols-2">
            <SectionCard title="Costos directos" icon={Wallet}>
              <div className="space-y-1.5">
                {report.directCosts.map((line) => (
                  <InfoRow key={line.key} label={line.label} value={money(line.amount)} mono />
                ))}
                <div className="border-t border-line pt-1.5">
                  <InfoRow label="Total costos" value={money(report.totalDirectCosts)} mono />
                  <InfoRow label="Utilidad bruta" value={money(report.grossProfit)} mono />
                </div>
              </div>
            </SectionCard>

            <SectionCard title="Gastos operativos" icon={Receipt}>
              {report.operatingExpenses.length === 0 ? (
                <p className="rounded-lg bg-canvas px-3 py-2 text-[11.5px] text-muted">Sin gastos en el período.</p>
              ) : (
                <div className="space-y-1.5">
                  {report.operatingExpenses.map((line) => (
                    <InfoRow key={line.key} label={`${line.label} · ${line.count}`} value={money(line.amount)} mono />
                  ))}
                  <div className="border-t border-line pt-1.5">
                    <InfoRow label="Total gastos" value={money(report.totalOperatingExpenses)} mono />
                  </div>
                </div>
              )}
            </SectionCard>
          </div>

          <SectionCard title="Productos más vendidos" description="Por ingreso en el período." icon={Receipt}>
            {products.length === 0 ? (
              <EmptyState icon={BarChart3} compact title="Sin ventas de mostrador" description="Las ventas aparecerán al registrarlas en Ventas." />
            ) : (
              <div className="space-y-2">
                {products.map((product, index) => (
                  <div key={product.name} className="flex items-center gap-2.5">
                    <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-lg bg-brand-soft text-[10.5px] font-bold text-brand">
                      {index + 1}
                    </span>
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-[12px] font-semibold text-ink">{product.name}</p>
                      <p className="text-[10.5px] text-muted">{product.qty} unidades</p>
                    </div>
                    <span className="font-mono text-[12px] font-semibold text-ink">{money(product.revenue)}</span>
                  </div>
                ))}
              </div>
            )}
          </SectionCard>
        </div>

        <div className="space-y-4">
          <div
            className="card relative overflow-hidden p-4"
            style={{ background: 'linear-gradient(150deg, color-mix(in oklab, var(--brand) 12%, transparent), transparent 70%)' }}
          >
            <p className="text-[11px] font-bold uppercase tracking-[0.12em] text-faint">Resultado del período</p>
            <p className="mt-1 font-display text-[32px] font-extrabold leading-none text-ink">{money(report.netProfit)}</p>
            <p className="mt-1 text-[12px] text-muted">
              {report.netProfit >= 0 ? 'Utilidad neta positiva' : 'Pérdida neta'} · margen {report.netMargin}%
            </p>
            <div className="mt-3 grid grid-cols-3 gap-2 text-center">
              <div className="rounded-xl bg-surface/70 px-2 py-2">
                <p className="text-[9.5px] uppercase tracking-wider text-faint">Bruto</p>
                <p className="mt-0.5 font-mono text-[12px] font-bold text-ink">{money(report.grossProfit)}</p>
              </div>
              <div className="rounded-xl bg-surface/70 px-2 py-2">
                <p className="text-[9.5px] uppercase tracking-wider text-faint">Gastos</p>
                <p className="mt-0.5 font-mono text-[12px] font-bold text-ink">{money(report.totalOperatingExpenses)}</p>
              </div>
              <div className="rounded-xl bg-surface/70 px-2 py-2">
                <p className="text-[9.5px] uppercase tracking-wider text-faint">Margen</p>
                <p className="mt-0.5 font-mono text-[12px] font-bold text-ink">{report.netMargin}%</p>
              </div>
            </div>
          </div>

          <SectionCard title="Flujo de caja real" description="Según movimientos registrados." icon={Landmark}>
            <div className="space-y-1.5">
              <InfoRow label="Ingresos cobrados" value={money(report.cashIncome)} mono />
              <InfoRow label="Gastos pagados" value={money(report.cashExpense)} mono />
              <div className="border-t border-line pt-1.5">
                <InfoRow label="Flujo neto" value={money(report.cashNet)} mono />
              </div>
              <p className="mt-1 text-[10.5px] leading-relaxed text-faint">
                Las compras de repuesto ({money(report.purchaseMemo)}) son salida de caja y no costo del período, para evitar
                duplicar el costo de repuestos usados.
              </p>
            </div>
          </SectionCard>

          <SectionCard title="Caja por medio de pago" icon={Wallet}>
            {cashMethods.length === 0 ? (
              <p className="rounded-lg bg-canvas px-3 py-2 text-[11.5px] text-muted">Sin movimientos en el período.</p>
            ) : (
              <div className="space-y-1.5">
                {cashMethods.map((row) => (
                  <div key={row.method} className="flex items-center justify-between gap-2">
                    <span className="text-[12px] capitalize text-muted">
                      {settings.operation.paymentMethods.find((m) => m.id === row.method)?.label || row.method}
                    </span>
                    <div className="text-right">
                      <p className="font-mono text-[12px] font-semibold text-ink">{money(row.net)}</p>
                      <p className="text-[9.5px] text-faint">
                        +{money(row.income)} / −{money(row.expense)}
                      </p>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </SectionCard>

          <SectionCard title="Indicadores del taller" icon={Percent}>
            <div className="space-y-1.5">
              <InfoRow label="Órdenes cerradas" value={report.orderCounts.closed} />
              <InfoRow label="Entregadas" value={report.orderCounts.delivered} />
              <InfoRow label="No reparadas" value={report.orderCounts.notRepaired} />
              <InfoRow label="Órdenes activas" value={report.orderCounts.inProgress} />
              <InfoRow label="Ventas de mostrador" value={report.salesCount} />
              <InfoRow label="Ticket promedio" value={money(report.ticketAverage)} mono />
              <InfoRow label="Por cobrar (activas)" value={money(report.orderCounts.pendingBalance)} mono />
            </div>
          </SectionCard>

          <SectionCard title="Marcas atendidas" icon={BarChart3}>
            {brands.length === 0 ? (
              <p className="rounded-lg bg-canvas px-3 py-2 text-[11.5px] text-muted">Sin recepciones en el período.</p>
            ) : (
              <div className="flex flex-wrap gap-1.5">
                {brands.map((brand) => (
                  <Badge key={brand.brand} tone="neutral">
                    {brand.brand} · {brand.count}
                  </Badge>
                ))}
              </div>
            )}
          </SectionCard>
        </div>
      </div>

      <div className="mt-4 flex items-start gap-2 rounded-2xl border border-line bg-surface px-4 py-3 text-[11.5px] leading-relaxed text-muted">
        <CircleCheck className="mt-0.5 h-4 w-4 shrink-0 text-eg" />
        <p>
          <strong className="text-ink">Cómo se calcula:</strong> las reparaciones se reconocen al entregar la orden; los diagnósticos
          rechazados se reconocen al declarar la orden como no reparada; las ventas al momento del cobro. Si un diagnóstico ya
          abonado se aplica a una reparación, el total no se duplica. Las compras de repuesto no se suman como gasto para evitar
          duplicar el costo de los repuestos usados.
        </p>
      </div>
    </div>
  )
}
