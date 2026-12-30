import { useCallback, useEffect, useMemo, useState } from 'react'
import { useNavigate, useSearchParams } from 'react-router-dom'
import {
  ArrowLeft,
  ArrowRight,
  Check,
  CircleCheck,
  ClipboardCheck,
  Copy,
  FileText,
  MessageCircle,
  PackagePlus,
  Printer,
  QrCode,
  RotateCcw,
  ShieldCheck,
  Sparkles,
  Tag,
  User,
  Wrench,
} from 'lucide-react'
import type { Client, Order, Settings } from '../../lib/types'
import { createIntake, createIntakeBatch, findEquipmentByCode, type BatchIntakeResult, type IntakeFolioOptions, type IntakeInput } from '../../lib/orders'
import { claimCloudFolio } from '../../lib/folio'
import { db } from '../../lib/db'
import { cn, copyText, formatDate, hasDesktopPointer, money } from '../../lib/utils'
import { receptionMessage, equipmentUrl, trackingUrlForOrder } from '../../lib/links'
import { SERVICE_META } from '../../lib/constants'
import { useSettings } from '../../providers/SettingsProvider'
import { usePrint } from '../../providers/PrintProvider'
import { useToast } from '../../components/ui/Toast'
import { PageHeader, ServiceChip } from '../../components/ui/Misc'
import { Button } from '../../components/ui/Button'
import { QrCode as QrCodeView } from '../../components/ui/QrCode'
import { TicketIngreso, EtiquetaEquipo } from '../../components/print/documents'
import { ClientStep } from './ClientStep'
import { EquipmentStep } from './EquipmentStep'
import { ConditionStep } from './ConditionStep'
import { ReviewStep } from './ReviewStep'
import { BatchBar } from './BatchBar'
import {
  initialForm,
  validateClientStep,
  validateConditionStep,
  validateEquipmentStep,
  validateReviewStep,
  type IntakeFormState,
  type StepErrors,
} from './types'

const STEPS = [
  { id: 0, label: 'Cliente', short: 'Cliente', icon: User },
  { id: 1, label: 'Servicios y equipos', short: 'Equipos', icon: Wrench },
  { id: 2, label: 'Fallas y estado', short: 'Estado', icon: ClipboardCheck },
  { id: 3, label: 'Revisión y firma', short: 'Firma', icon: FileText },
]

function clientFields(form: IntakeFormState): Partial<IntakeFormState> {
  return {
    clientId: form.clientId,
    docType: form.docType,
    docNumber: form.docNumber,
    name: form.name,
    phone: form.phone,
    city: form.city,
    address: form.address,
    email: form.email,
  }
}

function toIntakeInput(form: IntakeFormState): IntakeInput {
  return {
    client: {
      id: form.clientId,
      docType: form.docType,
      docNumber: form.docNumber,
      name: form.name,
      phone: form.phone,
      email: form.email,
      address: form.address,
      city: form.city,
    },
    equipment: {
      id: form.equipmentId,
      type: form.equipmentType,
      brand: form.brand,
      model: form.model,
      serial: form.serial,
      notes: '',
    },
    serviceType: form.serviceType,
    issue: form.issue,
    accessories: form.accessories,
    observations: form.observations,
    checklist: form.checklist,
    photos: form.photos,
    warrantyInfo:
      form.serviceType === 'EG'
        ? { store: form.warrantyStore, invoiceNumber: form.warrantyInvoice, purchaseDate: form.warrantyDate }
        : null,
    diagnosis: {
      fee: form.diagnosticFee,
      chargedAtIntake: form.chargedAtIntake,
      paidAtIntake: form.paidAtIntake,
      paymentMethod: form.paymentMethod,
      notes: form.diagnosisNotes,
    },
    reentry: form.reentry,
    clientSignatureUrl: form.signature,
    acceptedTerms: form.termsAccepted,
    notes: form.notes,
  }
}

export default function RecepcionPage() {
  const { settings } = useSettings()
  const toast = useToast()
  const navigate = useNavigate()
  const [searchParams, setSearchParams] = useSearchParams()
  const [items, setItems] = useState<IntakeFormState[]>(() => [initialForm(settings)])
  const [active, setActive] = useState(0)
  const form = items[active] ?? items[0]
  const [step, setStep] = useState(0)
  const [maxStep, setMaxStep] = useState(0)
  const [errors, setErrors] = useState<StepErrors>({})
  const [submitting, setSubmitting] = useState(false)
  // En escritorio la firma es opcional: se puede firmar el documento impreso.
  const [signatureRequired] = useState(() => !hasDesktopPointer())
  const [created, setCreated] = useState<BatchIntakeResult | null>(null)
  const [prefilled, setPrefilled] = useState<string | null>(null)

  const update = useCallback(
    (patch: Partial<IntakeFormState>) => {
      const clientPatch = clientFields({ ...form, ...patch })
      const hasClientChange = ['clientId', 'docType', 'docNumber', 'name', 'phone', 'city', 'address', 'email'].some(
        (key) => key in patch,
      )
      setItems((prev) =>
        prev.map((item, index) => {
          let next = item
          if (hasClientChange) next = { ...next, ...clientPatch }
          if (index === active) next = { ...next, ...patch }
          return next
        }),
      )
    },
    [active, form],
  )

  const updateBatch = useCallback((patch: Partial<IntakeFormState>) => {
    setItems((prev) => prev.map((item) => ({ ...item, ...patch })))
  }, [])

  const selectItem = (index: number) => {
    setActive(Math.max(0, Math.min(index, items.length - 1)))
    setErrors({})
  }

  const addItem = () => {
    if (items.length >= 10) return
    const base = initialForm(settings)
    const next: IntakeFormState = {
      ...base,
      ...clientFields(items[0]),
      termsAccepted: items[0].termsAccepted,
      signature: items[0].signature,
    }
    setItems((prev) => [...prev, next])
    setActive(items.length)
    setErrors({})
    setStep(1)
    setMaxStep((m) => Math.max(m, 1))
    window.scrollTo({ top: 0, behavior: 'smooth' })
  }

  const removeItem = (index: number) => {
    if (items.length <= 1) return
    const next = items.filter((_, i) => i !== index)
    setItems(next)
    setActive((current) => Math.min(current > index ? current - 1 : current, next.length - 1))
    setErrors({})
  }

  useEffect(() => {
    const code = searchParams.get('equipo')
    if (!code) return
    let cancelled = false
    ;(async () => {
      const equipment = await findEquipmentByCode(code)
      if (cancelled) return
      if (!equipment) {
        update({ equipmentCode: code.toUpperCase() })
        setPrefilled(`No encontramos el equipo ${code}. Puedes registrarlo como nuevo.`)
        return
      }
      const client = await db.clients.get(equipment.clientId)
      if (cancelled) return
      update({
        clientId: equipment.clientId,
        docType: client?.docType || 'DNI',
        docNumber: client?.docNumber || '',
        name: client?.name || '',
        phone: client?.phone || '',
        city: client?.city || settings.operation.defaultCity,
        address: client?.address || '',
        email: client?.email || '',
        equipmentId: equipment.id,
        equipmentCode: equipment.code,
        equipmentType: equipment.type,
        brand: equipment.brand,
        model: equipment.model,
        serial: equipment.serial,
        reentry: true,
      })
      setPrefilled(equipment.code)
      setStep(1)
      setMaxStep(Math.max(1, maxStep))
      setSearchParams({}, { replace: true })
    })()
    return () => {
      cancelled = true
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  useEffect(() => {
    const clientId = searchParams.get('cliente')
    if (!clientId || searchParams.get('equipo')) return
    let cancelled = false
    ;(async () => {
      const client = await db.clients.get(clientId)
      if (cancelled || !client || client.deleted) return
      update({
        clientId: client.id,
        docType: client.docType,
        docNumber: client.docNumber,
        name: client.name,
        phone: client.phone,
        city: client.city || settings.operation.defaultCity,
        address: client.address,
        email: client.email,
      })
      setSearchParams({}, { replace: true })
    })()
    return () => {
      cancelled = true
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  const next = () => {
    let found: StepErrors = {}
    let badIndex = -1
    if (step === 0) {
      found = validateClientStep(items[0])
    } else if (step === 1) {
      for (let index = 0; index < items.length; index += 1) {
        const itemErrors = validateEquipmentStep(items[index])
        if (Object.keys(itemErrors).length) {
          found = itemErrors
          badIndex = index
          break
        }
      }
    } else if (step === 2) {
      for (let index = 0; index < items.length; index += 1) {
        const itemErrors = validateConditionStep(items[index])
        if (Object.keys(itemErrors).length) {
          found = itemErrors
          badIndex = index
          break
        }
      }
    } else {
      found = validateReviewStep(items[active] ?? items[0], signatureRequired)
    }

    setErrors(found)
    if (Object.keys(found).length) {
      if (badIndex >= 0) setActive(badIndex)
      toast.warning(
        badIndex >= 0 ? `Revisa el equipo ${badIndex + 1}` : 'Revisa los datos',
        'Hay campos obligatorios o inválidos en este paso.',
      )
      window.scrollTo({ top: 0, behavior: 'smooth' })
      return
    }
    if (step < 3) {
      const target = step + 1
      setStep(target)
      setMaxStep((m) => Math.max(m, target))
      window.scrollTo({ top: 0, behavior: 'smooth' })
    }
  }

  const back = () => {
    setErrors({})
    setStep((s) => Math.max(0, s - 1))
    window.scrollTo({ top: 0, behavior: 'smooth' })
  }

  const submit = async () => {
    const clientErrors = validateClientStep(items[0])
    if (Object.keys(clientErrors).length) {
      setErrors(clientErrors)
      setStep(0)
      toast.warning('Revisa el cliente', 'Hay datos obligatorios o inválidos.')
      return
    }
    for (let index = 0; index < items.length; index += 1) {
      const equipmentErrors = validateEquipmentStep(items[index])
      if (Object.keys(equipmentErrors).length) {
        setActive(index)
        setErrors(equipmentErrors)
        setStep(1)
        toast.warning(`Completa el equipo ${index + 1}`, 'Faltan datos del equipo antes de confirmar.')
        return
      }
      const conditionErrors = validateConditionStep(items[index])
      if (Object.keys(conditionErrors).length) {
        setActive(index)
        setErrors(conditionErrors)
        setStep(2)
        toast.warning(`Completa la falla del equipo ${index + 1}`, 'Faltan datos del estado o la garantía.')
        return
      }
    }
    const found = validateReviewStep(items[active] ?? items[0], signatureRequired)
    setErrors(found)
    if (Object.keys(found).length) {
      toast.warning('Falta confirmar', 'El cliente debe aceptar las condiciones y firmar.')
      return
    }
    setSubmitting(true)
    try {
      if (settings.integrations.supabase.enabled && !navigator.onLine) {
        toast.warning(
          'Sin conexión',
          'El correlativo se asigna localmente. No registres otra orden en otro equipo hasta sincronizar.',
        )
      }
      const inputs = items.map(toIntakeInput)
      const folios: IntakeFolioOptions[] = []
      for (const item of items) {
        const orderFolio = await claimCloudFolio(settings, item.serviceType)
        const equipmentFolio = item.equipmentId ? null : await claimCloudFolio(settings, 'EQ')
        folios.push({ order: orderFolio, equipment: equipmentFolio })
      }
      const cloudExpected = settings.integrations.supabase.enabled && Boolean(settings.integrations.supabase.shopId) && navigator.onLine
      if (cloudExpected && folios.some((folio) => !folio.order)) {
        toast.warning(
          'Correlativo local',
          'No se pudo reservar en Supabase; se usó el contador local. Ejecuta schema.sql o revisa la conexión para evitar duplicados.',
        )
      }
      if (inputs.length === 1) {
        const result = await createIntake(inputs[0], folios[0])
        setCreated({
          orders: [result.order],
          client: result.client,
          equipment: [result.equipment],
          batchId: '',
          batchCode: '',
        })
        toast.success('Recepción registrada', `${result.order.folio} · ${result.order.equipmentCode}`)
      } else {
        const result = await createIntakeBatch({ items: inputs }, folios)
        setCreated(result)
        toast.success(
          `${result.orders.length} recepciones registradas`,
          `${result.batchCode} · ${result.orders.map((order) => order.folio).join(', ')}`,
        )
      }
      window.scrollTo({ top: 0, behavior: 'smooth' })
    } catch (error) {
      toast.error('No se pudo registrar', error instanceof Error ? error.message : 'Intenta nuevamente.')
    } finally {
      setSubmitting(false)
    }
  }

  const reset = () => {
    setCreated(null)
    setItems([initialForm(settings)])
    setActive(0)
    setStep(0)
    setMaxStep(0)
    setErrors({})
    setPrefilled(null)
    setSearchParams({}, { replace: true })
    if (document.activeElement instanceof HTMLElement) document.activeElement.blur()
    window.requestAnimationFrame(() => window.scrollTo({ top: 0, left: 0 }))
  }

  if (created) {
    if (created.orders.length === 1) {
      return (
        <SuccessView
          order={created.orders[0]}
          settings={settings}
          onReset={reset}
          onView={() => navigate(`/ordenes/${created.orders[0].id}`)}
        />
      )
    }
    return (
      <BatchSuccessView
        orders={created.orders}
        client={created.client}
        batchCode={created.batchCode}
        settings={settings}
        onReset={reset}
        onView={(order) => navigate(`/ordenes/${order.id}`)}
      />
    )
  }

  const service = SERVICE_META[form.serviceType]
  const serviceTypes = new Set(items.map((item) => item.serviceType))
  const mixedServices = serviceTypes.size > 1
  const headerTone = items.length > 1 ? 'brand' : form.serviceType === 'EG' ? 'eg' : 'fg'

  return (
    <div className="anim-fade-up">
      <PageHeader
        title="Nueva recepción"
        subtitle="Registra uno o varios equipos. Cada uno tendrá su propio ticket, QR y seguimiento."
        icon={PackagePlus}
        eyebrow="Wizard de 4 pasos"
        actions={
          <div className="hidden items-center gap-2 sm:flex">
            <span
              className={cn(
                'inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-[11px] font-bold',
                headerTone === 'eg'
                  ? 'bg-eg-soft text-eg'
                  : headerTone === 'fg'
                    ? 'bg-fg-soft text-fg'
                    : 'bg-brand-soft text-brand',
              )}
            >
              {items.length > 1 ? (
                <PackagePlus className="h-3.5 w-3.5" />
              ) : form.serviceType === 'EG' ? (
                <ShieldCheck className="h-3.5 w-3.5" />
              ) : (
                <Wrench className="h-3.5 w-3.5" />
              )}
              {items.length > 1
                ? mixedServices
                  ? `Lote mixto · ${items.length} equipos`
                  : `Lote ${service.shortLabel} · ${items.length} equipos`
                : service.fullLabel}
            </span>
          </div>
        }
      />

      {prefilled && (
        <div className="mb-3 flex items-start gap-2 rounded-xl border border-info/25 bg-info-soft px-3 py-2.5">
          <QrCode className="mt-0.5 h-4 w-4 shrink-0 text-info" />
          <p className="text-[11.5px] text-muted">
            {prefilled === form.equipmentCode
              ? `Equipo ${prefilled} cargado desde su etiqueta QR. Verifica los datos del cliente antes de continuar.`
              : prefilled}
          </p>
          <button type="button" onClick={() => setPrefilled(null)} className="ml-auto text-[11px] font-semibold text-faint hover:text-ink">
            Cerrar
          </button>
        </div>
      )}

      <div className="mb-4 grid grid-cols-4 gap-1 rounded-2xl border border-line bg-surface p-1.5">
        {STEPS.map((item) => {
          const active = item.id === step
          const done = item.id < step
          const reachable = item.id <= maxStep
          const Icon = item.icon
          return (
            <button
              key={item.id}
              type="button"
              disabled={!reachable}
              onClick={() => {
                if (!reachable) return
                setErrors({})
                setStep(item.id)
              }}
              className={cn(
                'flex items-center justify-center gap-1.5 rounded-xl px-1.5 py-2 text-center transition-colors sm:justify-start sm:px-2.5',
                active ? 'bg-brand-soft' : 'hover:bg-canvas',
                !reachable && 'opacity-45',
              )}
            >
              <span
                className={cn(
                  'flex h-6 w-6 shrink-0 items-center justify-center rounded-full text-[10.5px] font-bold',
                  done
                    ? 'bg-eg text-white'
                    : active
                      ? 'bg-brand text-brand-ink'
                      : 'bg-canvas text-faint',
                )}
              >
                {done ? <Check className="h-3.5 w-3.5" strokeWidth={3} /> : <Icon className="h-3 w-3" />}
              </span>
              <span className={cn('hidden text-[11px] font-semibold sm:block', active ? 'text-brand' : 'text-muted')}>
                {item.label}
              </span>
              <span className={cn('text-[10.5px] font-semibold sm:hidden', active ? 'text-brand' : 'text-muted')}>
                {item.short}
              </span>
            </button>
          )
        })}
      </div>

      {step > 0 && (
        <BatchBar
          items={items}
          active={active}
          onSelect={selectItem}
          onAdd={addItem}
          onRemove={removeItem}
        />
      )}

      <div key={`${step}-${active}`} className="anim-fade-up">
        {step === 0 && <ClientStep form={form} update={update} settings={settings} errors={errors} />}
        {step === 1 && <EquipmentStep form={form} update={update} settings={settings} errors={errors} />}
        {step === 2 && <ConditionStep form={form} update={update} settings={settings} errors={errors} />}
        {step === 3 && (
          <ReviewStep
            form={form}
            update={updateBatch}
            settings={settings}
            errors={errors}
            signatureRequired={signatureRequired}
            batchTotal={items.length}
            onEdit={(s) => {
              setErrors({})
              setStep(s)
            }}
          />
        )}
      </div>

      <div className="mt-4 flex items-center gap-2 rounded-2xl border border-line bg-surface p-3">
        <Button variant="ghost" leftIcon={ArrowLeft} onClick={back} disabled={step === 0}>
          Atrás
        </Button>
        <div className="hidden flex-1 text-center text-[11.5px] text-faint sm:block">
          Paso {step + 1} de 4 · {STEPS[step].label}
        </div>
        <div className="ml-auto flex items-center gap-2">
          {step === 3 ? (
            <Button
              variant={items.length === 1 && form.serviceType === 'EG' ? 'success' : 'primary'}
              rightIcon={CircleCheck}
              loading={submitting}
              onClick={submit}
            >
              {items.length === 1 ? 'Confirmar recepción' : `Confirmar ${items.length} recepciones`}
            </Button>
          ) : (
            <Button rightIcon={ArrowRight} onClick={next}>
              Continuar
            </Button>
          )}
        </div>
      </div>

      <p className="mt-3 flex items-center justify-center gap-1.5 text-[11px] text-faint">
        <Sparkles className="h-3.5 w-3.5" /> Los datos se guardan en este dispositivo. Puedes continuar sin internet.
      </p>
    </div>
  )
}

function BatchSuccessView({
  orders,
  client,
  batchCode,
  settings,
  onReset,
  onView,
}: {
  orders: Order[]
  client: Client
  batchCode: string
  settings: Settings
  onReset: () => void
  onView: (order: Order) => void
}) {
  const { openPrint } = usePrint()

  const printTicket = (order: Order) =>
    openPrint({
      title: `Ticket de ingreso ${order.folio}`,
      subtitle: 'Ticket térmico o constancia tamaño carta',
      initialFormat: settings.documents.printFormat,
      formats: ['80', '58', 'letter'],
      render: (format) => <TicketIngreso order={order} settings={settings} format={format} />,
      whatsapp: { phone: order.client.phone, text: receptionMessage(order, settings), country: settings.integrations.whatsappCountry },
      fileName: `ticket-${order.folio}`,
    })

  const printLabel = (order: Order) =>
    openPrint({
      title: `Etiqueta de equipo ${order.equipmentCode}`,
      subtitle: 'Etiqueta adhesiva 80 mm con QR del activo',
      initialFormat: '80',
      formats: ['80'],
      render: () => <EtiquetaEquipo order={order} settings={settings} />,
      fileName: `etiqueta-${order.equipmentCode}`,
    })

  return (
    <div className="anim-fade-up mx-auto max-w-5xl">
      <div className="card overflow-hidden">
        <div className="bg-brand-soft/60 px-5 py-6 text-center sm:px-8">
          <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl bg-brand text-white shadow-lg">
            <PackagePlus className="h-7 w-7" />
          </div>
          <h1 className="mt-3 font-display text-[25px] font-extrabold text-ink">
            {orders.length} recepciones registradas
          </h1>
          <p className="mt-1 text-[13px] text-muted">{client.name}</p>
          <div className="mt-3 flex flex-wrap items-center justify-center gap-2">
            <span className="rounded-full bg-surface px-3 py-1 font-mono text-[13px] font-extrabold text-brand">{batchCode}</span>
            <span className="rounded-full border border-line bg-surface px-3 py-1 text-[11.5px] font-semibold text-muted">
              Cada equipo tiene su ticket y QR independiente
            </span>
          </div>
        </div>

        <div className="space-y-3 border-t border-line p-4">
          {orders.map((order) => {
            return (
              <div key={order.id} className="rounded-2xl border border-line p-3.5">
                <div className="flex flex-col gap-3 sm:flex-row sm:items-start">
                  <div className="flex-1">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <ServiceChip type={order.type} compact />
                      <span className="font-mono text-[11.5px] font-bold text-ink">{order.folio}</span>
                      <span className="font-mono text-[11px] text-muted">{order.equipmentCode}</span>
                      {order.reentry && <span className="text-[10px] font-bold uppercase text-warn">Reingreso</span>}
                    </div>
                    <p className="mt-1 text-[13px] font-semibold text-ink">
                      {[order.equipment.brand, order.equipment.model].filter(Boolean).join(' ')}
                    </p>
                    <p className="text-[11.5px] text-muted">
                      {order.equipment.type} · {order.type === 'EG' ? 'Garantía, S/ 0.00' : `Diagnóstico ${money(order.diagnosis.fee)}`}
                    </p>
                    <p className="mt-1 line-clamp-2 text-[11px] text-faint">{order.issue}</p>
                  </div>
                  <div className="flex shrink-0 items-center gap-2">
                    <QrCodeView value={trackingUrlForOrder(order)} size={72} />
                    <div className="grid gap-1.5">
                      <Button variant="secondary" size="sm" leftIcon={Printer} onClick={() => printTicket(order)}>
                        Ticket
                      </Button>
                      <Button variant="secondary" size="sm" leftIcon={Tag} onClick={() => printLabel(order)}>
                        Etiqueta
                      </Button>
                      <Button variant="ghost" size="sm" leftIcon={FileText} onClick={() => onView(order)}>
                        Ver orden
                      </Button>
                    </div>
                  </div>
                </div>
                <div className="mt-2 flex flex-wrap gap-2 border-t border-line pt-2">
                  <button
                    type="button"
                    onClick={() => window.open(trackingUrlForOrder(order), '_blank', 'noopener')}
                    className="text-[11px] font-semibold text-brand hover:underline"
                  >
                    Abrir seguimiento
                  </button>
                  <span className="text-faint">·</span>
                  <span className="text-[11px] text-faint">
                    {order.type === 'EG'
                      ? 'Servicio en garantía'
                      : order.diagnosis.paidAtIntake > 0
                        ? `Cobro al ingreso: ${money(order.diagnosis.paidAtIntake)}`
                        : 'Sin cobro al ingreso'}
                  </span>
                </div>
              </div>
            )
          })}
        </div>

        <div className="flex flex-wrap items-center justify-between gap-2 border-t border-line bg-canvas/60 p-4">
          <p className="text-[11px] text-muted">
            El cliente puede firmar el ticket impreso si no firmó en pantalla.
          </p>
          <div className="flex flex-wrap gap-2">
            <Button variant="secondary" leftIcon={RotateCcw} onClick={onReset}>
              Nueva recepción
            </Button>
            <Button
              variant="success"
              leftIcon={MessageCircle}
              onClick={() =>
                window.open(
                  `https://wa.me/${settings.integrations.whatsappCountry}${client.phone.replace(/\D/g, '')}?text=${encodeURIComponent(
                    `Hola ${client.name}, registramos ${orders.length} equipos. Tus tickets: ${orders
                      .map((order) => `${order.folio} (${order.equipmentCode})`)
                      .join(', ')}.`,
                  )}`,
                  '_blank',
                )
              }
            >
              WhatsApp
            </Button>
          </div>
        </div>
      </div>

      <div className="mt-3 rounded-2xl border border-line bg-surface px-4 py-3 text-[11.5px] leading-relaxed text-muted">
        <p className="flex items-start gap-2">
          <CircleCheck className="mt-0.5 h-4 w-4 shrink-0 text-eg" />
          Cada equipo quedó en una orden separada: puede avanzar, cotizarse y entregarse de forma independiente. Imprime un
          ticket y una etiqueta por equipo.
        </p>
      </div>
    </div>
  )
}

function SuccessView({
  order,
  settings,
  onReset,
  onView,
}: {
  order: Order
  settings: Settings
  onReset: () => void
  onView: () => void
}) {
  const { openPrint } = usePrint()
  const toast = useToast()
  const accent = order.type === 'EG' ? 'var(--eg)' : 'var(--fg)'
  const message = receptionMessage(order, settings)
  const printTicket = () =>
    openPrint({
      title: `Ticket de ingreso ${order.folio}`,
      subtitle: 'Ticket térmico o constancia tamaño carta',
      initialFormat: settings.documents.printFormat,
      formats: ['80', '58', 'letter'],
      render: (format) => <TicketIngreso order={order} settings={settings} format={format} />,
      whatsapp: { phone: order.client.phone, text: message, country: settings.integrations.whatsappCountry },
      fileName: `ticket-${order.folio}`,
    })

  const printLabel = () =>
    openPrint({
      title: `Etiqueta de equipo ${order.equipmentCode}`,
      subtitle: 'Etiqueta adhesiva 80 mm con QR del activo',
      initialFormat: '80',
      formats: ['80'],
      render: () => <EtiquetaEquipo order={order} settings={settings} />,
      fileName: `etiqueta-${order.equipmentCode}`,
    })

  return (
    <div className="anim-fade-up mx-auto max-w-4xl">
      <div className="card overflow-hidden">
        <div className="relative px-5 py-7 text-center sm:px-8" style={{ background: `linear-gradient(180deg, color-mix(in oklab, ${accent} 12%, transparent), transparent)` }}>
          <div className="mx-auto flex h-16 w-16 items-center justify-center rounded-3xl text-white shadow-lg" style={{ background: accent }}>
            <CircleCheck className="h-8 w-8" strokeWidth={2.4} />
          </div>
          <h1 className="mt-4 font-display text-[26px] font-extrabold text-ink">Recepción registrada</h1>
          <p className="mt-1 text-[13px] text-muted">
            {order.client.name} · {order.equipment.brand} {order.equipment.model}
          </p>
          <div className="mt-3 flex flex-wrap items-center justify-center gap-2">
            <span className="rounded-full px-3 py-1 font-mono text-[15px] font-extrabold text-white" style={{ background: accent }}>
              {order.folio}
            </span>
            <span className="rounded-full border border-line bg-surface px-3 py-1 font-mono text-[12px] font-bold text-ink">
              {order.equipmentCode}
            </span>
            <span
              className="rounded-full px-2.5 py-1 text-[11px] font-bold"
              style={{ background: `color-mix(in oklab, ${accent} 14%, transparent)`, color: accent }}
            >
              {SERVICE_META[order.type].fullLabel}
            </span>
          </div>
        </div>

        <div className="grid gap-4 border-t border-line p-5 sm:grid-cols-2">
          <div className="space-y-1.5 text-[12.5px]">
            <p className="text-[11px] font-bold uppercase tracking-wider text-faint">Cliente</p>
            <p className="font-semibold text-ink">{order.client.name}</p>
            <p className="text-muted">
              {order.client.docType} {order.client.docNumber} · {order.client.phone}
            </p>
            <p className="text-muted">{order.client.city}</p>
            {order.reentry && <p className="text-[11.5px] font-semibold text-warn">Reingreso registrado</p>}
          </div>
          <div className="space-y-1.5 text-[12.5px]">
            <p className="text-[11px] font-bold uppercase tracking-wider text-faint">Servicio</p>
            <p className="font-semibold text-ink">
              {order.type === 'EG' ? 'Costo al cliente: S/ 0.00' : `Diagnóstico: ${money(order.diagnosis.fee)}`}
            </p>
            <p className="text-muted">Ingreso: {formatDate(order.createdAt)}</p>
            {order.type === 'FG' && order.diagnosis.chargedAtIntake && (
              <p className="text-muted">Abonado al ingreso: {money(order.diagnosis.paidAtIntake)}</p>
            )}
            <p className="text-muted">
              {order.clientSignatureUrl ? 'Firma del cliente capturada' : 'Firma pendiente: se firmará en el ticket impreso'}
            </p>
          </div>
        </div>

        <div className="grid gap-3 border-t border-line p-5 sm:grid-cols-2">
          <div className="flex items-center gap-3 rounded-2xl border border-line bg-canvas p-3">
            <QrCodeView value={trackingUrlForOrder(order)} size={92} />
            <div className="min-w-0">
              <p className="text-[12px] font-bold text-ink">QR de seguimiento</p>
              <p className="text-[11px] leading-relaxed text-muted">Para el cliente: consulta el estado del servicio.</p>
              <button
                type="button"
                onClick={async () => {
                  const ok = await copyText(trackingUrlForOrder(order))
                  if (ok) toast.success('Enlace copiado')
                }}
                className="mt-1 inline-flex items-center gap-1 text-[11px] font-semibold text-brand hover:underline"
              >
                <Copy className="h-3 w-3" /> Copiar enlace
              </button>
            </div>
          </div>
          <div className="flex items-center gap-3 rounded-2xl border border-line bg-canvas p-3">
            <QrCodeView value={equipmentUrl(order.equipmentCode)} size={92} />
            <div className="min-w-0">
              <p className="text-[12px] font-bold text-ink">QR del equipo</p>
              <p className="text-[11px] leading-relaxed text-muted">Imprímelo en etiqueta adhesiva para futuros reingresos.</p>
              <button
                type="button"
                onClick={printLabel}
                className="mt-1 inline-flex items-center gap-1 text-[11px] font-semibold text-brand hover:underline"
              >
                <Tag className="h-3 w-3" /> Imprimir etiqueta
              </button>
            </div>
          </div>
        </div>

        <div className="flex flex-wrap gap-2 border-t border-line bg-canvas/60 p-4 sm:justify-end">
          <Button variant="secondary" leftIcon={RotateCcw} onClick={onReset}>
            Nueva recepción
          </Button>
          <Button variant="secondary" leftIcon={FileText} onClick={onView}>
            Ver orden
          </Button>
          <Button variant="success" leftIcon={MessageCircle} onClick={() => window.open(`https://wa.me/${settings.integrations.whatsappCountry}${order.client.phone.replace(/\D/g, '')}?text=${encodeURIComponent(message)}`, '_blank')}>
            WhatsApp
          </Button>
          <Button leftIcon={Printer} onClick={printTicket}>
            Imprimir ticket
          </Button>
        </div>
      </div>

      <div className="mt-3 rounded-2xl border border-line bg-surface px-4 py-3 text-[11.5px] leading-relaxed text-muted">
        <p className="flex items-start gap-2">
          <CircleCheck className="mt-0.5 h-4 w-4 shrink-0 text-eg" />
          El ticket, la etiqueta QR y el enlace de seguimiento ya están disponibles. Si el cliente no tiene WhatsApp, puedes
          entregarle una copia impresa en tiketera o tamaño carta.
        </p>
      </div>
    </div>
  )
}



