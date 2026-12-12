import { useRef } from 'react'
import {
  CalendarDays,
  Camera,
  CircleHelp,
  Hammer,
  ImagePlus,
  Monitor,
  PenLine,
  Plus,
  ShieldCheck,
  Store,
  Wrench,
  X,
} from 'lucide-react'
import type { Settings } from '../../lib/types'
import { CHECKLIST_ITEMS } from '../../lib/constants'
import { compressImage, cn, todayKey } from '../../lib/utils'
import { Field, Input, MoneyInput, Select, Textarea } from '../../components/ui/Field'
import { Button } from '../../components/ui/Button'
import { useToast } from '../../components/ui/Toast'
import type { IntakeFormState, StepErrors } from './types'

const CHECK_ICONS = {
  scratches: PenLine,
  dents: Hammer,
  screenDamaged: Monitor,
  missingScrews: Wrench,
} as const

export function ConditionStep({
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
  const fileRef = useRef<HTMLInputElement>(null)
  const customRef = useRef<HTMLInputElement>(null)
  const toast = useToast()

  const paymentOptions = settings.operation.paymentMethods
    .filter((method) => method.enabled)
    .map((method) => ({ value: method.id, label: method.label }))

  const toggleAccessory = (value: string) => {
    update({
      accessories: form.accessories.includes(value)
        ? form.accessories.filter((a) => a !== value)
        : [...form.accessories, value],
    })
  }

  const addCustomAccessory = () => {
    const value = customRef.current?.value.trim()
    if (!value) return
    if (!form.accessories.includes(value)) update({ accessories: [...form.accessories, value] })
    if (customRef.current) customRef.current.value = ''
  }

  const handleFiles = async (files: FileList | null) => {
    if (!files?.length) return
    const remaining = 3 - form.photos.length
    if (remaining <= 0) {
      toast.warning('Límite de fotos alcanzado', 'Puedes adjuntar hasta 3 evidencias por recepción.')
      return
    }
    const selected = Array.from(files).slice(0, remaining)
    try {
      const photos = await Promise.all(selected.map((file) => compressImage(file, 1400, 0.8)))
      update({
        photos: [...form.photos, ...photos],
        checklist: { ...form.checklist, photoIncluded: true },
      })
    } catch {
      toast.error('No se pudo procesar la imagen')
    }
    if (fileRef.current) fileRef.current.value = ''
  }

  return (
    <div className="space-y-4">
      <div className="card p-4 sm:p-5">
        <Field label="Falla reportada por el cliente" required error={errors.issue} hint="Describe los síntomas con las palabras del cliente.">
          <Textarea
            rows={3}
            value={form.issue}
            onChange={(e) => update({ issue: e.target.value })}
            placeholder="Ej. El televisor enciende pero la pantalla queda en negro y se escucha un zumbido."
            invalid={Boolean(errors.issue)}
          />
        </Field>
        <div className="mt-4 grid gap-3">
          <Field label="Observaciones de recepción" hint="Detalles visibles, pruebas realizadas o acuerdos con el cliente.">
            <Textarea
              rows={2}
              value={form.observations}
              onChange={(e) => update({ observations: e.target.value })}
              placeholder="Ej. Se recibe sin base, con polvo y cable de poder original."
            />
          </Field>
        </div>
      </div>

      <div className="card p-4 sm:p-5">
        <div className="mb-3 flex items-center justify-between gap-2">
          <div>
            <h3 className="text-[13.5px] font-bold text-ink">Checklist estético</h3>
            <p className="text-[11.5px] text-muted">Marca lo que se observa al recibir el equipo.</p>
          </div>
          <span className="rounded-full bg-canvas px-2 py-1 text-[10.5px] font-semibold text-faint">
            Evidencia fotográfica opcional
          </span>
        </div>
        <div className="grid grid-cols-2 gap-2">
          {CHECKLIST_ITEMS.map((item) => {
            const Icon = CHECK_ICONS[item.key]
            const active = Boolean(form.checklist[item.key])
            return (
              <button
                key={item.key}
                type="button"
                onClick={() => update({ checklist: { ...form.checklist, [item.key]: !active } })}
                className={cn(
                  'flex items-center gap-2.5 rounded-xl border px-3 py-2.5 text-left transition-colors',
                  active ? 'border-warn/40 bg-warn-soft text-ink' : 'border-line bg-surface text-muted hover:border-line-strong',
                )}
              >
                <Icon className={cn('h-4 w-4 shrink-0', active ? 'text-warn' : 'text-faint')} />
                <span className="flex-1 text-[12.5px] font-semibold">{item.label}</span>
                <span
                  className={cn(
                    'flex h-5 w-5 items-center justify-center rounded-md border text-[10px] font-bold',
                    active ? 'border-warn bg-warn text-white' : 'border-line-strong text-transparent',
                  )}
                >
                  ✓
                </span>
              </button>
            )
          })}
        </div>

        <div className="mt-4">
          <p className="mb-1.5 text-[12.5px] font-semibold tracking-wide text-muted">Accesorios recibidos</p>
          <div className="flex flex-wrap gap-1.5">
            {settings.operation.accessories.map((accessory) => {
              const active = form.accessories.includes(accessory)
              return (
                <button
                  key={accessory}
                  type="button"
                  onClick={() => toggleAccessory(accessory)}
                  className={cn(
                    'rounded-lg border px-2.5 py-1.5 text-[12px] font-medium transition-colors',
                    active
                      ? 'border-brand bg-brand-soft text-brand'
                      : 'border-line bg-surface text-muted hover:border-line-strong',
                  )}
                >
                  {active ? '✓ ' : ''}
                  {accessory}
                </button>
              )
            })}
            {form.accessories
              .filter((a) => !settings.operation.accessories.includes(a))
              .map((accessory) => (
                <span key={accessory} className="inline-flex items-center gap-1 rounded-lg border border-brand bg-brand-soft px-2.5 py-1.5 text-[12px] font-medium text-brand">
                  {accessory}
                  <button type="button" onClick={() => toggleAccessory(accessory)} aria-label={`Quitar ${accessory}`}>
                    <X className="h-3 w-3" />
                  </button>
                </span>
              ))}
          </div>
          <div className="mt-2 flex items-center gap-2">
            <input
              ref={customRef}
              placeholder="Agregar otro accesorio…"
              className="input h-9 max-w-xs text-[12.5px]"
              onKeyDown={(e) => {
                if (e.key === 'Enter') {
                  e.preventDefault()
                  addCustomAccessory()
                }
              }}
            />
            <Button size="sm" variant="secondary" leftIcon={Plus} onClick={addCustomAccessory}>
              Agregar
            </Button>
          </div>
        </div>

        <div className="mt-4">
          <div className="mb-1.5 flex items-center justify-between">
            <p className="text-[12.5px] font-semibold tracking-wide text-muted">Fotos de evidencia</p>
            <span className="text-[11px] text-faint">{form.photos.length}/3</span>
          </div>
          <div className="flex flex-wrap gap-2">
            {form.photos.map((photo, index) => (
              <div key={index} className="group relative h-20 w-20 overflow-hidden rounded-xl border border-line">
                <img src={photo} alt={`Evidencia ${index + 1}`} className="h-full w-full object-cover" />
                <button
                  type="button"
                  onClick={() => update({ photos: form.photos.filter((_, i) => i !== index) })}
                  className="absolute right-1 top-1 flex h-5 w-5 items-center justify-center rounded-full bg-black/60 text-white"
                  aria-label="Quitar foto"
                >
                  <X className="h-3 w-3" />
                </button>
              </div>
            ))}
            {form.photos.length < 3 && (
              <>
                <button
                  type="button"
                  onClick={() => fileRef.current?.click()}
                  className="flex h-20 w-20 flex-col items-center justify-center gap-1 rounded-xl border border-dashed border-line-strong text-faint transition-colors hover:border-brand hover:text-brand"
                >
                  <ImagePlus className="h-5 w-5" />
                  <span className="text-[10px] font-semibold">Agregar</span>
                </button>
                <button
                  type="button"
                  onClick={() => fileRef.current?.click()}
                  className="flex h-20 w-20 flex-col items-center justify-center gap-1 rounded-xl border border-dashed border-line-strong text-faint transition-colors hover:border-brand hover:text-brand sm:hidden"
                >
                  <Camera className="h-5 w-5" />
                  <span className="text-[10px] font-semibold">Cámara</span>
                </button>
              </>
            )}
          </div>
          <input
            ref={fileRef}
            type="file"
            accept="image/*"
            capture="environment"
            className="hidden"
            onChange={(e) => void handleFiles(e.target.files)}
          />
        </div>
      </div>

      {form.serviceType === 'EG' ? (
        <div className="card overflow-hidden">
          <div className="flex items-center gap-2 border-b border-eg/20 bg-eg-soft px-4 py-3">
            <ShieldCheck className="h-4 w-4 text-eg" />
            <div>
              <h3 className="text-[13px] font-bold text-eg">Datos de compra y garantía</h3>
              <p className="text-[11px] text-eg/80">Servicio sin costo para el cliente.</p>
            </div>
          </div>
          <div className="grid gap-3 p-4 sm:grid-cols-2">
            <Field label="Tienda / proveedor" required error={errors.warrantyStore}>
              <Input
                value={form.warrantyStore}
                onChange={(e) => update({ warrantyStore: e.target.value })}
                list="store-options"
                placeholder="Ej. Tottus"
                icon={Store}
                invalid={Boolean(errors.warrantyStore)}
              />
              <datalist id="store-options">
                {settings.operation.stores.map((store) => (
                  <option key={store} value={store} />
                ))}
              </datalist>
            </Field>
            <Field label="N.° de boleta / factura" required error={errors.warrantyInvoice}>
              <Input
                value={form.warrantyInvoice}
                onChange={(e) => update({ warrantyInvoice: e.target.value.toUpperCase() })}
                placeholder="B001-012345"
                className="font-mono"
                invalid={Boolean(errors.warrantyInvoice)}
              />
            </Field>
            <Field label="Fecha de compra" required error={errors.warrantyDate}>
              <Input
                type="date"
                value={form.warrantyDate}
                max={todayKey()}
                onChange={(e) => update({ warrantyDate: e.target.value })}
                icon={CalendarDays}
                invalid={Boolean(errors.warrantyDate)}
              />
            </Field>
            <div className="rounded-xl bg-canvas p-3 text-[11.5px] leading-relaxed text-muted sm:col-span-2">
              La marca debe pertenecer al catálogo de marcas autorizadas configurado en Ajustes. Si el equipo no cumple las
              condiciones de garantía, regístralo como <strong>Fuera de garantía (FG)</strong>.
            </div>
          </div>
        </div>
      ) : (
        <div className="card overflow-hidden">
          <div className="flex items-center gap-2 border-b border-fg/20 bg-fg-soft px-4 py-3">
            <Wrench className="h-4 w-4 text-fg" />
            <div>
              <h3 className="text-[13px] font-bold text-fg">Diagnóstico y cobro</h3>
              <p className="text-[11px] text-fg/80">Regla: si acepta la reparación, el diagnóstico se aplica al total.</p>
            </div>
          </div>
          <div className="grid gap-3 p-4 sm:grid-cols-2">
            <Field label="Tarifa de revisión / diagnóstico">
              <MoneyInput value={form.diagnosticFee} onValueChange={(value) => update({ diagnosticFee: value })} />
            </Field>
            <Field label="¿Se cobró al ingreso?">
              <button
                type="button"
                onClick={() => update({ chargedAtIntake: !form.chargedAtIntake })}
                className={cn(
                  'flex h-11 w-full items-center justify-between rounded-xl border px-3.5 text-[13px] font-semibold transition-colors',
                  form.chargedAtIntake ? 'border-fg bg-fg-soft text-fg' : 'border-line bg-surface text-muted',
                )}
              >
                {form.chargedAtIntake ? 'Sí, cobrado ahora' : 'No, se cobra al diagnóstico'}
                <span
                  className={cn(
                    'flex h-5 w-5 items-center justify-center rounded-md border text-[10px]',
                    form.chargedAtIntake ? 'border-fg bg-fg text-white' : 'border-line-strong text-transparent',
                  )}
                >
                  ✓
                </span>
              </button>
            </Field>
            {form.chargedAtIntake && (
              <>
                <Field label="Monto abonado" hint="Si aplica la reparación, este monto se descuenta del total.">
                  <MoneyInput value={form.paidAtIntake} onValueChange={(value) => update({ paidAtIntake: value })} />
                </Field>
                <Field label="Medio de pago del diagnóstico">
                  <Select
                    value={form.paymentMethod}
                    onValueChange={(value) => update({ paymentMethod: value as IntakeFormState['paymentMethod'] })}
                    options={paymentOptions}
                  />
                </Field>
              </>
            )}
            <Field label="Notas del diagnóstico" className="sm:col-span-2">
              <Textarea
                rows={2}
                value={form.diagnosisNotes}
                onChange={(e) => update({ diagnosisNotes: e.target.value })}
                placeholder="Ej. Cliente autoriza revisión; se le informará el costo del repuesto."
              />
            </Field>
            <div className="flex items-start gap-2 rounded-xl bg-canvas p-3 text-[11.5px] leading-relaxed text-muted sm:col-span-2">
              <CircleHelp className="mt-0.5 h-4 w-4 shrink-0 text-faint" />
              <span>
                Si el cliente <strong>acepta la reparación</strong>, el monto del diagnóstico se aplica al total acordado. Si la{' '}
                <strong>rechaza</strong> o el equipo es <strong>irreparable</strong>, el diagnóstico no se reembolsa y queda como
                ingreso por revisión. Los reportes evitan duplicarlo.
              </span>
            </div>
          </div>
        </div>
      )}

      <div className="card p-4 sm:p-5">
        <Field label="Notas internas del taller" hint="No se imprimen en el ticket del cliente.">
          <Textarea
            rows={2}
            value={form.notes}
            onChange={(e) => update({ notes: e.target.value })}
            placeholder="Ej. Cliente pidió llamada antes de cualquier reparación."
          />
        </Field>
      </div>
    </div>
  )
}
