import { useState } from 'react'
import {
  CalendarDays,
  Check,
  CircleAlert,
  FileText,
  Info,
  PenLine,
  Pencil,
  QrCode,
  ShieldCheck,
  Store,
  Wrench,
} from 'lucide-react'
import type { Settings } from '../../lib/types'
import { CHECKLIST_ITEMS, SERVICE_META } from '../../lib/constants'
import { formatDate, formatDateOnly, money } from '../../lib/utils'
import { peekFolio } from '../../lib/db'
import { Checkbox, Field, Textarea } from '../../components/ui/Field'
import { Button } from '../../components/ui/Button'
import { Badge } from '../../components/ui/Misc'
import { SignatureCanvas } from '../../components/ui/SignatureCanvas'
import { Seal } from '../../components/brand/Logo'
import type { IntakeFormState, StepErrors } from './types'

function SummaryBlock({
  title,
  icon: Icon,
  onEdit,
  children,
  tone,
}: {
  title: string
  icon: typeof Wrench
  onEdit?: () => void
  children: React.ReactNode
  tone?: 'eg' | 'fg'
}) {
  return (
    <div className="rounded-2xl border border-line bg-surface">
      <div className="flex items-center justify-between gap-2 border-b border-line px-3.5 py-2.5">
        <div className="flex items-center gap-2">
          <Icon className={tone === 'eg' ? 'h-4 w-4 text-eg' : tone === 'fg' ? 'h-4 w-4 text-fg' : 'h-4 w-4 text-brand'} />
          <h3 className="text-[12.5px] font-bold text-ink">{title}</h3>
        </div>
        {onEdit && (
          <button
            type="button"
            onClick={onEdit}
            className="inline-flex items-center gap-1 rounded-lg px-2 py-1 text-[11px] font-semibold text-faint transition-colors hover:bg-canvas hover:text-ink"
          >
            <Pencil className="h-3 w-3" /> Editar
          </button>
        )}
      </div>
      <div className="px-3.5 py-3 text-[12.5px]">{children}</div>
    </div>
  )
}

function DataRow({ label, value, mono }: { label: string; value: React.ReactNode; mono?: boolean }) {
  return (
    <div className="flex items-start justify-between gap-3 py-0.5">
      <span className="shrink-0 text-muted">{label}</span>
      <span className={`text-right font-medium text-ink ${mono ? 'font-mono tabular-nums' : ''}`}>{value || '—'}</span>
    </div>
  )
}

export function ReviewStep({
  form,
  update,
  settings,
  errors,
  signatureRequired,
  batchTotal,
  onEdit,
}: {
  form: IntakeFormState
  update: (patch: Partial<IntakeFormState>) => void
  settings: Settings
  errors: StepErrors
  signatureRequired: boolean
  batchTotal?: number
  onEdit: (step: number) => void
}) {
  const [signing, setSigning] = useState(!form.signature)
  const accent = form.serviceType === 'EG' ? 'eg' : 'fg'
  const service = SERVICE_META[form.serviceType]
  const cloudFolio = Boolean(settings.integrations.supabase.enabled && settings.integrations.supabase.shopId)

  return (
    <div className="space-y-4">
      <div
        className="flex flex-wrap items-center gap-3 rounded-2xl border px-4 py-3"
        style={{
          borderColor: form.serviceType === 'EG' ? 'color-mix(in oklab, var(--eg) 35%, transparent)' : 'color-mix(in oklab, var(--fg) 35%, transparent)',
          background: form.serviceType === 'EG' ? 'var(--eg-soft)' : 'var(--fg-soft)',
        }}
      >
        <div
          className="flex h-10 w-10 items-center justify-center rounded-xl text-white"
          style={{ background: form.serviceType === 'EG' ? 'var(--eg)' : 'var(--fg)' }}
        >
          {form.serviceType === 'EG' ? <ShieldCheck className="h-5 w-5" /> : <Wrench className="h-5 w-5" />}
        </div>
        <div className="min-w-0 flex-1">
          <p className="text-[13px] font-bold text-ink">{service.fullLabel}</p>
          <p className="text-[11.5px] text-muted">
            {form.serviceType === 'EG'
              ? 'Servicio sin costo para el cliente (S/ 0.00).'
              : form.chargedAtIntake
                ? `Diagnóstico cobrado al ingreso: ${money(form.paidAtIntake)}`
                : 'El diagnóstico se cobra al momento de la revisión.'}
          </p>
        </div>
        <div className="text-right">
          <p className="text-[10px] font-bold uppercase tracking-wider text-faint">Correlativo</p>
          <p className="font-mono text-[14px] font-extrabold text-ink">
            {batchTotal && batchTotal > 1 ? 'Al confirmar' : cloudFolio ? 'En la nube' : peekFolio(settings, form.serviceType)}
          </p>
        </div>
        <Button variant="secondary" size="sm" leftIcon={Pencil} onClick={() => onEdit(1)}>
          Cambiar
        </Button>
      </div>

      <div className="grid gap-3 sm:grid-cols-2">
        <SummaryBlock title="Cliente" icon={FileText} onEdit={() => onEdit(0)}>
          <p className="font-display text-[15px] font-bold text-ink">{form.name || 'Sin nombre'}</p>
          <DataRow label={form.docType} value={form.docNumber || '—'} mono />
          <DataRow label="Teléfono" value={form.phone} mono />
          <DataRow label="Ciudad" value={form.city} />
          {form.address && <DataRow label="Dirección" value={form.address} />}
          {form.clientId && (
            <div className="mt-1.5">
              <Badge tone="success" icon={Check}>
                Cliente recurrente
              </Badge>
            </div>
          )}
        </SummaryBlock>

        <SummaryBlock title="Equipo" icon={QrCode} onEdit={() => onEdit(1)}>
          <p className="font-display text-[15px] font-bold text-ink">
            {form.brand} {form.model}
          </p>
          <DataRow label="Tipo" value={form.equipmentType} />
          <DataRow label="Serie" value={form.serial} mono />
          <DataRow label="Código" value={form.equipmentId ? form.equipmentCode : 'Se asignará al confirmar'} mono />
          {form.reentry && (
            <div className="mt-1.5">
              <Badge tone="warn">Reingreso</Badge>
            </div>
          )}
        </SummaryBlock>
      </div>

      <SummaryBlock title="Condición y accesorios" icon={Wrench} onEdit={() => onEdit(2)}>
        <p className="mb-2 font-medium text-ink">{form.issue || 'Sin falla descrita'}</p>
        <div className="flex flex-wrap gap-1.5">
          {CHECKLIST_ITEMS.filter((item) => form.checklist[item.key]).map((item) => (
            <Badge key={item.key} tone="warn">
              {item.label}
            </Badge>
          ))}
          {CHECKLIST_ITEMS.every((item) => !form.checklist[item.key]) && <Badge tone="neutral">Sin daños estéticos marcados</Badge>}
        </div>
        <div className="mt-2">
          <DataRow label="Accesorios" value={form.accessories.length ? form.accessories.join(', ') : 'Ninguno'} />
          {form.photos.length > 0 && <DataRow label="Fotos" value={`${form.photos.length} evidencia(s)`} />}
          {form.observations && <DataRow label="Observaciones" value={form.observations} />}
        </div>
      </SummaryBlock>

      {form.serviceType === 'EG' ? (
        <SummaryBlock title="Compra y garantía" icon={Store} tone="eg" onEdit={() => onEdit(2)}>
          <DataRow label="Tienda / proveedor" value={form.warrantyStore} />
          <DataRow label="Boleta / factura" value={form.warrantyInvoice} mono />
          <DataRow label="Fecha de compra" value={form.warrantyDate ? formatDateOnly(form.warrantyDate) : ''} />
          <div className="mt-2 rounded-lg bg-eg-soft px-2.5 py-2 text-[11.5px] font-semibold text-eg">
            Costo del servicio para el cliente: S/ 0.00
          </div>
        </SummaryBlock>
      ) : (
        <SummaryBlock title="Diagnóstico y cobro" icon={Wrench} tone="fg" onEdit={() => onEdit(2)}>
          <DataRow label="Tarifa de diagnóstico" value={money(form.diagnosticFee)} mono />
          <DataRow label="Cobrado al ingreso" value={form.chargedAtIntake ? 'Sí' : 'No'} />
          {form.chargedAtIntake && (
            <>
              <DataRow label="Monto abonado" value={money(form.paidAtIntake)} mono />
              <DataRow
                label="Medio de pago"
                value={settings.operation.paymentMethods.find((m) => m.id === form.paymentMethod)?.label || form.paymentMethod}
              />
            </>
          )}
          {form.diagnosisNotes && <DataRow label="Notas" value={form.diagnosisNotes} />}
          <div className="mt-2 rounded-lg bg-fg-soft px-2.5 py-2 text-[11.5px] font-semibold text-fg">
            Si acepta la reparación, el diagnóstico se descuenta del total. Si la rechaza, no es reembolsable.
          </div>
        </SummaryBlock>
      )}

      <SummaryBlock title="Notas internas" icon={FileText} onEdit={() => onEdit(2)}>
        <p className="text-muted">{form.notes || 'Sin notas internas.'}</p>
      </SummaryBlock>

      <div className="card overflow-hidden">
        <div className="flex items-center gap-2 border-b border-line px-4 py-3">
          <ShieldCheck className="h-4 w-4 text-brand" />
          <h3 className="text-[13px] font-bold text-ink">Condiciones del servicio</h3>
        </div>
        <div className="space-y-3 p-4">
          <div className="max-h-40 overflow-y-auto rounded-xl bg-canvas px-3 py-2.5 text-[11.5px] leading-relaxed text-muted">
            <p>{settings.documents.ticketTerms}</p>
            <p className="mt-2">{settings.documents.legalNote}</p>
            <p className="mt-2 font-medium text-ink">{settings.documents.signatureNote}</p>
          </div>
          <Checkbox
            checked={form.termsAccepted}
            onCheckedChange={(checked) => update({ termsAccepted: checked })}
            label="El cliente acepta los términos y condiciones del servicio."
          />
          {errors.terms && (
            <p className="flex items-center gap-1.5 text-[11.5px] font-semibold text-danger">
              <CircleAlert className="h-3.5 w-3.5" /> {errors.terms}
            </p>
          )}
        </div>
      </div>

      <div className="card overflow-hidden">
        <div className="flex items-center gap-2 border-b border-line px-4 py-3">
          <PenLine className="h-4 w-4 text-brand" />
          <div>
            <h3 className="text-[13px] font-bold text-ink">
              Firma digital del cliente{signatureRequired ? '' : ' (opcional)'}
            </h3>
            <p className="text-[11px] text-muted">Se imprimirá en el ticket de ingreso y en el acta de entrega.</p>
          </div>
        </div>
        <div className="p-4">
          {!signatureRequired && (
            <div className="mb-3 flex items-start gap-2 rounded-xl border border-info/25 bg-info-soft px-3 py-2.5 text-info">
              <Info className="mt-0.5 h-4 w-4 shrink-0" />
              <p className="text-[11.5px] leading-relaxed">
                En escritorio no es obligatorio firmar aquí. Puedes continuar sin firma digital: el ticket se imprimirá con
                el espacio para que el cliente firme a mano después de imprimirlo.
              </p>
            </div>
          )}
          {form.signature && !signing ? (
            <div className="space-y-2">
              <div className="flex items-center justify-center rounded-xl border border-line bg-white p-3">
                <img src={form.signature} alt="Firma del cliente" className="h-28 max-w-full object-contain" />
              </div>
              <div className="flex items-center justify-between">
                <p className="text-[11.5px] text-muted">Firma capturada correctamente.</p>
                <Button
                  variant="secondary"
                  size="sm"
                  leftIcon={PenLine}
                  onClick={() => {
                    update({ signature: null })
                    setSigning(true)
                  }}
                >
                  Volver a firmar
                </Button>
              </div>
            </div>
          ) : (
            <>
              <SignatureCanvas
                onChange={(url) => update({ signature: url })}
                onConfirm={(url) => {
                  update({ signature: url })
                  if (url) setSigning(false)
                }}
                label={signatureRequired ? 'Firma del cliente' : 'Firma del cliente (opcional)'}
                hint={
                  signatureRequired
                    ? 'Firme con el dedo en la pantalla táctil o con el mouse.'
                    : 'Puedes firmar ahora o dejar el espacio en blanco para firmar el ticket impreso.'
                }
              />
              {form.signature && (
                <p className="mt-2 flex items-center gap-1.5 text-[11.5px] font-semibold text-eg">
                  <Check className="h-3.5 w-3.5" /> Firma capturada. Puedes corregirla o continuar.
                </p>
              )}
            </>
          )}
          {errors.signature && (
            <p className="mt-2 flex items-center gap-1.5 text-[11.5px] font-semibold text-danger">
              <CircleAlert className="h-3.5 w-3.5" /> {errors.signature}
            </p>
          )}
        </div>
      </div>

      <div className="grid gap-3 sm:grid-cols-2">
        <div className="rounded-2xl border border-line bg-surface p-4">
          <p className="text-[11px] font-bold uppercase tracking-wider text-faint">Firma / sello del taller</p>
          <div className="mt-3 flex items-center justify-center">
            <Seal size="lg" />
          </div>
        </div>
        <div className="rounded-2xl border border-line bg-surface p-4">
          <p className="text-[11px] font-bold uppercase tracking-wider text-faint">Documentos que se generarán</p>
          <ul className="mt-2 space-y-1.5 text-[12px] text-muted">
            <li className="flex items-center gap-2">
              <Check className="h-3.5 w-3.5 text-eg" /> Ticket de ingreso con QR de seguimiento
            </li>
            <li className="flex items-center gap-2">
              <Check className="h-3.5 w-3.5 text-eg" /> Etiqueta QR del equipo ({form.equipmentId ? form.equipmentCode : 'nuevo código EQ'})
            </li>
            <li className="flex items-center gap-2">
              <Check className="h-3.5 w-3.5 text-eg" /> Constancia por WhatsApp y tamaño carta
            </li>
          </ul>
          <p className="mt-3 flex items-center gap-1.5 text-[11px] text-faint">
            <CalendarDays className="h-3.5 w-3.5" /> {formatDate(new Date())} · {settings.business.city}
          </p>
        </div>
      </div>

      <div className="rounded-2xl border border-line bg-canvas px-4 py-3 text-[11.5px] text-muted">
        Al confirmar se asignará el correlativo <strong className="font-mono text-ink">{peekFolio(settings, form.serviceType)}</strong> y
        el equipo quedará registrado. El acento visual será{' '}
        <strong className={accent === 'eg' ? 'text-eg' : 'text-fg'}>{service.fullLabel}</strong>.
      </div>
    </div>
  )
}

