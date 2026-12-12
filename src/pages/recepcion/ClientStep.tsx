import { useEffect, useMemo, useRef, useState } from 'react'
import { useLiveQuery } from 'dexie-react-hooks'
import {
  BadgeCheck,
  CircleCheck,
  CircleX,
  Loader2,
  MapPin,
  Phone,
  Search,
  Sparkles,
  UserPlus,
  Users,
} from 'lucide-react'
import { db } from '../../lib/db'
import type { Client, DocType, Settings } from '../../lib/types'
import { DOC_TYPE_LABELS } from '../../lib/constants'
import { lookupDni, lookupRuc } from '../../lib/dni'
import { formatDate, normalizeSearch, onlyDigits, smartTitle } from '../../lib/utils'
import { Field, Input, Select } from '../../components/ui/Field'
import { Avatar, Badge } from '../../components/ui/Misc'
import { Button } from '../../components/ui/Button'
import type { IntakeFormState, StepErrors } from './types'

const DOC_OPTIONS = (['DNI', 'RUC', 'CE', 'PASAPORTE', 'SIN_DOC'] as DocType[]).map((value) => ({
  value,
  label: DOC_TYPE_LABELS[value],
}))

export function ClientStep({
  form,
  update,
  settings,
  errors,
}: {
  form: IntakeFormState
  update: (patch: Partial<IntakeFormState>) => void
  settings: Settings
  errors: StepErrors
}) {
  const [query, setQuery] = useState('')
  const [lookupState, setLookupState] = useState<'idle' | 'loading' | 'success' | 'error'>('idle')
  const [lookupError, setLookupError] = useState<string | null>(null)
  const lastLookup = useRef('')

  const clients = useLiveQuery(async () => (await db.clients.toArray()).filter((c) => !c.deleted), []) ?? []
  const equipment = useLiveQuery(async () => (await db.equipment.toArray()).filter((e) => !e.deleted), []) ?? []
  const orders = useLiveQuery(async () => (await db.orders.toArray()).filter((o) => !o.deleted), []) ?? []

  const byClient = useMemo(() => {
    const counts = new Map<string, { equipment: number; orders: number; last?: string; equipmentNames: string[] }>()
    for (const eq of equipment) {
      const current = counts.get(eq.clientId) || { equipment: 0, orders: 0, equipmentNames: [] }
      current.equipment += 1
      if (current.equipmentNames.length < 2) {
        current.equipmentNames.push(`${eq.brand} ${eq.model}`.trim() || eq.type)
      }
      counts.set(eq.clientId, current)
    }
    for (const order of orders) {
      const current = counts.get(order.clientId) || { equipment: 0, orders: 0, equipmentNames: [] }
      current.orders += 1
      if (!current.last || order.createdAt > current.last) current.last = order.createdAt
      counts.set(order.clientId, current)
    }
    return counts
  }, [equipment, orders])

  const selected = form.clientId ? clients.find((c) => c.id === form.clientId) : undefined

  const results = useMemo(() => {
    const q = normalizeSearch(query)
    if (!q) return []
    const digits = onlyDigits(query)
    return clients
      .filter((client) => {
        if (digits.length >= 3 && client.docNumber.includes(digits)) return true
        if (client.phone.includes(digits) && digits.length >= 3) return true
        return normalizeSearch(client.name).includes(q)
      })
      .slice(0, 6)
  }, [clients, query])

  const expectedLength = form.docType === 'DNI' ? 8 : form.docType === 'RUC' ? 11 : 0
  const digits = onlyDigits(form.docNumber)
  const localMatch = expectedLength ? clients.find((c) => c.docNumber === digits) : undefined

  useEffect(() => {
    if (!expectedLength || digits.length !== expectedLength) {
      setLookupState('idle')
      setLookupError(null)
      return
    }
    if (localMatch) {
      setLookupState('idle')
      return
    }
    const config = form.docType === 'DNI' ? settings.integrations.dni : settings.integrations.ruc
    if (!config.enabled || !navigator.onLine) {
      setLookupState('idle')
      return
    }
    const key = `${form.docType}:${digits}`
    if (lastLookup.current === key) return
    const timer = setTimeout(async () => {
      lastLookup.current = key
      setLookupState('loading')
      setLookupError(null)
      try {
        const result =
          form.docType === 'DNI' ? await lookupDni(digits, config) : await lookupRuc(digits, config)
        update({
          name: smartTitle(result.name),
          address: result.address || form.address,
          city: form.city || settings.business.city,
        })
        setLookupState('success')
      } catch (error) {
        setLookupState('error')
        setLookupError(error instanceof Error ? error.message : 'No se pudo consultar el documento.')
      }
    }, 650)
    return () => clearTimeout(timer)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [digits, expectedLength, form.docType, localMatch, settings.integrations.dni, settings.integrations.ruc])

  const retryLookup = async () => {
    const config = form.docType === 'DNI' ? settings.integrations.dni : settings.integrations.ruc
    if (!config.enabled) {
      setLookupState('error')
      setLookupError('La consulta no está activada. Puedes ingresar los datos manualmente.')
      return
    }
    lastLookup.current = ''
    setLookupState('loading')
    setLookupError(null)
    try {
      const result = form.docType === 'DNI' ? await lookupDni(digits, config) : await lookupRuc(digits, config)
      update({ name: smartTitle(result.name), address: result.address || form.address })
      setLookupState('success')
    } catch (error) {
      setLookupState('error')
      setLookupError(error instanceof Error ? error.message : 'No se pudo consultar el documento.')
    }
  }

  const selectClient = (client: Client) => {
    update({
      clientId: client.id,
      docType: client.docType,
      docNumber: client.docNumber,
      name: client.name,
      phone: client.phone,
      city: client.city || settings.business.city,
      address: client.address,
      email: client.email,
    })
    lastLookup.current = `${client.docType}:${client.docNumber}`
    setLookupState('idle')
    setLookupError(null)
    setQuery('')
  }

  const resetClient = () => {
    update({
      clientId: undefined,
      docNumber: '',
      name: '',
      phone: '',
      address: '',
      email: '',
      city: settings.operation.defaultCity || settings.business.city,
    })
    lastLookup.current = ''
    setLookupState('idle')
    setLookupError(null)
  }

  const changeDocType = (value: string) => {
    const docType = value as DocType
    update({ docType, docNumber: '' })
    setLookupState('idle')
    lastLookup.current = ''
  }

  return (
    <div className="space-y-4">
      <div className="card p-4 sm:p-5">
        <div className="flex items-start gap-3">
          <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-brand-soft text-brand">
            <Search className="h-5 w-5" />
          </div>
          <div className="min-w-0 flex-1">
            <h2 className="text-[15px] font-bold text-ink">Busca al cliente antes de registrarlo</h2>
            <p className="mt-0.5 text-[12.5px] leading-relaxed text-muted">
              Base local por DNI, RUC, nombre o teléfono. Si no existe, validamos el documento con la API configurada.
            </p>
            <div className="relative mt-3">
              <Search className="pointer-events-none absolute left-3.5 top-1/2 h-[18px] w-[18px] -translate-y-1/2 text-faint" />
              <input
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Ej. 73819204, 20610365885, María o 923…"
                className="input pl-10 pr-4"
                autoComplete="off"
              />
              {query && (
                <button
                  type="button"
                  onClick={() => setQuery('')}
                  className="absolute right-3 top-1/2 -translate-y-1/2 text-xs font-semibold text-faint hover:text-ink"
                >
                  Limpiar
                </button>
              )}
            </div>
            {query && (
              <div className="mt-2 overflow-hidden rounded-xl border border-line">
                {results.length === 0 ? (
                  <div className="flex items-center gap-2 px-3 py-3 text-[12.5px] text-muted">
                    <Sparkles className="h-4 w-4 text-faint" />
                    Sin coincidencias locales. Completa los datos para crear un cliente nuevo.
                  </div>
                ) : (
                  results.map((client) => {
                    const stats = byClient.get(client.id)
                    return (
                      <button
                        key={client.id}
                        type="button"
                        onClick={() => selectClient(client)}
                        className="flex w-full items-center gap-3 border-b border-line px-3 py-2.5 text-left transition-colors last:border-0 hover:bg-canvas"
                      >
                        <Avatar name={client.name} size="sm" />
                        <div className="min-w-0 flex-1">
                          <p className="truncate text-[13px] font-semibold text-ink">{client.name}</p>
                          <p className="truncate text-[11.5px] text-muted">
                            {client.docType} {client.docNumber || '—'} · {client.phone || 'sin teléfono'}
                            {stats?.last ? ` · última visita ${formatDate(stats.last)}` : ''}
                          </p>
                          {stats?.equipmentNames?.length ? (
                            <p className="truncate text-[10.5px] text-faint">Equipos: {stats.equipmentNames.join(' · ')}</p>
                          ) : null}
                        </div>
                        <div className="flex shrink-0 items-center gap-1.5">
                          <Badge tone="neutral">{stats?.orders || 0} órdenes</Badge>
                          <Badge tone={stats?.equipment ? 'brand' : 'neutral'}>{stats?.equipment || 0} equipos</Badge>
                        </div>
                      </button>
                    )
                  })
                )}
              </div>
            )}
          </div>
        </div>
      </div>

      {selected && (
        <div className="flex flex-wrap items-center gap-3 rounded-2xl border border-eg/25 bg-eg-soft px-4 py-3">
          <Avatar name={selected.name} size="sm" />
          <div className="min-w-0 flex-1">
            <p className="flex items-center gap-1.5 text-[13px] font-bold text-ink">
              Cliente recurrente <BadgeCheck className="h-4 w-4 text-eg" />
            </p>
            <p className="truncate text-[11.5px] text-muted">
              {selected.name} · {selected.docType} {selected.docNumber} · {selected.phone}
            </p>
          </div>
          <Button variant="secondary" size="sm" leftIcon={UserPlus} onClick={resetClient}>
            Cliente nuevo
          </Button>
        </div>
      )}

      <div className="card p-4 sm:p-5">
        <h3 className="mb-3 flex items-center gap-2 text-[13px] font-bold text-ink">
          <Users className="h-4 w-4 text-brand" /> Datos del cliente
        </h3>
        <div className="grid gap-3 sm:grid-cols-2">
          <Field label="Tipo de documento">
            <Select value={form.docType} onValueChange={changeDocType} options={DOC_OPTIONS} />
          </Field>
          <Field
            label={DOC_TYPE_LABELS[form.docType]}
            error={errors.docNumber}
            hint={
              form.docType === 'DNI'
                ? '8 dígitos · validación automática si la API está activa'
                : form.docType === 'RUC'
                  ? '11 dígitos · debe iniciar con 10 o 20'
                  : undefined
            }
          >
            <Input
              value={form.docNumber}
              inputMode={form.docType === 'DNI' || form.docType === 'RUC' ? 'numeric' : 'text'}
              maxLength={form.docType === 'DNI' ? 8 : form.docType === 'RUC' ? 11 : 20}
              placeholder={form.docType === 'DNI' ? '73819204' : form.docType === 'RUC' ? '20610365885' : 'Número'}
              onChange={(e) =>
                update({
                  docNumber:
                    form.docType === 'DNI' || form.docType === 'RUC'
                      ? onlyDigits(e.target.value).slice(0, form.docType === 'DNI' ? 8 : 11)
                      : e.target.value.toUpperCase(),
                })
              }
              suffix={
                lookupState === 'loading' ? (
                  <span className="flex items-center gap-1 pr-2 text-[11px] font-medium text-info">
                    <Loader2 className="h-3.5 w-3.5 animate-spin" /> Consultando
                  </span>
                ) : lookupState === 'success' ? (
                  <span className="flex items-center gap-1 pr-2 text-[11px] font-semibold text-eg">
                    <CircleCheck className="h-3.5 w-3.5" /> Validado
                  </span>
                ) : lookupState === 'error' ? (
                  <span className="flex items-center gap-1 pr-2 text-[11px] font-semibold text-danger">
                    <CircleX className="h-3.5 w-3.5" /> Sin API
                  </span>
                ) : undefined
              }
              invalid={Boolean(errors.docNumber)}
            />
          </Field>
          <Field label="Nombre o razón social" required error={errors.name} className="sm:col-span-2">
            <Input
              value={form.name}
              onChange={(e) => update({ name: e.target.value })}
              placeholder="Ej. María Fernanda Ríos"
              invalid={Boolean(errors.name)}
              autoComplete="off"
            />
          </Field>
          <Field label="Celular" required error={errors.phone} hint="9 dígitos, empieza con 9">
            <Input
              value={form.phone}
              inputMode="tel"
              maxLength={9}
              onChange={(e) => update({ phone: onlyDigits(e.target.value).slice(0, 9) })}
              placeholder="923835011"
              icon={Phone}
              invalid={Boolean(errors.phone)}
            />
          </Field>
          <Field label="Ciudad" required error={errors.city}>
            <Input
              value={form.city}
              onChange={(e) => update({ city: e.target.value })}
              placeholder={settings.business.city}
              icon={MapPin}
              invalid={Boolean(errors.city)}
            />
          </Field>
          <Field label="Dirección" className="sm:col-span-2" hint="Opcional, útil para constancias formales.">
            <Input
              value={form.address}
              onChange={(e) => update({ address: e.target.value })}
              placeholder="Calle / referencia"
            />
          </Field>
          <Field label="Correo electrónico" hint="Opcional">
            <Input
              value={form.email}
              type="email"
              onChange={(e) => update({ email: e.target.value })}
              placeholder="cliente@correo.com"
            />
          </Field>
        </div>

        {lookupState === 'error' && lookupError && (
          <div className="mt-3 flex items-start gap-2 rounded-xl border border-warn/30 bg-warn-soft px-3 py-2.5">
            <CircleX className="mt-0.5 h-4 w-4 shrink-0 text-warn" />
            <div className="min-w-0 flex-1">
              <p className="text-[12px] font-semibold text-warn">{lookupError}</p>
              <p className="mt-0.5 text-[11px] text-muted">Puedes continuar ingresando los datos manualmente.</p>
            </div>
            {form.docType !== 'SIN_DOC' && (
              <Button size="xs" variant="secondary" onClick={retryLookup}>
                Reintentar
              </Button>
            )}
          </div>
        )}
        {lookupState === 'success' && (
          <div className="mt-3 flex items-center gap-2 rounded-xl border border-eg/25 bg-eg-soft px-3 py-2 text-[12px] font-semibold text-eg">
            <CircleCheck className="h-4 w-4" /> Datos obtenidos automáticamente. Revísalos antes de continuar.
          </div>
        )}
      </div>
    </div>
  )
}
