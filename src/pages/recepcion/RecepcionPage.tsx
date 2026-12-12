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
import type { Order, Settings } from '../../lib/types'
import { createIntake, findEquipmentByCode } from '../../lib/orders'
import { db } from '../../lib/db'
import { cn, copyText, formatDate, hasDesktopPointer, money } from '../../lib/utils'
import { trackingMessage, equipmentUrl, trackingUrl } from '../../lib/links'
import { SERVICE_META } from '../../lib/constants'
import { useSettings } from '../../providers/SettingsProvider'
import { usePrint } from '../../providers/PrintProvider'
import { useToast } from '../../components/ui/Toast'
import { PageHeader } from '../../components/ui/Misc'
import { Button } from '../../components/ui/Button'
import { QrCode as QrCodeView } from '../../components/ui/QrCode'
import { TicketIngreso, EtiquetaEquipo } from '../../components/print/documents'
import { ClientStep } from './ClientStep'
import { EquipmentStep } from './EquipmentStep'
import { ConditionStep } from './ConditionStep'
import { ReviewStep } from './ReviewStep'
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
  { id: 1, label: 'Servicio y equipo', short: 'Equipo', icon: Wrench },
  { id: 2, label: 'Falla y estado', short: 'Estado', icon: ClipboardCheck },
  { id: 3, label: 'Revisión y firma', short: 'Firma', icon: FileText },
]

function validators(step: number, form: IntakeFormState, signatureRequired: boolean): StepErrors {
  if (step === 0) return validateClientStep(form)
  if (step === 1) return validateEquipmentStep(form)
  if (step === 2) return validateConditionStep(form)
  return validateReviewStep(form, signatureRequired)
}

export default function RecepcionPage() {
  const { settings } = useSettings()
  const toast = useToast()
  const navigate = useNavigate()
  const [searchParams, setSearchParams] = useSearchParams()
  const [form, setForm] = useState<IntakeFormState>(() => initialForm(settings))
  const [step, setStep] = useState(0)
  const [maxStep, setMaxStep] = useState(0)
  const [errors, setErrors] = useState<StepErrors>({})
  const [submitting, setSubmitting] = useState(false)
  // En escritorio la firma es opcional: se puede firmar el documento impreso.
  const [signatureRequired] = useState(() => !hasDesktopPointer())
  const [created, setCreated] = useState<Order | null>(null)
  const [prefilled, setPrefilled] = useState<string | null>(null)

  const update = useCallback((patch: Partial<IntakeFormState>) => {
    setForm((prev) => ({ ...prev, ...patch }))
  }, [])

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
    const found = validators(step, form, signatureRequired)
    setErrors(found)
    if (Object.keys(found).length) {
      toast.warning('Revisa los datos', 'Hay campos obligatorios o inválidos en este paso.')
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
    const found = validateReviewStep(form, signatureRequired)
    setErrors(found)
    if (Object.keys(found).length) {
      toast.warning('Falta confirmar', 'El cliente debe aceptar las condiciones y firmar.')
      return
    }
    setSubmitting(true)
    try {
      const result = await createIntake({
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
      })
      setCreated(result.order)
      toast.success('Recepción registrada', `${result.order.folio} · ${result.order.equipmentCode}`)
      window.scrollTo({ top: 0, behavior: 'smooth' })
    } catch (error) {
      toast.error('No se pudo registrar', error instanceof Error ? error.message : 'Intenta nuevamente.')
    } finally {
      setSubmitting(false)
    }
  }

  const reset = () => {
    setCreated(null)
    setForm(initialForm(settings))
    setStep(0)
    setMaxStep(0)
    setErrors({})
    setPrefilled(null)
    setSearchParams({}, { replace: true })
    window.scrollTo({ top: 0 })
  }

  if (created) {
    return <SuccessView order={created} settings={settings} onReset={reset} onView={() => navigate(`/ordenes/${created.id}`)} />
  }

  const service = SERVICE_META[form.serviceType]

  return (
    <div className="anim-fade-up">
      <PageHeader
        title="Nueva recepción"
        subtitle="Registra el equipo, documenta su estado y genera el ticket con QR de seguimiento y la etiqueta del activo."
        icon={PackagePlus}
        eyebrow="Wizard de 4 pasos"
        actions={
          <div className="hidden items-center gap-2 sm:flex">
            <span
              className={cn(
                'inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-[11px] font-bold',
                form.serviceType === 'EG' ? 'bg-eg-soft text-eg' : 'bg-fg-soft text-fg',
              )}
            >
              {form.serviceType === 'EG' ? <ShieldCheck className="h-3.5 w-3.5" /> : <Wrench className="h-3.5 w-3.5" />}
              {service.fullLabel}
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

      <div key={step} className="anim-fade-up">
        {step === 0 && <ClientStep form={form} update={update} settings={settings} errors={errors} />}
        {step === 1 && <EquipmentStep form={form} update={update} settings={settings} errors={errors} />}
        {step === 2 && <ConditionStep form={form} update={update} settings={settings} errors={errors} />}
        {step === 3 && (
          <ReviewStep
            form={form}
            update={update}
            settings={settings}
            errors={errors}
            signatureRequired={signatureRequired}
            onEdit={(s) => setStep(s)}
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
              variant={form.serviceType === 'EG' ? 'success' : 'primary'}
              rightIcon={CircleCheck}
              loading={submitting}
              onClick={submit}
            >
              Confirmar recepción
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
  const message = trackingMessage(order, settings)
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
            <QrCodeView value={trackingUrl(order.trackingToken)} size={92} />
            <div className="min-w-0">
              <p className="text-[12px] font-bold text-ink">QR de seguimiento</p>
              <p className="text-[11px] leading-relaxed text-muted">Para el cliente: consulta el estado del servicio.</p>
              <button
                type="button"
                onClick={async () => {
                  const ok = await copyText(trackingUrl(order.trackingToken))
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
