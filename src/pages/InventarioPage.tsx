import { useEffect, useMemo, useState } from 'react'
import { useLiveQuery } from 'dexie-react-hooks'
import {
  ArrowDownUp,
  Boxes,
  CircleAlert,
  CircleDollarSign,
  CirclePlus,
  Package,
  Pencil,
  Plus,
  Search,
  Trash2,
  Wallet,
} from 'lucide-react'
import { db } from '../lib/db'
import type { Product } from '../lib/types'
import { adjustStock, deleteProduct, inventoryValue, lowStock, saveProduct } from '../lib/sales'
import { cn, formatDate, money, percent, round2 } from '../lib/utils'
import { useToast } from '../components/ui/Toast'
import { useConfirm } from '../components/ui/Modal'
import { Modal } from '../components/ui/Modal'
import { PageHeader, StatCard, EmptyState, Badge, SectionCard, Menu } from '../components/ui/Misc'
import { Button, IconButton } from '../components/ui/Button'
import { Field, Input, MoneyInput, SearchInput, Select, Switch } from '../components/ui/Field'

export default function InventarioPage() {
  const toast = useToast()
  const confirm = useConfirm()
  const [query, setQuery] = useState('')
  const [category, setCategory] = useState('all')
  const [onlyLow, setOnlyLow] = useState(false)
  const [formOpen, setFormOpen] = useState(false)
  const [editing, setEditing] = useState<Product | null>(null)
  const [adjusting, setAdjusting] = useState<Product | null>(null)

  const products = useLiveQuery(async () => (await db.products.toArray()).filter((p) => !p.deleted), []) ?? []

  const categories = useMemo(() => Array.from(new Set(products.map((p) => p.category).filter(Boolean))), [products])
  const stats = useMemo(
    () => ({
      skus: products.length,
      value: inventoryValue(products),
      low: lowStock(products).length,
      out: products.filter((p) => p.stock <= 0).length,
    }),
    [products],
  )

  const filtered = useMemo(() => {
    const q = query.toLowerCase().trim()
    return products
      .filter((product) => {
        if (category !== 'all' && product.category !== category) return false
        if (onlyLow && !(product.active && product.stock <= product.minStock)) return false
        if (!q) return true
        return [product.name, product.sku, product.category, product.brand].join(' ').toLowerCase().includes(q)
      })
      .sort((a, b) => a.name.localeCompare(b.name))
  }, [products, category, onlyLow, query])

  const remove = async (product: Product) => {
    const ok = await confirm({
      title: '¿Eliminar producto?',
      description: `${product.name} se ocultará del inventario. Las ventas pasadas no se modifican.`,
      tone: 'danger',
      confirmText: 'Eliminar',
      icon: Trash2,
    })
    if (!ok) return
    await deleteProduct(product.id)
    toast.success('Producto eliminado')
  }

  return (
    <div className="anim-fade-up">
      <PageHeader
        title="Inventario"
        subtitle="Productos de mostrador con precio de venta, costo y stock mínimo."
        icon={Boxes}
        actions={
          <Button
            leftIcon={CirclePlus}
            onClick={() => {
              setEditing(null)
              setFormOpen(true)
            }}
          >
            Nuevo producto
          </Button>
        }
      />

      <div className="mb-4 grid grid-cols-2 gap-2.5 lg:grid-cols-4">
        <StatCard label="Productos" value={stats.skus} icon={Package} hint="SKUs activos e inactivos" tone="brand" />
        <StatCard label="Valor del inventario" value={money(stats.value)} icon={Wallet} hint="A costo de compra" tone="success" />
        <StatCard
          label="Stock bajo"
          value={stats.low}
          icon={CircleAlert}
          hint="Igual o bajo el mínimo"
          tone={stats.low ? 'warn' : 'neutral'}
          onClick={() => setOnlyLow(true)}
        />
        <StatCard label="Sin stock" value={stats.out} icon={Boxes} hint="Requieren reposición" tone={stats.out ? 'danger' : 'neutral'} />
      </div>

      <div className="card mb-3 p-3">
        <div className="grid gap-2 sm:grid-cols-[1fr_200px_auto] sm:items-center">
          <SearchInput value={query} onValueChange={setQuery} placeholder="Buscar producto, SKU o marca…" />
          <Select
            value={category}
            onValueChange={setCategory}
            inputSize="sm"
            options={[{ value: 'all', label: 'Todas las categorías' }, ...categories.map((c) => ({ value: c, label: c }))]}
          />
          <button
            type="button"
            onClick={() => setOnlyLow((v) => !v)}
            className={cn(
              'inline-flex h-9 items-center justify-center gap-1.5 rounded-lg border px-3 text-[12px] font-semibold transition-colors',
              onlyLow ? 'border-warn/40 bg-warn-soft text-warn' : 'border-line text-muted hover:text-ink',
            )}
          >
            <ArrowDownUp className="h-3.5 w-3.5" /> Solo stock bajo
          </button>
        </div>
      </div>

      {filtered.length === 0 ? (
        <div className="card">
          <EmptyState
            icon={Boxes}
            title={products.length === 0 ? 'Tu inventario está vacío' : 'Sin resultados'}
            description={
              products.length === 0
                ? 'Agrega productos con precio y costo para vender en mostrador y calcular márgenes.'
                : 'Cambia la búsqueda o los filtros.'
            }
            action={
              <Button
                leftIcon={Plus}
                onClick={() => {
                  setEditing(null)
                  setFormOpen(true)
                }}
              >
                Nuevo producto
              </Button>
            }
          />
        </div>
      ) : (
        <>
          {/* Desktop table */}
          <div className="card hidden overflow-hidden lg:block">
            <table className="w-full text-[12.5px]">
              <thead className="bg-canvas text-[10.5px] uppercase tracking-wider text-faint">
                <tr>
                  <th className="px-4 py-2.5 text-left font-bold">Producto</th>
                  <th className="px-3 py-2.5 text-left font-bold">Categoría</th>
                  <th className="px-3 py-2.5 text-right font-bold">Costo</th>
                  <th className="px-3 py-2.5 text-right font-bold">Precio</th>
                  <th className="px-3 py-2.5 text-right font-bold">Margen</th>
                  <th className="px-3 py-2.5 text-center font-bold">Stock</th>
                  <th className="px-3 py-2.5 text-right font-bold">Acciones</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-line">
                {filtered.map((product) => {
                  const margin = product.price > 0 ? round2(((product.price - product.cost) / product.price) * 100) : 0
                  const low = product.stock <= product.minStock
                  return (
                    <tr key={product.id} className={cn('transition-colors hover:bg-canvas/40', !product.active && 'opacity-60')}>
                      <td className="px-4 py-2.5">
                        <p className="font-semibold text-ink">{product.name}</p>
                        <p className="font-mono text-[10.5px] text-faint">
                          {product.sku || 'sin SKU'} {product.brand ? `· ${product.brand}` : ''}
                        </p>
                      </td>
                      <td className="px-3 py-2.5 text-muted">{product.category}</td>
                      <td className="px-3 py-2.5 text-right font-mono text-muted">{money(product.cost)}</td>
                      <td className="px-3 py-2.5 text-right font-mono font-semibold text-ink">{money(product.price)}</td>
                      <td className="px-3 py-2.5 text-right">
                        <span className={cn('font-mono text-[11.5px] font-semibold', margin >= 30 ? 'text-eg' : margin >= 10 ? 'text-warn' : 'text-danger')}>
                          {margin}%
                        </span>
                      </td>
                      <td className="px-3 py-2.5 text-center">
                        <span
                          className={cn(
                            'inline-flex min-w-9 items-center justify-center rounded-lg px-1.5 py-0.5 font-mono text-[12px] font-bold',
                            product.stock <= 0
                              ? 'bg-danger-soft text-danger'
                              : low
                                ? 'bg-warn-soft text-warn'
                                : 'bg-eg-soft text-eg',
                          )}
                        >
                          {product.stock}
                        </span>
                        <p className="mt-0.5 text-[9.5px] text-faint">mín. {product.minStock}</p>
                      </td>
                      <td className="px-3 py-2.5">
                        <div className="flex items-center justify-end gap-1">
                          <Button variant="ghost" size="xs" leftIcon={ArrowDownUp} onClick={() => setAdjusting(product)}>
                            Stock
                          </Button>
                          <IconButton
                            icon={Pencil}
                            label="Editar"
                            size="sm"
                            onClick={() => {
                              setEditing(product)
                              setFormOpen(true)
                            }}
                          />
                          <IconButton icon={Trash2} label="Eliminar" size="sm" onClick={() => void remove(product)} />
                        </div>
                      </td>
                    </tr>
                  )
                })}
              </tbody>
            </table>
          </div>

          {/* Mobile cards */}
          <div className="grid gap-2 lg:hidden">
            {filtered.map((product) => {
              const low = product.stock <= product.minStock
              return (
                <div key={product.id} className="card p-3.5">
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <p className="truncate text-[13px] font-bold text-ink">{product.name}</p>
                      <p className="font-mono text-[10.5px] text-faint">{product.sku || 'sin SKU'} · {product.category}</p>
                    </div>
                    <Menu
                      label="Acciones"
                      items={[
                        {
                          label: 'Editar',
                          icon: Pencil,
                          onClick: () => {
                            setEditing(product)
                            setFormOpen(true)
                          },
                        },
                        { label: 'Ajustar stock', icon: ArrowDownUp, onClick: () => setAdjusting(product) },
                        { label: 'Eliminar', icon: Trash2, onClick: () => void remove(product), danger: true, separator: true },
                      ]}
                    />
                  </div>
                  <div className="mt-2 flex items-center justify-between">
                    <div>
                      <p className="font-mono text-[15px] font-bold text-ink">{money(product.price)}</p>
                      <p className="text-[10.5px] text-faint">Costo {money(product.cost)}</p>
                    </div>
                    <div className="text-right">
                      <span
                        className={cn(
                          'inline-flex rounded-lg px-2 py-1 font-mono text-[13px] font-bold',
                          product.stock <= 0 ? 'bg-danger-soft text-danger' : low ? 'bg-warn-soft text-warn' : 'bg-eg-soft text-eg',
                        )}
                      >
                        {product.stock} u.
                      </span>
                      <p className="mt-0.5 text-[10px] text-faint">mín. {product.minStock}</p>
                    </div>
                  </div>
                </div>
              )
            })}
          </div>
        </>
      )}

      <ProductModal
        open={formOpen}
        onClose={() => setFormOpen(false)}
        product={editing}
        categories={categories}
        onSaved={() => toast.success(editing ? 'Producto actualizado' : 'Producto creado')}
      />
      <StockModal
        product={adjusting}
        onClose={() => setAdjusting(null)}
        onSaved={() => toast.success('Stock actualizado')}
      />
    </div>
  )
}

function ProductModal({
  open,
  onClose,
  product,
  categories,
  onSaved,
}: {
  open: boolean
  onClose: () => void
  product: Product | null
  categories: string[]
  onSaved: () => void
}) {
  const toast = useToast()
  const [sku, setSku] = useState(product?.sku || '')
  const [name, setName] = useState(product?.name || '')
  const [category, setCategory] = useState(product?.category || 'General')
  const [brand, setBrand] = useState(product?.brand || '')
  const [price, setPrice] = useState(product?.price || 0)
  const [cost, setCost] = useState(product?.cost || 0)
  const [stock, setStock] = useState(product?.stock || 0)
  const [minStock, setMinStock] = useState(product?.minStock || 0)
  const [active, setActive] = useState(product?.active ?? true)
  const [saving, setSaving] = useState(false)

  useEffect(() => {
    if (!open) return
    setSku(product?.sku || '')
    setName(product?.name || '')
    setCategory(product?.category || 'General')
    setBrand(product?.brand || '')
    setPrice(product?.price || 0)
    setCost(product?.cost || 0)
    setStock(product?.stock || 0)
    setMinStock(product?.minStock || 0)
    setActive(product?.active ?? true)
  }, [open, product?.id])

  const submit = async () => {
    setSaving(true)
    try {
      await saveProduct({
        id: product?.id,
        sku,
        name,
        category,
        brand,
        price,
        cost,
        stock,
        minStock,
        active,
      })
      onSaved()
      onClose()
    } catch (error) {
      toast.error('No se pudo guardar', error instanceof Error ? error.message : undefined)
    } finally {
      setSaving(false)
    }
  }

  const margin = price > 0 ? round2(((price - cost) / price) * 100) : 0

  return (
    <Modal
      open={open}
      onClose={onClose}
      title={product ? 'Editar producto' : 'Nuevo producto'}
      description="Precio de venta y costo de compra permiten calcular margen y valor del inventario."
      size="md"
      icon={Boxes}
      footer={
        <>
          <Button variant="secondary" onClick={onClose}>
            Cancelar
          </Button>
          <Button loading={saving} onClick={submit} disabled={!name.trim()}>
            {product ? 'Guardar cambios' : 'Crear producto'}
          </Button>
        </>
      }
    >
      <div className="grid gap-3 sm:grid-cols-2">
        <Field label="Nombre" required className="sm:col-span-2">
          <Input value={name} onChange={(e) => setName(e.target.value)} placeholder="Ej. Cargador universal 65 W" autoFocus />
        </Field>
        <Field label="SKU / código">
          <Input value={sku} onChange={(e) => setSku(e.target.value.toUpperCase())} placeholder="Ej. CAR-65W" className="font-mono" />
        </Field>
        <Field label="Categoría">
          <Input value={category} onChange={(e) => setCategory(e.target.value)} list="product-categories" />
          <datalist id="product-categories">
            {Array.from(new Set([...categories, 'General', 'Repuestos', 'Accesorios', 'Servicios'])).map((c) => (
              <option key={c} value={c} />
            ))}
          </datalist>
        </Field>
        <Field label="Marca" className="sm:col-span-2">
          <Input value={brand} onChange={(e) => setBrand(e.target.value)} placeholder="Opcional" />
        </Field>
        <Field label="Costo de compra">
          <MoneyInput value={cost} onValueChange={setCost} />
        </Field>
        <Field label="Precio de venta">
          <MoneyInput value={price} onValueChange={setPrice} />
        </Field>
        <Field label="Stock actual">
          <Input
            type="number"
            value={stock}
            onChange={(e) => setStock(Number(e.target.value) || 0)}
            className="font-mono"
          />
        </Field>
        <Field label="Stock mínimo" hint="Se alerta cuando el stock llegue a este valor.">
          <Input
            type="number"
            value={minStock}
            onChange={(e) => setMinStock(Number(e.target.value) || 0)}
            className="font-mono"
          />
        </Field>
        <div className="sm:col-span-2 flex items-center justify-between rounded-xl bg-canvas px-3 py-2.5">
          <div>
            <p className="text-[12px] font-semibold text-ink">Producto activo</p>
            <p className="text-[11px] text-muted">Los inactivos no aparecen en ventas.</p>
          </div>
          <Switch checked={active} onCheckedChange={setActive} />
        </div>
        {price > 0 && (
          <div className="sm:col-span-2 flex items-center justify-between rounded-xl border border-line px-3 py-2 text-[12px]">
            <span className="text-muted">Margen estimado</span>
            <span className={cn('font-mono font-bold', margin >= 30 ? 'text-eg' : margin >= 10 ? 'text-warn' : 'text-danger')}>
              {margin}% · {money(price - cost)}
            </span>
          </div>
        )}
      </div>
    </Modal>
  )
}

function StockModal({
  product,
  onClose,
  onSaved,
}: {
  product: Product | null
  onClose: () => void
  onSaved: () => void
}) {
  const toast = useToast()
  const [delta, setDelta] = useState(1)
  const [saving, setSaving] = useState(false)

  useEffect(() => {
    if (product) setDelta(1)
  }, [product?.id])

  return (
    <Modal
      open={Boolean(product)}
      onClose={onClose}
      title="Ajustar stock"
      description={product ? `${product.name} · stock actual ${product.stock}` : undefined}
      size="sm"
      icon={ArrowDownUp}
      footer={
        <>
          <Button variant="secondary" onClick={onClose}>
            Cancelar
          </Button>
          <Button
            loading={saving}
            onClick={async () => {
              if (!product) return
              setSaving(true)
              try {
                await adjustStock(product.id, delta)
                onSaved()
                onClose()
              } catch (error) {
                toast.error('No se pudo ajustar', error instanceof Error ? error.message : undefined)
              } finally {
                setSaving(false)
              }
            }}
            disabled={!delta}
          >
            Aplicar
          </Button>
        </>
      }
    >
      <div className="space-y-3">
        <Field label="Cantidad a sumar o restar" hint="Usa números negativos para retirar unidades.">
          <Input
            type="number"
            value={delta}
            onChange={(e) => setDelta(Number(e.target.value) || 0)}
            className="font-mono"
            autoFocus
          />
        </Field>
        <div className="grid grid-cols-4 gap-1.5">
          {[-5, -1, 1, 5].map((value) => (
            <button
              key={value}
              type="button"
              onClick={() => setDelta(value)}
              className="rounded-lg border border-line py-2 font-mono text-[12px] font-semibold text-muted hover:border-brand hover:text-brand"
            >
              {value > 0 ? `+${value}` : value}
            </button>
          ))}
        </div>
        {product && (
          <p className="rounded-lg bg-canvas px-3 py-2 text-[11.5px] text-muted">
            Nuevo stock: <strong className="font-mono text-ink">{round2(product.stock + delta)}</strong>
          </p>
        )}
      </div>
    </Modal>
  )
}
