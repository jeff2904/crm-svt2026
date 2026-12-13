import { db, formatFolio, SETTINGS_ID } from './db'
import { createDefaultSettings } from './settings-defaults'
import type { Product, Sale, SaleItem, PaymentMethod, Settings } from './types'
import { nowIso, notifyDataChange, round2, uuid } from './utils'
import { makeTransaction } from './ledger'
import type { FolioClaim } from './folio'

function takeSaleCounter(settings: Settings): { folio: string; settings: Settings } {
  const counter = { ...settings.counters.V }
  const year = new Date().getFullYear()
  if (counter.year < year) {
    counter.year = year
    counter.next = 1
  }
  if (!counter.next || counter.next < 1) counter.next = 1
  const folio = formatFolio('V', counter)
  counter.next += 1
  return { folio, settings: { ...settings, counters: { ...settings.counters, V: counter } } }
}

export interface SaleInput {
  items: SaleItem[]
  paymentMethod: PaymentMethod
  clientId?: string
  clientName?: string
  note: string
  date?: string
}

export async function createSale(input: SaleInput, claimedFolio?: FolioClaim | null): Promise<Sale> {
  const items = input.items
    .filter((item) => item.name.trim() && item.qty > 0)
    .map((item) => ({
      ...item,
      qty: Math.max(0.01, Number(item.qty) || 0),
      unitPrice: round2(Number(item.unitPrice) || 0),
      unitCost: round2(Number(item.unitCost) || 0),
    }))
  if (!items.length) throw new Error('Agrega al menos un producto o concepto a la venta.')

  const total = round2(items.reduce((acc, item) => acc + item.qty * item.unitPrice, 0))
  const cost = round2(items.reduce((acc, item) => acc + item.qty * item.unitCost, 0))
  if (total < 0) throw new Error('El total no puede ser negativo.')

  const saleResult = await db.transaction('rw', [db.settings, db.sales, db.products, db.transactions], async () => {
    const settings = (await db.settings.get(SETTINGS_ID)) ?? createDefaultSettings()
    const taken = takeSaleCounter(settings)
    let settingsNext = taken.settings
    let saleFolio = taken.folio
    if (claimedFolio) {
      saleFolio = claimedFolio.folio
      const counter = { ...settingsNext.counters.V }
      counter.year = new Date().getFullYear()
      counter.next = Math.max(counter.next || 1, claimedFolio.next)
      settingsNext = { ...settingsNext, counters: { ...settingsNext.counters, V: counter } }
    }
    const now = nowIso()
    const sale: Sale = {
      id: uuid(),
      folio: saleFolio,
      date: input.date || now,
      items,
      total,
      cost,
      paymentMethod: input.paymentMethod,
      clientId: input.clientId,
      clientName: input.clientName,
      note: input.note,
      createdAt: now,
      updatedAt: now,
    }

    // Descuento de stock
    for (const item of items) {
      if (!item.productId) continue
      const product = await db.products.get(item.productId)
      if (!product) continue
      await db.products.put({
        ...product,
        stock: round2((Number(product.stock) || 0) - item.qty),
        updatedAt: now,
      })
    }

    await db.sales.add(sale)
    await db.transactions.add(
      makeTransaction({
        kind: 'ingreso',
        category: 'venta',
        method: input.paymentMethod,
        amount: total,
        description: `Venta ${sale.folio}${input.clientName ? ` · ${input.clientName}` : ''}`,
        saleId: sale.id,
        saleFolio: sale.folio,
      }),
    )
    await db.settings.put({ ...settingsNext, updatedAt: now })
    return sale
  })
  notifyDataChange()
  return saleResult
}

export async function saveProduct(input: Omit<Product, 'id' | 'createdAt' | 'updatedAt' | 'deleted'> & { id?: string }): Promise<Product> {
  const now = nowIso()
  const existing = input.id ? await db.products.get(input.id) : undefined
  const product: Product = {
    id: existing?.id ?? uuid(),
    sku: input.sku.trim(),
    name: input.name.trim(),
    category: input.category.trim() || 'General',
    brand: input.brand?.trim() || '',
    price: round2(Number(input.price) || 0),
    cost: round2(Number(input.cost) || 0),
    stock: round2(Number(input.stock) || 0),
    minStock: round2(Number(input.minStock) || 0),
    active: input.active ?? true,
    createdAt: existing?.createdAt ?? now,
    updatedAt: now,
  }
  if (!product.name) throw new Error('El nombre del producto es obligatorio.')
  if (product.sku) {
    const rows = await db.products.where('sku').equals(product.sku).toArray()
    const duplicate = rows.find((p) => !p.deleted && p.id !== product.id)
    if (duplicate) throw new Error(`El SKU ${product.sku} ya existe.`)
  }
  await db.products.put(product)
  notifyDataChange()
  return product
}

export async function adjustStock(productId: string, delta: number, _note = ''): Promise<void> {
  const product = await db.products.get(productId)
  if (!product) throw new Error('Producto no encontrado')
  const next = round2((Number(product.stock) || 0) + (Number(delta) || 0))
  await db.products.put({
    ...product,
    stock: next,
    updatedAt: nowIso(),
  })
  notifyDataChange()
}

export async function deleteProduct(productId: string): Promise<void> {
  const product = await db.products.get(productId)
  if (!product) return
  await db.products.put({ ...product, deleted: true, updatedAt: nowIso() })
  notifyDataChange()
}

export function productList(products: Product[]): Product[] {
  return products.filter((p) => !p.deleted)
}

export function lowStock(products: Product[]): Product[] {
  return products.filter((p) => !p.deleted && p.active && p.stock <= p.minStock)
}

export function inventoryValue(products: Product[]): number {
  return round2(
    products.filter((p) => !p.deleted).reduce((acc, p) => acc + (Number(p.stock) || 0) * (Number(p.cost) || 0), 0),
  )
}
