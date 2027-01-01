import { db, formatFolio, type CounterKind, SETTINGS_ID } from './db'
import { createDefaultSettings } from './settings-defaults'
import type {
  Client,
  Equipment,
  EquipmentChecklist,
  Order,
  OrderPayment,
  OrderQuote,
  OrderWarrantyInfo,
  PaymentMethod,
  ServiceType,
  Settings,
  Transaction,
} from './types'
import { normalizeDoc, nowIso, notifyDataChange, randomPublicCode, round2, uuid } from './utils'
import { paymentTransaction } from './ledger'
import { isAbandonedOrder, isDeliveryBlocked, suggestedQuoteTotal, warrantyDaysFor } from './order-math'
import type { FolioClaim } from './folio'

export interface IntakeFolioOptions {
  order?: FolioClaim | null
  equipment?: FolioClaim | null
}

function applyClaimedCounter(settings: Settings, kind: CounterKind, claim: FolioClaim | null | undefined): Settings {
  if (!claim?.next) return settings
  const counter = { ...settings.counters[kind] }
  counter.year = new Date().getFullYear()
  counter.next = Math.max(counter.next || 1, claim.next)
  return { ...settings, counters: { ...settings.counters, [kind]: counter } }
}

async function uniquePublicCode(): Promise<string> {
  const used = new Set((await db.orders.toArray()).map((order) => order.publicCode).filter(Boolean))
  for (let attempt = 0; attempt < 12; attempt += 1) {
    const code = randomPublicCode(8)
    if (!used.has(code)) return code
  }
  return randomPublicCode(10)
}

function takeCounter(settings: Settings, kind: CounterKind): { folio: string; settings: Settings } {
  const counter = { ...settings.counters[kind] }
  const year = new Date().getFullYear()
  if (counter.year < year) {
    counter.year = year
    counter.next = 1
  }
  if (!counter.next || counter.next < 1) counter.next = 1
  const folio = formatFolio(kind, counter)
  counter.next += 1
  return {
    folio,
    settings: { ...settings, counters: { ...settings.counters, [kind]: counter } },
  }
}

export interface IntakeInput {
  client: {
    id?: string
    docType: Client['docType']
    docNumber: string
    name: string
    phone: string
    email: string
    address: string
    city: string
  }
  equipment: {
    id?: string
    code?: string
    type: string
    brand: string
    model: string
    serial: string
    notes: string
  }
  serviceType: ServiceType
  issue: string
  accessories: string[]
  observations: string
  checklist: EquipmentChecklist
  photos: string[]
  warrantyInfo: OrderWarrantyInfo | null
  diagnosis: {
    fee: number
    chargedAtIntake: boolean
    paidAtIntake: number
    paymentMethod: PaymentMethod
    notes: string
  }
  reentry: boolean
  clientSignatureUrl: string | null
  acceptedTerms: boolean
  notes: string
}

export interface IntakeResult {
  order: Order
  client: Client
  equipment: Equipment
}

export async function createIntake(input: IntakeInput, folios?: IntakeFolioOptions): Promise<IntakeResult> {
  const result = await db.transaction(
    'rw',
    [db.settings, db.clients, db.equipment, db.orders, db.transactions],
    async () => {
      let settings = (await db.settings.get(SETTINGS_ID)) ?? createDefaultSettings()
      const now = nowIso()
      const docNumber = normalizeDoc(input.client.docNumber)

      // ---------- Cliente ----------
      let client: Client | undefined
      if (input.client.id) {
        client = await db.clients.get(input.client.id)
        if (client?.deleted) client = undefined
      }
      if (!client && docNumber) {
        const matches = await db.clients.where('docNumber').equals(docNumber).toArray()
        client = matches.find((c) => !c.deleted)
      }
      if (!client && input.client.phone) {
        const matches = await db.clients.where('phone').equals(input.client.phone).toArray()
        client = matches.find((c) => !c.deleted)
      }
      if (client) {
        client = {
          ...client,
          docType: input.client.docType,
          docNumber: docNumber || client.docNumber,
          name: input.client.name.trim() || client.name,
          phone: input.client.phone || client.phone,
          email: input.client.email || client.email,
          address: input.client.address || client.address,
          city: input.client.city || client.city,
          updatedAt: now,
        }
        await db.clients.put(client)
      } else {
        client = {
          id: uuid(),
          docType: input.client.docType,
          docNumber,
          name: input.client.name.trim(),
          phone: input.client.phone,
          email: input.client.email,
          address: input.client.address,
          city: input.client.city,
          notes: '',
          createdAt: now,
          updatedAt: now,
        }
        await db.clients.add(client)
      }

      // ---------- Equipo ----------
      let equipment: Equipment | undefined
      let existingEquipment = false
      if (input.equipment.id) {
        equipment = await db.equipment.get(input.equipment.id)
        if (equipment?.deleted) equipment = undefined
        if (equipment) existingEquipment = true
      }
      if (!equipment && input.equipment.code) {
        const matches = await db.equipment.where('code').equals(input.equipment.code).toArray()
        const found = matches.find((e) => !e.deleted)
        if (found) {
          equipment = found
          existingEquipment = true
        }
      }
      if (equipment) {
        equipment = {
          ...equipment,
          clientId: client.id,
          type: input.equipment.type || equipment.type,
          brand: input.equipment.brand || equipment.brand,
          model: input.equipment.model || equipment.model,
          serial: input.equipment.serial || equipment.serial,
          notes: input.equipment.notes || equipment.notes,
          updatedAt: now,
        }
        await db.equipment.put(equipment)
      } else {
        let code: string
        if (folios?.equipment) {
          code = folios.equipment.folio
          settings = applyClaimedCounter(settings, 'EQ', folios.equipment)
        } else {
          const taken = takeCounter(settings, 'EQ')
          settings = taken.settings
          code = taken.folio
        }
        equipment = {
          id: uuid(),
          code,
          clientId: client.id,
          type: input.equipment.type,
          brand: input.equipment.brand,
          model: input.equipment.model,
          serial: input.equipment.serial,
          notes: input.equipment.notes,
          createdAt: now,
          updatedAt: now,
        }
        await db.equipment.add(equipment)
      }

      // ---------- Orden ----------
      let orderFolio: string
      if (folios?.order) {
        orderFolio = folios.order.folio
        settings = applyClaimedCounter(settings, input.serviceType, folios.order)
      } else {
        const orderTaken = takeCounter(settings, input.serviceType)
        settings = orderTaken.settings
        orderFolio = orderTaken.folio
      }
      const fee = input.serviceType === 'EG' ? 0 : round2(Math.max(0, input.diagnosis.fee))
      const diagnosticPaid =
        input.serviceType === 'FG' && input.diagnosis.chargedAtIntake
          ? round2(Math.min(Math.max(0, input.diagnosis.paidAtIntake), fee || input.diagnosis.paidAtIntake))
          : 0

      const payments: OrderPayment[] = []
      const orderId = uuid()
      let paymentTransactionRow: Transaction | null = null
      if (diagnosticPaid > 0) {
        const base: Order = {
          id: orderId,
          folio: orderFolio,
          type: input.serviceType,
          status: 'recibido',
          trackingToken: '',
          clientId: client.id,
          client: {
            name: client.name,
            docType: client.docType,
            docNumber: client.docNumber,
            phone: client.phone,
            address: client.address,
            city: client.city,
          },
          equipmentId: equipment.id,
          equipmentCode: equipment.code,
          equipment: {
            type: equipment.type,
            brand: equipment.brand,
            model: equipment.model,
            serial: equipment.serial,
          },
          reentry: input.reentry || existingEquipment,
          issue: input.issue,
          accessories: input.accessories,
          observations: input.observations,
          checklist: input.checklist,
          photos: input.photos,
          warrantyInfo: input.warrantyInfo,
          diagnosis: {
            fee,
            chargedAtIntake: input.diagnosis.chargedAtIntake,
            paidAtIntake: diagnosticPaid,
            paymentMethod: input.diagnosis.paymentMethod,
            decision: 'pending',
            notes: input.diagnosis.notes,
          },
          quote: { items: [], labor: 0, discount: 0, agreedTotal: 0 },
          payments: [],
          liquidation: null,
          statusHistory: [],
          clientSignatureUrl: null,
          acceptedTerms: input.acceptedTerms,
          notes: '',
          createdAt: now,
          updatedAt: now,
        }
        paymentTransactionRow = paymentTransaction(base, diagnosticPaid, input.diagnosis.paymentMethod, 'diagnostico')
        payments.push({
          id: uuid(),
          amount: diagnosticPaid,
          method: input.diagnosis.paymentMethod,
          at: now,
          kind: 'diagnostico',
          note: 'Cobro de diagnóstico al ingreso',
          transactionId: paymentTransactionRow.id,
        })
      }

      const order: Order = {
        id: orderId,
        folio: orderFolio,
        type: input.serviceType,
        status: 'recibido',
        trackingToken: uuid(),
        publicCode: await uniquePublicCode(),
        clientId: client.id,
        client: {
          name: client.name,
          docType: client.docType,
          docNumber: client.docNumber,
          phone: client.phone,
          address: client.address,
          city: client.city,
        },
        equipmentId: equipment.id,
        equipmentCode: equipment.code,
        equipment: {
          type: equipment.type,
          brand: equipment.brand,
          model: equipment.model,
          serial: equipment.serial,
        },
        reentry: input.reentry || existingEquipment,
        issue: input.issue,
        accessories: input.accessories,
        observations: input.observations,
        checklist: input.checklist,
        photos: input.photos,
        warrantyInfo: input.serviceType === 'EG' ? input.warrantyInfo : null,
        diagnosis: {
          fee,
          chargedAtIntake: input.diagnosis.chargedAtIntake,
          paidAtIntake: diagnosticPaid,
          paymentMethod: input.diagnosis.paymentMethod,
          decision: 'pending',
          notes: input.diagnosis.notes,
        },
        quote: { items: [], labor: 0, discount: 0, agreedTotal: 0 },
        payments,
        liquidation: null,
        workPerformed: '',
        repairTechnician: '',
        statusSince: now,
        statusHistory: [{ status: 'recibido', at: now, note: 'Recepción registrada' }],
        clientSignatureUrl: input.clientSignatureUrl,
        clientSignedAt: input.clientSignatureUrl ? now : undefined,
        acceptedTerms: input.acceptedTerms,
        ticketEnabled: true,
        ticketExpiresAt: new Date(Date.now() + Math.max(1, settings.operation.abandonmentDays || 30) * 86_400_000).toISOString(),
        ticketTermsSnapshot: settings.documents.ticketTerms,
        ticketAbandonmentNoteSnapshot: settings.documents.abandonmentNote,
        notes: input.notes,
        createdAt: now,
        updatedAt: now,
      }

      await db.orders.add(order)
      if (paymentTransactionRow) await db.transactions.add(paymentTransactionRow)
      await db.settings.put({ ...settings, updatedAt: now })

      return { order, client, equipment }
    },
  )
  notifyDataChange()
  return result
}

export interface BatchIntakeInput {
  items: IntakeInput[]
}

export interface BatchIntakeResult {
  orders: Order[]
  client: Client
  equipment: Equipment[]
  batchId: string
  batchCode: string
}

function makeBatchCode(): string {
  const now = new Date()
  const date = `${now.getFullYear()}${String(now.getMonth() + 1).padStart(2, '0')}${String(now.getDate()).padStart(2, '0')}`
  return `LOTE-${date}-${uuid().slice(0, 4).toUpperCase()}`
}

async function resolveClientForBatch(input: IntakeInput['client'], now: string): Promise<Client> {
  const docNumber = normalizeDoc(input.docNumber)
  let client: Client | undefined
  if (input.id) {
    client = await db.clients.get(input.id)
    if (client?.deleted) client = undefined
  }
  if (!client && docNumber) {
    const matches = await db.clients.where('docNumber').equals(docNumber).toArray()
    client = matches.find((c) => !c.deleted)
  }
  if (!client && input.phone) {
    const matches = await db.clients.where('phone').equals(input.phone).toArray()
    client = matches.find((c) => !c.deleted)
  }
  if (client) {
    client = {
      ...client,
      docType: input.docType,
      docNumber: docNumber || client.docNumber,
      name: input.name.trim() || client.name,
      phone: input.phone || client.phone,
      email: input.email || client.email,
      address: input.address || client.address,
      city: input.city || client.city,
      updatedAt: now,
    }
    await db.clients.put(client)
    return client
  }
  const created: Client = {
    id: uuid(),
    docType: input.docType,
    docNumber,
    name: input.name.trim(),
    phone: input.phone,
    email: input.email,
    address: input.address,
    city: input.city,
    notes: '',
    createdAt: now,
    updatedAt: now,
  }
  await db.clients.add(created)
  return created
}

async function createOrderForBatchItem(params: {
  client: Client
  input: IntakeInput
  settings: Settings
  now: string
  batchId: string
  batchCode: string
  batchIndex: number
  batchSize: number
  folios?: IntakeFolioOptions
}): Promise<{ order: Order; equipment: Equipment; settings: Settings }> {
  const { client, input, now, batchId, batchCode, batchIndex, batchSize, folios } = params
  let settings = params.settings

  let equipment: Equipment | undefined
  let existingEquipment = false
  if (input.equipment.id) {
    equipment = await db.equipment.get(input.equipment.id)
    if (equipment?.deleted) equipment = undefined
    if (equipment) existingEquipment = true
  }
  if (!equipment && input.equipment.code) {
    const matches = await db.equipment.where('code').equals(input.equipment.code).toArray()
    const found = matches.find((e) => !e.deleted)
    if (found) {
      equipment = found
      existingEquipment = true
    }
  }
  if (equipment) {
    equipment = {
      ...equipment,
      clientId: client.id,
      type: input.equipment.type || equipment.type,
      brand: input.equipment.brand || equipment.brand,
      model: input.equipment.model || equipment.model,
      serial: input.equipment.serial || equipment.serial,
      notes: input.equipment.notes || equipment.notes,
      updatedAt: now,
    }
    await db.equipment.put(equipment)
  } else {
    let code: string
    if (folios?.equipment) {
      code = folios.equipment.folio
      settings = applyClaimedCounter(settings, 'EQ', folios.equipment)
    } else {
      const taken = takeCounter(settings, 'EQ')
      settings = taken.settings
      code = taken.folio
    }
    equipment = {
      id: uuid(),
      code,
      clientId: client.id,
      type: input.equipment.type,
      brand: input.equipment.brand,
      model: input.equipment.model,
      serial: input.equipment.serial,
      notes: input.equipment.notes,
      createdAt: now,
      updatedAt: now,
    }
    await db.equipment.add(equipment)
  }

  let orderFolio: string
  if (folios?.order) {
    orderFolio = folios.order.folio
    settings = applyClaimedCounter(settings, input.serviceType, folios.order)
  } else {
    const orderTaken = takeCounter(settings, input.serviceType)
    settings = orderTaken.settings
    orderFolio = orderTaken.folio
  }
  const fee = input.serviceType === 'EG' ? 0 : round2(Math.max(0, input.diagnosis.fee))
  const diagnosticPaid =
    input.serviceType === 'FG' && input.diagnosis.chargedAtIntake
      ? round2(Math.min(Math.max(0, input.diagnosis.paidAtIntake), fee || input.diagnosis.paidAtIntake))
      : 0

  const order: Order = {
    id: uuid(),
    folio: orderFolio,
    type: input.serviceType,
    status: 'recibido',
    trackingToken: uuid(),
    publicCode: await uniquePublicCode(),
    clientId: client.id,
    client: {
      name: client.name,
      docType: client.docType,
      docNumber: client.docNumber,
      phone: client.phone,
      address: client.address,
      city: client.city,
    },
    equipmentId: equipment.id,
    equipmentCode: equipment.code,
    equipment: {
      type: equipment.type,
      brand: equipment.brand,
      model: equipment.model,
      serial: equipment.serial,
    },
    reentry: input.reentry || existingEquipment,
    issue: input.issue,
    accessories: input.accessories,
    observations: input.observations,
    checklist: input.checklist,
    photos: input.photos,
    warrantyInfo: input.serviceType === 'EG' ? input.warrantyInfo : null,
    diagnosis: {
      fee,
      chargedAtIntake: input.diagnosis.chargedAtIntake,
      paidAtIntake: diagnosticPaid,
      paymentMethod: input.diagnosis.paymentMethod,
      decision: 'pending',
      notes: input.diagnosis.notes,
    },
    quote: { items: [], labor: 0, discount: 0, agreedTotal: 0 },
    payments: [],
    liquidation: null,
    workPerformed: '',
    repairTechnician: '',
    batchId,
    batchCode,
    batchIndex,
    batchSize,
    statusSince: now,
    statusHistory: [
      { status: 'recibido', at: now, note: `Recepción múltiple ${batchCode} (${batchIndex}/${batchSize})` },
    ],
    clientSignatureUrl: input.clientSignatureUrl,
    clientSignedAt: input.clientSignatureUrl ? now : undefined,
    acceptedTerms: input.acceptedTerms,
    ticketEnabled: true,
    ticketExpiresAt: new Date(Date.now() + Math.max(1, settings.operation.abandonmentDays || 30) * 86_400_000).toISOString(),
    ticketTermsSnapshot: settings.documents.ticketTerms,
    ticketAbandonmentNoteSnapshot: settings.documents.abandonmentNote,
    notes: input.notes,
    createdAt: now,
    updatedAt: now,
  }

  if (diagnosticPaid > 0) {
    const tx = paymentTransaction(order, diagnosticPaid, input.diagnosis.paymentMethod, 'diagnostico')
    order.payments = [
      {
        id: uuid(),
        amount: diagnosticPaid,
        method: input.diagnosis.paymentMethod,
        at: now,
        kind: 'diagnostico',
        note: 'Cobro de diagnóstico al ingreso',
        transactionId: tx.id,
      },
    ]
    await db.transactions.add(tx)
  }

  await db.orders.add(order)
  return { order, equipment, settings }
}

/**
 * Registra una visita con varios equipos. Crea una orden independiente por equipo
 * (con su propio folio, QR, estado y ticket) y las agrupa con batchId/batchCode.
 */
export async function createIntakeBatch(input: BatchIntakeInput, folios?: IntakeFolioOptions[]): Promise<BatchIntakeResult> {
  if (!input.items.length) throw new Error('Agrega al menos un equipo.')
  const result = await db.transaction(
    'rw',
    [db.settings, db.clients, db.equipment, db.orders, db.transactions],
    async () => {
      let settings = (await db.settings.get(SETTINGS_ID)) ?? createDefaultSettings()
      const now = nowIso()
      const first = input.items[0]
      const client = await resolveClientForBatch(first.client, now)
      const batchId = uuid()
      const batchCode = makeBatchCode()
      const seen = new Set<string>()
      const orders: Order[] = []
      const equipmentList: Equipment[] = []

      for (let index = 0; index < input.items.length; index += 1) {
        const item = input.items[index]
        const code = item.equipment.code?.trim().toUpperCase()
        const identity = item.equipment.id ? `id:${item.equipment.id}` : code ? `code:${code}` : ''
        if (identity && seen.has(identity)) throw new Error(`El equipo ${code || item.equipment.id} está repetido en el lote.`)
        if (identity) seen.add(identity)
        const result = await createOrderForBatchItem({
          client,
          input: item,
          settings,
          now,
          batchId,
          batchCode,
          batchIndex: index + 1,
          batchSize: input.items.length,
          folios: folios?.[index],
        })
        settings = result.settings
        orders.push(result.order)
        equipmentList.push(result.equipment)
      }

      await db.settings.put({ ...settings, updatedAt: now })
      return { orders, client, equipment: equipmentList, batchId, batchCode }
    },
  )
  notifyDataChange()
  return result
}

export async function getOrder(id: string): Promise<Order | undefined> {
  const order = await db.orders.get(id)
  return order && !order.deleted ? order : undefined
}

export async function listActiveOrders(): Promise<Order[]> {
  const rows = await db.orders.toArray()
  return rows.filter((o) => !o.deleted)
}

function touchHistory(order: Order, status: Order['status'], note?: string): Order['statusHistory'] {
  return [...order.statusHistory, { status, at: nowIso(), note }]
}

export async function moveOrderStatus(
  orderId: string,
  status: Order['status'],
  note?: string,
  waitReason?: Order['waitReason'],
): Promise<void> {
  if (status === 'entregado' || status === 'no_reparado' || status === 'cancelado' || status === 'garantia_rechazada') {
    throw new Error('Usa la acción de cierre, cancelación o entrega para este estado.')
  }
  const order = await db.orders.get(orderId)
  if (!order) throw new Error('Orden no encontrada')
  if (order.status === status) {
    if (status === 'espera' && waitReason && waitReason !== order.waitReason) {
      const now = nowIso()
      await db.orders.put({
        ...order,
        waitReason,
        statusSince: now,
        statusHistory: touchHistory(
          order,
          'espera',
          waitReason === 'approval' ? 'En espera de aprobación del cliente' : 'En espera de repuesto',
        ),
        updatedAt: now,
      })
      notifyDataChange()
    }
    return
  }
  const now = nowIso()
  const reason = status === 'espera' ? waitReason || (order.type === 'FG' && order.diagnosis.decision === 'pending' ? 'approval' : 'part') : undefined
  await db.orders.put({
    ...order,
    status,
    statusSince: now,
    waitReason: reason,
    statusHistory: touchHistory(order, status, note),
    updatedAt: now,
  })
  notifyDataChange()
}

/** Marca la revisión inicial de una orden EG (o de garantía) sin diagnóstico cobrado. */
export async function markReviewed(orderId: string): Promise<void> {
  const order = await db.orders.get(orderId)
  if (!order) throw new Error('Orden no encontrada')
  if (order.type !== 'EG') throw new Error('En FG registra el diagnóstico/cotización.')
  const now = nowIso()
  const nextStatus: Order['status'] = order.status === 'recibido' ? 'diagnostico' : order.status
  await db.orders.put({
    ...order,
    status: nextStatus,
    statusSince: nextStatus === order.status ? order.statusSince ?? now : now,
    reviewedAt: order.reviewedAt ?? now,
    waitReason: nextStatus === 'espera' ? order.waitReason : undefined,
    statusHistory:
      nextStatus === order.status
        ? order.statusHistory
        : touchHistory(order, nextStatus, 'Revisión inicial registrada'),
    updatedAt: now,
  })
  notifyDataChange()
}

/** Cierra la orden porque el cliente desiste del servicio. No reutiliza el folio. */
export async function cancelOrder(orderId: string, reason: string, cancelledBy?: string): Promise<void> {
  const order = await db.orders.get(orderId)
  if (!order) throw new Error('Orden no encontrada')
  if (
    order.status === 'entregado' ||
    order.status === 'no_reparado' ||
    order.status === 'cancelado' ||
    order.status === 'garantia_rechazada'
  )
    return
  const cleanReason = reason.trim()
  if (!cleanReason) throw new Error('Indica el motivo de la cancelación.')
  const now = nowIso()
  await db.orders.put({
    ...order,
    status: 'cancelado',
    statusSince: now,
    cancelledAt: now,
    cancelReason: cleanReason,
    cancelledBy: cancelledBy?.trim() || undefined,
    waitReason: undefined,
    warrantyUntil: undefined,
    closedAt: order.closedAt ?? now,
    statusHistory: touchHistory(order, 'cancelado', `Cliente desiste: ${cleanReason}`),
    updatedAt: now,
  })
  notifyDataChange()
}

export async function updateOrderData(
  orderId: string,
  patch: Partial<
    Pick<
      Order,
      'issue' | 'accessories' | 'observations' | 'checklist' | 'warrantyInfo' | 'notes' | 'photos' | 'workPerformed' | 'repairTechnician'
    >
  >,
): Promise<void> {
  const order = await db.orders.get(orderId)
  if (!order) throw new Error('Orden no encontrada')
  await db.orders.put({ ...order, ...patch, updatedAt: nowIso() })
  notifyDataChange()
}

export async function saveQuote(orderId: string, quote: OrderQuote): Promise<void> {
  const order = await db.orders.get(orderId)
  if (!order) throw new Error('Orden no encontrada')
  const clean: OrderQuote = {
    items: quote.items
      .filter((item) => item.name.trim())
      .map((item) => ({
        ...item,
        qty: Math.max(0, Number(item.qty) || 0),
        unitCost: round2(Number(item.unitCost) || 0),
        unitPrice: round2(Number(item.unitPrice) || 0),
      })),
    labor: round2(Number(quote.labor) || 0),
    discount: round2(Number(quote.discount) || 0),
    agreedTotal: round2(Number(quote.agreedTotal) || 0),
    approvedAt: quote.approvedAt ?? order.quote.approvedAt,
  }
  if (!clean.agreedTotal) clean.agreedTotal = suggestedQuoteTotal(clean)
  const now = nowIso()
  const nextStatus: Order['status'] = order.status === 'recibido' ? 'diagnostico' : order.status
  await db.orders.put({
    ...order,
    status: nextStatus,
    statusSince: nextStatus === order.status ? order.statusSince ?? now : now,
    quote: clean,
    diagnosedAt: order.diagnosedAt ?? now,
    statusHistory:
      nextStatus === order.status
        ? order.statusHistory
        : touchHistory(order, nextStatus, 'Diagnóstico/cotización registrada'),
    updatedAt: now,
  })
  notifyDataChange()
}

export async function setDiagnosisDecision(
  orderId: string,
  decision: 'accepted' | 'rejected' | 'irreparable',
  note?: string,
): Promise<void> {
  const order = await db.orders.get(orderId)
  if (!order) throw new Error('Orden no encontrada')
  if (order.type === 'EG') throw new Error('Las órdenes en garantía no llevan diagnóstico cobrado.')
  const now = nowIso()

  if (decision === 'accepted') {
    const agreed = order.quote.agreedTotal || suggestedQuoteTotal(order.quote)
    const nextStatus: Order['status'] =
      order.status === 'listo' ? 'listo' : order.status === 'reparacion' ? 'reparacion' : 'reparacion'
    await db.orders.put({
      ...order,
      status: nextStatus,
      statusSince: now,
      waitReason: undefined,
      diagnosis: { ...order.diagnosis, decision: 'accepted', decidedAt: now },
      quote: { ...order.quote, agreedTotal: agreed, approvedAt: order.quote.approvedAt ?? now },
      diagnosedAt: order.diagnosedAt ?? now,
      statusHistory: touchHistory(
        order,
        nextStatus,
        note || 'Reparación aprobada por el cliente. Diagnóstico aplicado al total.',
      ),
      updatedAt: now,
    })
    notifyDataChange()
    return
  }

  await db.orders.put({
    ...order,
    status: 'no_reparado',
    statusSince: now,
    waitReason: undefined,
    closedAt: order.closedAt ?? now,
    diagnosis: { ...order.diagnosis, decision, decidedAt: now },
    diagnosedAt: order.diagnosedAt ?? now,
    statusHistory: touchHistory(
      order,
      'no_reparado',
      note ||
        (decision === 'irreparable'
          ? 'Equipo declarado irreparable. Diagnóstico no reembolsable.'
          : 'Reparación rechazada por el cliente. Diagnóstico no reembolsable.'),
    ),
    updatedAt: now,
  })
  notifyDataChange()
}

export async function addOrderPayment(
  orderId: string,
  input: { amount: number; method: PaymentMethod; kind: OrderPayment['kind']; note?: string },
): Promise<void> {
  const amount = round2(Number(input.amount) || 0)
  if (amount <= 0) throw new Error('El monto debe ser mayor a cero.')
  await db.transaction('rw', [db.orders, db.transactions], async () => {
    const order = await db.orders.get(orderId)
    if (!order) throw new Error('Orden no encontrada')
    if (order.type === 'EG') throw new Error('Las órdenes en garantía no registran cobros al cliente.')
    const tx = paymentTransaction(order, amount, input.method, input.kind)
    tx.description = `${tx.description}${input.note ? ` · ${input.note}` : ''}`
    const payment: OrderPayment = {
      id: uuid(),
      amount,
      method: input.method,
      at: tx.date,
      kind: input.kind,
      note: input.note || '',
      transactionId: tx.id,
    }
    await db.transactions.add(tx)
    await db.orders.put({
      ...order,
      payments: [...order.payments, payment],
      updatedAt: nowIso(),
    })
  })
}

export async function removeOrderPayment(orderId: string, paymentId: string): Promise<void> {
  await db.transaction('rw', [db.orders, db.transactions], async () => {
    const order = await db.orders.get(orderId)
    if (!order) throw new Error('Orden no encontrada')
    const payment = order.payments.find((p) => p.id === paymentId)
    if (!payment) return
    if (payment.transactionId) {
      const tx = await db.transactions.get(payment.transactionId)
      if (tx) await db.transactions.put({ ...tx, deleted: true, updatedAt: nowIso() })
    }
    await db.orders.put({
      ...order,
      payments: order.payments.filter((p) => p.id !== paymentId),
      updatedAt: nowIso(),
    })
  })
}

export async function unlockExceptionDelivery(orderId: string, reason: string, unlockedBy?: string): Promise<void> {
  const order = await db.orders.get(orderId)
  if (!order) throw new Error('Orden no encontrada')
  if (order.deliveredAt || order.status === 'entregado' || order.status === 'cancelado') {
    throw new Error('La orden ya está cerrada o entregada.')
  }
  const cleanReason = reason.trim()
  if (!cleanReason) throw new Error('Indica el motivo de la entrega excepcional.')
  const settings = (await db.settings.get(SETTINGS_ID)) ?? createDefaultSettings()
  if (!isAbandonedOrder(order, settings)) {
    throw new Error('La orden todavía no está en abandono.')
  }
  const now = nowIso()
  await db.orders.put({
    ...order,
    deliveryUnlockedAt: now,
    deliveryUnlockedBy: unlockedBy?.trim() || undefined,
    deliveryUnlockReason: cleanReason,
    statusHistory: touchHistory(order, order.status, `Entrega excepcional habilitada: ${cleanReason}`),
    updatedAt: now,
  })
  notifyDataChange()
}

export async function deliverOrder(
  orderId: string,
  input: {
    deliveredTo: string
    signatureUrl: string | null
    observations: string
    workPerformed?: string
    technician?: string
    warrantyDays?: number
    liquidation?: { amount: number; provider: string; reference: string; method: PaymentMethod } | null
  },
): Promise<void> {
  await db.transaction('rw', [db.orders, db.transactions, db.settings], async () => {
    const order = await db.orders.get(orderId)
    if (!order) throw new Error('Orden no encontrada')
    const settings = (await db.settings.get(SETTINGS_ID)) ?? createDefaultSettings()
    if (isDeliveryBlocked(order, settings)) {
      throw new Error('El equipo está declarado en abandono. Habilita una entrega excepcional para continuar.')
    }
    const now = nowIso()
    const isCancelled = order.status === 'cancelado'
    const isRepair = !isCancelled && order.type === 'FG' && order.diagnosis.decision === 'accepted'
    const days = isRepair ? (input.warrantyDays ?? warrantyDaysFor(order, settings)) : 0
    const warrantyUntil = days > 0 ? new Date(Date.now() + days * 86_400_000).toISOString() : undefined

    let liquidation = order.liquidation
    if (!isCancelled && order.type === 'EG' && input.liquidation && input.liquidation.amount > 0) {
      const existing = await db.transactions
        .where('orderId')
        .equals(order.id)
        .filter((t) => !t.deleted && t.category === 'liquidacion')
        .toArray()
      const description = `Liquidación ${order.folio} · ${input.liquidation.provider || 'Proveedor'}${input.liquidation.reference ? ` · ${input.liquidation.reference}` : ''}`
      if (existing.length) {
        const tx = existing[0]
        await db.transactions.put({
          ...tx,
          amount: round2(input.liquidation.amount),
          method: input.liquidation.method || 'transferencia',
          description,
          updatedAt: now,
        })
      } else {
        const tx = paymentTransaction(order, input.liquidation.amount, input.liquidation.method || 'transferencia', 'otro')
        tx.category = 'liquidacion'
        tx.description = description
        await db.transactions.add(tx)
      }
      liquidation = {
        amount: round2(input.liquidation.amount),
        provider: input.liquidation.provider,
        reference: input.liquidation.reference,
        receivedAt: order.liquidation?.receivedAt ?? now,
      }
    }

    const next: Order = {
      ...order,
      status: order.status === 'cancelado' ? 'cancelado' : 'entregado',
      deliveredAt: now,
      statusSince: order.status === 'cancelado' ? order.statusSince : now,
      waitReason: undefined,
      closedAt: order.closedAt ?? now,
      deliveredTo: input.deliveredTo,
      deliverySignatureUrl: input.signatureUrl,
      deliveryObservations: input.observations,
      workPerformed: input.workPerformed?.trim() || order.workPerformed || '',
      repairTechnician: input.technician?.trim() || order.repairTechnician || '',
      warrantyUntil,
      liquidation,
      statusHistory: touchHistory(order, 'entregado', 'Equipo entregado y orden cerrada'),
      updatedAt: now,
    }
    await db.orders.put(next)
    notifyDataChange()
  })
}

export async function registerLiquidation(
  orderId: string,
  input: { amount: number; provider: string; reference: string; method: PaymentMethod },
): Promise<void> {
  const amount = round2(Number(input.amount) || 0)
  if (amount <= 0) throw new Error('El monto debe ser mayor a cero.')
  await db.transaction('rw', [db.orders, db.transactions], async () => {
    const order = await db.orders.get(orderId)
    if (!order) throw new Error('Orden no encontrada')
    const now = nowIso()
    const description = `Liquidación ${order.folio} · ${input.provider || 'Proveedor'}${input.reference ? ` · ${input.reference}` : ''}`
    const existing = await db.transactions
      .where('orderId')
      .equals(order.id)
      .filter((t) => !t.deleted && t.category === 'liquidacion')
      .toArray()
    if (existing.length) {
      const tx = existing[0]
      await db.transactions.put({
        ...tx,
        amount,
        method: input.method,
        description,
        updatedAt: now,
      })
    } else {
      const tx = paymentTransaction(order, amount, input.method, 'otro')
      tx.category = 'liquidacion'
      tx.description = description
      await db.transactions.add(tx)
    }
    await db.orders.put({
      ...order,
      liquidation: {
        amount,
        provider: input.provider,
        reference: input.reference,
        receivedAt: order.liquidation?.receivedAt ?? now,
      },
      updatedAt: now,
    })
  })
}

export async function deleteOrder(orderId: string): Promise<void> {
  const order = await db.orders.get(orderId)
  if (!order) return
  await db.orders.put({ ...order, deleted: true, updatedAt: nowIso() })
}

export async function findEquipmentByCode(code: string): Promise<Equipment | undefined> {
  const normalized = code.trim().toUpperCase()
  const matches = await db.equipment.where('code').equals(normalized).toArray()
  return matches.find((e) => !e.deleted)
}

export async function getClientOrders(clientId: string): Promise<Order[]> {
  const rows = await db.orders.where('clientId').equals(clientId).toArray()
  return rows.filter((o) => !o.deleted).sort((a, b) => b.createdAt.localeCompare(a.createdAt))
}

export async function getEquipmentOrders(equipmentId: string): Promise<Order[]> {
  const rows = await db.orders.where('equipmentId').equals(equipmentId).toArray()
  return rows.filter((o) => !o.deleted).sort((a, b) => b.createdAt.localeCompare(a.createdAt))
}
