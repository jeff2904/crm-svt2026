import { useEffect, useMemo, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { useLiveQuery } from 'dexie-react-hooks'
import {
  Check,
  CircleCheck,
  CreditCard,
  Minus,
  Package,
  Plus,
  Receipt,
  Search,
  ShoppingCart,
  Trash2,
  UserRound,
  Wallet,
  X,
} from 'lucide-react'
import { db } from '../lib/db'
import type { PaymentMethod, Product, Sale, SaleItem, Settings } from '../lib/types'
import { createSale } from '../lib/sales'
import { claimCloudFolio } from '../lib/folio'
import { formatDate, formatTime, money, round2, todayKey, uuid } from '../lib/utils'
import { useSettings } from '../providers/SettingsProvider'
import { usePrint } from '../providers/PrintProvider'
import { useToast } from '../components/ui/Toast'
import { PageHeader, EmptyState, SectionCard, Badge, Avatar, Menu } from '../components/ui/Misc'
import { Button, IconButton } from '../components/ui/Button'
import { Field, Input, MoneyInput, SearchInput, Select, Textarea } from '../components/ui/Field'
import { Modal } from '../components/ui/Modal'
import { ReciboVenta } from '../components/print/documents'

interface CartLine extends SaleItem {
  stock?: number
}

export default function VentasPage() {
  const { settings } = useSettings()
  const toast = useToast()
  const navigate = useNavigate()
  const { openPrint } = usePrint()

  const products = useLiveQuery(async () => (await db.products.toArray()).filter((p) => !p.deleted), []) ?? []
  const clients = useLiveQuery(async () => (await db.clients.toArray()).filter((c) => !c.deleted), []) ?? []
  const sales = useLiveQuery(async () => (await db.sales.toArray()).filter((s) => !s.deleted), []) ?? []

  const [query, setQuery] = useState('')
  const [category, setCategory] = useState('all')
  const [cart, setCart] = useState<CartLine[]>([])
  const [paymentMethod, setPaymentMethod] = useState<PaymentMethod>(
    (settings.operation.paymentMethods.find((m) => m.enabled)?.id || 'efectivo') as PaymentMethod,
  )
  const [clientId, setClientId] = useState<string | undefined>()
  const [clientName, setClientName] = useState('')
  const [clientQuery, setClientQuery] = useState('')
  const [clientOpen, setClientOpen] = useState(false)
  const [note, setNote] = useState('')
  const [cartOpen, setCartOpen] = useState(false)
  const [freeOpen, setFreeOpen] = useState(false)
  const [saving, setSaving] = useState(false)
  const [lastSale, setLastSale] = useState<Sale | null>(null)

  const categories = useMemo(() => Array.from(new Set(products.map((p) => p.category).filter(Boolean))), [products])
  const filtered = useMemo(() => {
    const q = query.toLowerCase().trim()
    return products
      .filter((p) => p.active)
      .filter((p) => (category === 'all' ? true : p.category === category))
      .filter((p) => (!q ? true : [p.name, p.sku, p.brand, p.category].join(' ').toLowerCase().includes(q)))
      .sort((a, b) => a.name.localeCompare(b.name))
  }, [products, query, category])

  const clientResults = useMemo(() => {
    const q = clientQuery.toLowerCase().trim()
    if (!q) return []
    return clients
      .filter((c) => [c.name, c.docNumber, c.phone].join(' ').toLowerCase().includes(q))
      .slice(0, 5)
  }, [clients, clientQuery])

  const total = round2(cart.reduce((acc, line) => acc + line.qty * line.unitPrice, 0))
  const totalCost = round2(cart.reduce((acc, line) => acc + line.qty * line.unitCost, 0))
  const count = cart.reduce((acc, line) => acc + line.qty, 0)

  const addProduct = (product: Product) => {
    if (product.stock <= 0) {
      toast.warning('Sin stock', `${product.name} no tiene unidades disponibles.`)
      return
    }
    setCart((prev) => {
      const existing = prev.find((line) => line.productId === product.id)
      if (existing) {
        return prev.map((line) =>
          line.productId === product.id ? { ...line, qty: round2(line.qty + 1) } : line,
        )
      }
      return [
        ...prev,
        {
          id: uuid(),
          productId: product.id,
          sku: product.sku,
          name: product.name,
          qty: 1,
          unitPrice: product.price,
          unitCost: product.cost,
          stock: product.stock,
        },
      ]
    })
  }

  const updateQty = (id: string, qty: number) => {
    setCart((prev) =>
      prev.map((line) => (line.id === id ? { ...line, qty: Math.max(0.01, round2(qty)) } : line)),
    )
  }

  const updatePrice = (id: string, price: number) => {
    setCart((prev) => prev.map((line) => (line.id === id ? { ...line, unitPrice: Math.max(0, price) } : line)))
  }

  const removeLine = (id: string) => setCart((prev) => prev.filter((line) => line.id !== id))

  const clearCart = () => {
    setCart([])
    setNote('')
    setClientId(undefined)
    setClientName('')
  }

  const confirmSale = async () => {
    if (!cart.length) {
      toast.warning('Carrito vacío', 'Agrega productos o una venta libre.')
      return
    }
    setSaving(true)
    try {
      if (settings.integrations.supabase.enabled && !navigator.onLine) {
        toast.warning(
          'Sin conexión',
          'El correlativo de venta se asigna localmente. No vendas en otro equipo hasta sincronizar.',
        )
      }
      const saleFolio = await claimCloudFolio(settings, 'V')
      if (settings.integrations.supabase.enabled && settings.integrations.supabase.shopId && navigator.onLine && !saleFolio) {
        toast.warning(
          'Correlativo local',
          'No se pudo reservar en Supabase; se usó el contador local. Ejecuta schema.sql o revisa la conexión.',
        )
      }
      const sale = await createSale({
        items: cart.map(({ stock: _stock, ...line }) => line),
        paymentMethod,
        clientId,
        clientName: clientName || undefined,
        note,
      }, saleFolio)
      setLastSale(sale)
      setCart([])
      setNote('')
      setClientId(undefined)
      setClientName('')
      setCartOpen(false)
      toast.success('Venta registrada', `${sale.folio} · ${money(sale.total)}`)
    } catch (error) {
      toast.error('No se pudo cobrar', error instanceof Error ? error.message : undefined)
    } finally {
      setSaving(false)
    }
  }

  const printSale = (sale: Sale) =>
    openPrint({
      title: `Recibo ${sale.folio}`,
      subtitle: `${sale.items.length} ítem(s) · ${money(sale.total)}`,
      initialFormat: settings.documents.printFormat,
      formats: ['80', '58', 'letter'],
      render: (format) => <ReciboVenta sale={sale} settings={settings} format={format} />,
      fileName: `venta-${sale.folio}`,
    })

  const cartPanel = (
    <CartPanel
      cart={cart}
      total={total}
      totalCost={totalCost}
      paymentMethod={paymentMethod}
      onPaymentMethod={setPaymentMethod}
      settings={settings}
      clientId={clientId}
      clientName={clientName}
      clientQuery={clientQuery}
      clientOpen={clientOpen}
      clientResults={clientResults}
      onClientQuery={(value) => {
        setClientQuery(value)
        setClientOpen(true)
      }}
      onSelectClient={(id, name) => {
        setClientId(id)
        setClientName(name)
        setClientQuery('')
        setClientOpen(false)
      }}
      onClearClient={() => {
        setClientId(undefined)
        setClientName('')
      }}
      note={note}
      onNote={setNote}
      onQty={updateQty}
      onPrice={updatePrice}
      onRemove={removeLine}
      onClear={clearCart}
      onFree={() => setFreeOpen(true)}
      onConfirm={confirmSale}
      saving={saving}
    />
  )

  const today = todayKey()
  const todaySales = sales.filter((s) => s.date.slice(0, 10) === today)
  const recentSales = [...sales].sort((a, b) => b.date.localeCompare(a.date)).slice(0, 10)
  const todayTotal = todaySales.reduce((acc, s) => acc + s.total, 0)

  return (
    <div className="anim-fade-up">
      <PageHeader
        title="Ventas de mostrador"
        subtitle="Cobra rápido con catálogo o venta libre. El stock y la caja se actualizan solos."
        icon={ShoppingCart}
        actions={
          <div className="flex items-center gap-2">
            <Badge tone="success" icon={Wallet}>
              Hoy: {money(todayTotal)} · {todaySales.length} venta(s)
            </Badge>
            <Button variant="secondary" leftIcon={Receipt} onClick={() => navigate('/caja')}>
              Caja
            </Button>
          </div>
        }
      />

      <div className="grid gap-4 lg:grid-cols-[1fr_400px]">
        <div className="min-w-0">
          <div className="card mb-3 p-3">
            <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
              <SearchInput value={query} onValueChange={setQuery} placeholder="Buscar producto, SKU o marca…" className="flex-1" />
              <Button variant="secondary" leftIcon={Plus} onClick={() => setFreeOpen(true)}>
                Venta libre
              </Button>
            </div>
            <div className="mt-2 flex flex-wrap gap-1.5">
              <button
                type="button"
                onClick={() => setCategory('all')}
                className={
                  category === 'all'
                    ? 'rounded-lg bg-brand-soft px-2.5 py-1.5 text-[11.5px] font-semibold text-brand'
                    : 'rounded-lg border border-line px-2.5 py-1.5 text-[11.5px] font-medium text-muted hover:text-ink'
                }
              >
                Todo
              </button>
              {categories.map((c) => (
                <button
                  key={c}
                  type="button"
                  onClick={() => setCategory(c)}
                  className={
                    category === c
                      ? 'rounded-lg bg-brand-soft px-2.5 py-1.5 text-[11.5px] font-semibold text-brand'
                      : 'rounded-lg border border-line px-2.5 py-1.5 text-[11.5px] font-medium text-muted hover:text-ink'
                  }
                >
                  {c}
                </button>
              ))}
            </div>
          </div>

          {filtered.length === 0 ? (
            <div className="card">
              <EmptyState
                icon={Package}
                title="No hay productos disponibles"
                description="Carga productos en Inventario o usa una venta libre para cobrar servicios."
                action={
                  <div className="flex gap-2">
                    <Button variant="secondary" leftIcon={Plus} onClick={() => setFreeOpen(true)}>
                      Venta libre
                    </Button>
                    <Button leftIcon={Package} onClick={() => navigate('/inventario')}>
                      Ir a inventario
                    </Button>
                  </div>
                }
              />
            </div>
          ) : (
            <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-3">
              {filtered.map((product) => {
                const low = product.stock <= product.minStock
                const out = product.stock <= 0
                return (
                  <button
                    key={product.id}
                    type="button"
                    onClick={() => addProduct(product)}
                    disabled={out}
                    className="group card relative flex flex-col p-3 text-left transition-all hover:-translate-y-0.5 hover:border-brand/40 disabled:opacity-60 disabled:hover:translate-y-0"
                  >
                    <div className="flex items-start justify-between gap-1">
                      <span className="rounded-md bg-canvas px-1.5 py-0.5 text-[9.5px] font-semibold uppercase tracking-wider text-faint">
                        {product.category}
                      </span>
                      <span
                        className={
                          out
                            ? 'rounded-md bg-danger-soft px-1.5 py-0.5 text-[9.5px] font-bold text-danger'
                            : low
                              ? 'rounded-md bg-warn-soft px-1.5 py-0.5 text-[9.5px] font-bold text-warn'
                              : 'rounded-md bg-eg-soft px-1.5 py-0.5 text-[9.5px] font-bold text-eg'
                        }
                      >
                        {out ? 'Sin stock' : `${product.stock} u.`}
                      </span>
                    </div>
                    <p className="mt-2 line-clamp-2 min-h-8 text-[12.5px] font-semibold leading-snug text-ink">{product.name}</p>
                    <p className="mt-1 font-mono text-[14px] font-bold text-ink">{money(product.price)}</p>
                    <div className="mt-1.5 flex items-center justify-between">
                      <span className="truncate font-mono text-[9.5px] text-faint">{product.sku || '—'}</span>
                      <span className="flex h-6 w-6 items-center justify-center rounded-lg bg-brand-soft text-brand transition-transform group-hover:scale-110">
                        <Plus className="h-3.5 w-3.5" />
                      </span>
                    </div>
                  </button>
                )
              })}
            </div>
          )}

          <SectionCard
            title="Últimas ventas"
            description="Toca una venta para reimprimir su recibo."
            icon={Receipt}
            className="mt-4"
            padded={false}
          >
            {recentSales.length === 0 ? (
              <EmptyState icon={Receipt} compact title="Aún no hay ventas" description="La primera venta aparecerá aquí." />
            ) : (
              <div className="divide-y divide-line">
                {recentSales.map((sale) => (
                  <div key={sale.id} className="flex items-center gap-2.5 px-4 py-2.5">
                    <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-brand-soft text-brand">
                      <Receipt className="h-4 w-4" />
                    </div>
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-[12px] font-semibold text-ink">
                        <span className="font-mono">{sale.folio}</span> · {sale.clientName || 'Cliente varios'}
                      </p>
                      <p className="text-[10.5px] text-muted">
                        {formatDate(sale.date)} · {formatTime(sale.date)} · {sale.items.length} ítem(s)
                      </p>
                    </div>
                    <span className="font-mono text-[12.5px] font-bold text-ink">{money(sale.total)}</span>
                    <IconButton icon={Receipt} label="Imprimir recibo" size="sm" onClick={() => printSale(sale)} />
                  </div>
                ))}
              </div>
            )}
          </SectionCard>
        </div>

        <aside className="hidden lg:block">
          <div className="sticky top-[82px]">{cartPanel}</div>
        </aside>
      </div>

      {!cartOpen && cart.length > 0 && (
        <button
          type="button"
          onClick={() => setCartOpen(true)}
          className="fixed bottom-24 right-4 z-30 flex items-center gap-3 rounded-2xl bg-brand px-4 py-3 text-brand-ink shadow-pop lg:hidden"
        >
          <span className="relative flex h-9 w-9 items-center justify-center rounded-xl bg-white/15">
            <ShoppingCart className="h-5 w-5" />
            <span className="absolute -right-1 -top-1 flex h-4 min-w-4 items-center justify-center rounded-full bg-white px-1 text-[9px] font-bold text-brand">
              {count}
            </span>
          </span>
          <span className="text-left">
            <span className="block text-[10px] font-semibold uppercase tracking-wider text-white/70">Cobrar</span>
            <span className="block font-mono text-[15px] font-bold">{money(total)}</span>
          </span>
        </button>
      )}

      <Modal open={cartOpen} onClose={() => setCartOpen(false)} title="Venta actual" size="md" icon={ShoppingCart}>
        {cartPanel}
      </Modal>

      <FreeItemModal
        open={freeOpen}
        onClose={() => setFreeOpen(false)}
        onAdd={(line) => {
          setCart((prev) => [...prev, line])
          setFreeOpen(false)
        }}
      />

      <Modal
        open={Boolean(lastSale)}
        onClose={() => setLastSale(null)}
        title="Venta cobrada"
        size="sm"
        icon={CircleCheck}
        footer={
          <>
            <Button variant="secondary" onClick={() => setLastSale(null)}>
              Nueva venta
            </Button>
            {lastSale && (
              <Button
                leftIcon={Receipt}
                onClick={() => {
                  printSale(lastSale)
                  setLastSale(null)
                }}
              >
                Imprimir recibo
              </Button>
            )}
          </>
        }
      >
        {lastSale && (
          <div className="text-center">
            <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl bg-eg-soft text-eg">
              <Check className="h-7 w-7" />
            </div>
            <p className="mt-2 font-mono text-[13px] font-bold text-ink">{lastSale.folio}</p>
            <p className="font-display text-[30px] font-extrabold text-ink">{money(lastSale.total)}</p>
            <p className="text-[12px] text-muted">
              {settings.operation.paymentMethods.find((m) => m.id === lastSale.paymentMethod)?.label || lastSale.paymentMethod}
            </p>
          </div>
        )}
      </Modal>
    </div>
  )
}

function CartPanel({
  cart,
  total,
  totalCost,
  paymentMethod,
  onPaymentMethod,
  settings,
  clientId,
  clientName,
  clientQuery,
  clientOpen,
  clientResults,
  onClientQuery,
  onSelectClient,
  onClearClient,
  note,
  onNote,
  onQty,
  onPrice,
  onRemove,
  onClear,
  onFree,
  onConfirm,
  saving,
}: {
  cart: CartLine[]
  total: number
  totalCost: number
  paymentMethod: PaymentMethod
  onPaymentMethod: (method: PaymentMethod) => void
  settings: Settings
  clientId?: string
  clientName: string
  clientQuery: string
  clientOpen: boolean
  clientResults: { id: string; name: string; docNumber: string; phone: string }[]
  onClientQuery: (value: string) => void
  onSelectClient: (id: string, name: string) => void
  onClearClient: () => void
  note: string
  onNote: (value: string) => void
  onQty: (id: string, qty: number) => void
  onPrice: (id: string, price: number) => void
  onRemove: (id: string) => void
  onClear: () => void
  onFree: () => void
  onConfirm: () => void
  saving: boolean
}) {
  const count = cart.reduce((acc, line) => acc + line.qty, 0)
  return (
    <div className="card overflow-hidden">
      <div className="flex items-center justify-between gap-2 border-b border-line px-4 py-3">
        <div>
          <p className="text-[13px] font-bold text-ink">Venta actual</p>
          <p className="text-[11px] text-muted">{count} artículo(s)</p>
        </div>
        {cart.length > 0 && (
          <button type="button" onClick={onClear} className="text-[11px] font-semibold text-danger hover:underline">
            Vaciar
          </button>
        )}
      </div>

      <div className="max-h-[38vh] overflow-y-auto px-4 py-3 lg:max-h-[36vh]">
        {cart.length === 0 ? (
          <div className="flex flex-col items-center py-6 text-center">
            <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-canvas text-faint">
              <ShoppingCart className="h-5 w-5" />
            </div>
            <p className="mt-2 text-[12px] font-semibold text-ink">Carrito vacío</p>
            <p className="text-[11px] text-muted">Toca un producto para agregarlo.</p>
            <Button variant="secondary" size="sm" leftIcon={Plus} className="mt-3" onClick={onFree}>
              Agregar venta libre
            </Button>
          </div>
        ) : (
          <div className="space-y-2.5">
            {cart.map((line) => (
              <div key={line.id} className="rounded-xl border border-line p-2.5">
                <div className="flex items-start gap-2">
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-[12.5px] font-semibold text-ink">{line.name}</p>
                    <p className="font-mono text-[10px] text-faint">{line.sku || 'venta libre'}</p>
                  </div>
                  <button
                    type="button"
                    onClick={() => onRemove(line.id)}
                    aria-label="Quitar"
                    className="rounded-md p-1 text-faint hover:bg-danger-soft hover:text-danger"
                  >
                    <X className="h-3.5 w-3.5" />
                  </button>
                </div>
                <div className="mt-2 flex items-center gap-2">
                  <div className="inline-flex h-8 items-center rounded-lg border border-line">
                    <button
                      type="button"
                      onClick={() => onQty(line.id, line.qty - 1)}
                      className="flex h-full w-7 items-center justify-center text-muted hover:text-ink"
                      aria-label="Disminuir"
                    >
                      <Minus className="h-3 w-3" />
                    </button>
                    <span className="w-8 text-center font-mono text-[11.5px] font-semibold">{line.qty}</span>
                    <button
                      type="button"
                      onClick={() => onQty(line.id, line.qty + 1)}
                      className="flex h-full w-7 items-center justify-center text-muted hover:text-ink"
                      aria-label="Aumentar"
                    >
                      <Plus className="h-3 w-3" />
                    </button>
                  </div>
                  <div className="flex-1">
                    <MoneyInput value={line.unitPrice} onValueChange={(value) => onPrice(line.id, value)} className="[&_input]:h-8 [&_input]:text-[12px]" />
                  </div>
                  <span className="w-20 text-right font-mono text-[12.5px] font-bold text-ink">{money(line.qty * line.unitPrice)}</span>
                </div>
                {line.stock != null && line.qty > line.stock && (
                  <p className="mt-1 text-[10px] font-semibold text-warn">Supera el stock disponible ({line.stock}).</p>
                )}
              </div>
            ))}
            <button
              type="button"
              onClick={onFree}
              className="flex w-full items-center justify-center gap-1.5 rounded-lg border border-dashed border-line-strong py-2 text-[11.5px] font-semibold text-faint hover:border-brand hover:text-brand"
            >
              <Plus className="h-3.5 w-3.5" /> Agregar venta libre
            </button>
          </div>
        )}
      </div>

      <div className="space-y-3 border-t border-line px-4 py-3">
        {clientId ? (
          <div className="flex items-center gap-2 rounded-xl bg-brand-soft px-2.5 py-2">
            <Avatar name={clientName} size="sm" />
            <div className="min-w-0 flex-1">
              <p className="truncate text-[11.5px] font-semibold text-ink">{clientName}</p>
              <p className="text-[10px] text-muted">Cliente asociado</p>
            </div>
            <button type="button" onClick={onClearClient} className="text-faint hover:text-ink" aria-label="Quitar cliente">
              <X className="h-3.5 w-3.5" />
            </button>
          </div>
        ) : (
          <div className="relative">
            <Input
              value={clientQuery}
              onChange={(e) => onClientQuery(e.target.value)}
              onFocus={() => onClientQuery(clientQuery)}
              placeholder="Cliente (opcional): nombre, DNI o teléfono"
              icon={UserRound}
              className="h-9 text-[12px]"
            />
            {clientOpen && clientQuery && (
              <div className="absolute z-20 mt-1 w-full overflow-hidden rounded-xl border border-line bg-surface shadow-pop">
                {clientResults.length === 0 ? (
                  <p className="px-3 py-2 text-[11.5px] text-muted">Sin coincidencias.</p>
                ) : (
                  clientResults.map((client) => (
                    <button
                      key={client.id}
                      type="button"
                      onClick={() => onSelectClient(client.id, client.name)}
                      className="flex w-full items-center gap-2 border-b border-line px-2.5 py-2 text-left last:border-0 hover:bg-canvas"
                    >
                      <Avatar name={client.name} size="sm" />
                      <div className="min-w-0">
                        <p className="truncate text-[11.5px] font-semibold text-ink">{client.name}</p>
                        <p className="text-[10px] text-muted">{client.docNumber} · {client.phone}</p>
                      </div>
                    </button>
                  ))
                )}
              </div>
            )}
          </div>
        )}

        <div>
          <p className="mb-1.5 text-[11px] font-semibold text-muted">Medio de pago</p>
          <div className="grid grid-cols-3 gap-1">
            {settings.operation.paymentMethods
              .filter((m) => m.enabled)
              .map((method) => (
                <button
                  key={method.id}
                  type="button"
                  onClick={() => onPaymentMethod(method.id as PaymentMethod)}
                  className={
                    paymentMethod === method.id
                      ? 'rounded-lg border border-brand bg-brand-soft py-1.5 text-[11px] font-semibold text-brand'
                      : 'rounded-lg border border-line py-1.5 text-[11px] font-medium text-muted hover:text-ink'
                  }
                >
                  {method.label}
                </button>
              ))}
          </div>
        </div>

        <Input value={note} onChange={(e) => onNote(e.target.value)} placeholder="Nota de la venta (opcional)" className="h-9 text-[12px]" />

        <div className="rounded-xl bg-canvas px-3 py-2.5">
          <div className="flex items-center justify-between text-[11.5px] text-muted">
            <span>Subtotal</span>
            <span className="font-mono">{money(total)}</span>
          </div>
          {totalCost > 0 && (
            <div className="flex items-center justify-between text-[10.5px] text-faint">
              <span>Costo interno</span>
              <span className="font-mono">{money(totalCost)}</span>
            </div>
          )}
          <div className="mt-1 flex items-center justify-between border-t border-line pt-1.5">
            <span className="text-[13px] font-bold text-ink">Total</span>
            <span className="font-mono text-[20px] font-extrabold text-ink">{money(total)}</span>
          </div>
        </div>

        <Button fullWidth size="lg" leftIcon={CreditCard} loading={saving} disabled={!cart.length} onClick={onConfirm}>
          Cobrar {cart.length ? money(total) : ''}
        </Button>
      </div>
    </div>
  )
}

function FreeItemModal({
  open,
  onClose,
  onAdd,
}: {
  open: boolean
  onClose: () => void
  onAdd: (line: CartLine) => void
}) {
  const [name, setName] = useState('')
  const [price, setPrice] = useState(0)
  const [qty, setQty] = useState(1)

  useEffect(() => {
    if (!open) return
    setName('')
    setPrice(0)
    setQty(1)
  }, [open])

  return (
    <Modal
      open={open}
      onClose={onClose}
      title="Venta libre"
      description="Cobra un servicio o producto sin registrarlo en el inventario."
      size="sm"
      icon={Plus}
      footer={
        <>
          <Button variant="secondary" onClick={onClose}>
            Cancelar
          </Button>
          <Button
            disabled={!name.trim() || price <= 0}
            onClick={() => {
              onAdd({
                id: uuid(),
                name: name.trim(),
                qty: Math.max(0.01, qty),
                unitPrice: price,
                unitCost: 0,
              })
              setName('')
              setPrice(0)
              setQty(1)
            }}
          >
            Agregar al carrito
          </Button>
        </>
      }
    >
      <div className="space-y-3">
        <Field label="Descripción" required>
          <Input value={name} onChange={(e) => setName(e.target.value)} placeholder="Ej. Servicio de limpieza interna" autoFocus />
        </Field>
        <div className="grid grid-cols-2 gap-2">
          <Field label="Precio">
            <MoneyInput value={price} onValueChange={setPrice} />
          </Field>
          <Field label="Cantidad">
            <Input type="number" value={qty} min={0.01} onChange={(e) => setQty(Number(e.target.value) || 1)} className="font-mono" />
          </Field>
        </div>
      </div>
    </Modal>
  )
}
