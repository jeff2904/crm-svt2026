import { db } from './db'
import type { Client, DocType } from './types'
import { normalizeDoc, nowIso, notifyDataChange, onlyDigits, uuid, isValidRuc } from './utils'

export interface ClientInput {
  id?: string
  docType: DocType
  docNumber: string
  name: string
  phone: string
  city: string
  address: string
  email: string
  notes?: string
}

export function validateClientInput(input: ClientInput): Record<string, string> {
  const errors: Record<string, string> = {}
  if (!input.name.trim() || input.name.trim().length < 2) errors.name = 'Ingresa el nombre o razón social.'
  if (input.docType === 'DNI' && !/^\d{8}$/.test(input.docNumber)) errors.docNumber = 'El DNI debe tener 8 dígitos.'
  if (input.docType === 'RUC' && !/^\d{11}$/.test(input.docNumber)) errors.docNumber = 'El RUC debe tener 11 dígitos.'
  if (input.docType === 'RUC' && /^\d{11}$/.test(input.docNumber) && !isValidRuc(input.docNumber))
    errors.docNumber = 'RUC inválido: debe iniciar con 10 o 20 y tener dígito verificador correcto.'
  if (!/^9\d{8}$/.test(input.phone)) errors.phone = 'Celular de 9 dígitos que empiece con 9.'
  return errors
}

export async function saveClient(input: ClientInput): Promise<Client> {
  const errors = validateClientInput(input)
  if (Object.keys(errors).length) throw new Error(Object.values(errors)[0])
  const now = nowIso()
  const docNumber = normalizeDoc(input.docNumber)
  if (docNumber) {
    const matches = await db.clients.where('docNumber').equals(docNumber).toArray()
    const duplicate = matches.find((c) => !c.deleted && c.id !== input.id)
    if (duplicate) throw new Error(`Ya existe un cliente con ese documento: ${duplicate.name}`)
  }
  const existing = input.id ? await db.clients.get(input.id) : undefined
  const client: Client = {
    id: existing?.id ?? uuid(),
    docType: input.docType,
    docNumber,
    name: input.name.trim(),
    phone: onlyDigits(input.phone),
    city: input.city.trim(),
    address: input.address.trim(),
    email: input.email.trim(),
    notes: input.notes ?? existing?.notes ?? '',
    createdAt: existing?.createdAt ?? now,
    updatedAt: now,
  }
  await db.clients.put(client)
  notifyDataChange()
  return client
}

export async function deleteClient(id: string): Promise<void> {
  const client = await db.clients.get(id)
  if (!client) return
  await db.clients.put({ ...client, deleted: true, updatedAt: nowIso() })
  notifyDataChange()
}

export async function clientAggregates(clients: Client[]) {
  const [orders, equipment] = await Promise.all([
    db.orders.toArray(),
    db.equipment.toArray(),
  ])
  const map = new Map<string, { orders: number; equipment: number; spent: number; last?: string }>()
  for (const client of clients) map.set(client.id, { orders: 0, equipment: 0, spent: 0 })
  for (const eq of equipment) {
    if (eq.deleted) continue
    const row = map.get(eq.clientId)
    if (row) row.equipment += 1
  }
  for (const order of orders) {
    if (order.deleted) continue
    const row = map.get(order.clientId)
    if (!row) continue
    row.orders += 1
    if (!row.last || order.createdAt > row.last) row.last = order.createdAt
    if (order.status === 'entregado' && order.type === 'FG') row.spent += order.quote.agreedTotal
  }
  return map
}
