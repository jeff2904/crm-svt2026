import { useEffect, useMemo, useRef, useState } from 'react'
import { useNavigate, useParams } from 'react-router-dom'
import { useLiveQuery } from 'dexie-react-hooks'
import {
  ArrowLeft,
  Camera,
  CircleCheck,
  Download,
  Eye,
  FileText,
  ImagePlus,
  MessageCircle,
  Save,
  ShieldCheck,
  Trash2,
  Type,
  Upload,
} from 'lucide-react'
import { db } from '../lib/db'
import type { ReportAnnotation, ReportPhotoRole, TechnicalReport, TechnicalReportPhoto } from '../lib/types'
import {
  fillReportTemplate,
  finalizeTechnicalReport,
  reportCompany,
  reportFindingsSummary,
  reportTitle,
  updateTechnicalReport,
} from '../lib/technical-reports'
import { buildReportSections } from '../lib/report-document'
import { compressImage, copyText, formatDate, formatDateTime, uuid } from '../lib/utils'
import '../components/reports/report-document.css'
import { useSettings } from '../providers/SettingsProvider'
import { useAuth } from '../providers/AuthProvider'
import { useToast } from '../components/ui/Toast'
import { Button, IconButton } from '../components/ui/Button'
import { Field, Input, Select, Textarea } from '../components/ui/Field'
import { Modal } from '../components/ui/Modal'
import { Badge, EmptyState, PageHeader, SectionCard } from '../components/ui/Misc'
import { SignatureCanvas } from '../components/ui/SignatureCanvas'
import { ReportPhotoAnnotator, ReportPhotoOverlay } from '../components/reports/ReportPhoto'

const REPORT_PHOTO_HELP: Record<ReportPhotoRole, string> = {
  failure: 'Foto 1 · Falla visible',
  serial: 'Foto 2 · Modelo y N° de serie',
  extra: 'Foto 3 · Adicional (opcional)',
  evidence: 'Evidencia de humedad, oxidación, corrosión o daño',
}

function cloneReport(report: TechnicalReport): TechnicalReport {
  return JSON.parse(JSON.stringify(report)) as TechnicalReport
}

function orderedPhotos(photos: TechnicalReportPhoto[]): TechnicalReportPhoto[] {
  return [
    ...photos.filter((photo) => photo.role === 'failure'),
    ...photos.filter((photo) => photo.role === 'serial'),
    ...photos.filter((photo) => photo.role === 'extra'),
    ...photos.filter((photo) => photo.role === 'evidence'),
  ]
}

function photoLabel(photo: TechnicalReportPhoto, photos: TechnicalReportPhoto[]): string {
  if (photo.role === 'failure') return 'Evidencia de la falla'
  if (photo.role === 'serial') return 'Modelo y N° de serie'
  if (photo.role === 'extra') return 'Evidencia adicional'
  const evidence = photos.filter((item) => item.role === 'evidence')
  return `Evidencia ${Math.max(1, evidence.findIndex((item) => item.id === photo.id) + 1)}`
}

function downloadBlob(blob: Blob, fileName: string) {
  const url = URL.createObjectURL(blob)
  const link = document.createElement('a')
  link.href = url
  link.download = fileName
  document.body.appendChild(link)
  link.click()
  link.remove()
  window.setTimeout(() => URL.revokeObjectURL(url), 30_000)
}

export default function InformeTecnicoPage() {
  const { id = '' } = useParams()
  const navigate = useNavigate()
  const { settings } = useSettings()
  const { account } = useAuth()
  const toast = useToast()
  const report = useLiveQuery(async () => {
    const row = await db.technicalReports.get(id)
    return row && !row.deleted ? row : null
  }, [id])
  const order = useLiveQuery(async () => {
    if (!report?.orderId) return undefined
    return db.orders.get(report.orderId)
  }, [report?.orderId])

  const [draft, setDraft] = useState<TechnicalReport | null>(null)
  const [dirty, setDirty] = useState(false)
  const [busy, setBusy] = useState<string | null>(null)
  const [annotating, setAnnotating] = useState<TechnicalReportPhoto | null>(null)
  const [previewOpen, setPreviewOpen] = useState(false)
  const fileRef = useRef<HTMLInputElement>(null)
  const uploadRoleRef = useRef<ReportPhotoRole>('evidence')

  useEffect(() => {
    if (!report) return
    if (!draft || draft.id !== report.id || (!dirty && report.updatedAt !== draft.updatedAt)) {
      setDraft(cloneReport(report))
      setDirty(false)
    }
  }, [report, draft?.id, draft?.updatedAt, dirty])

  const editable = Boolean(draft && draft.status === 'draft')
  const photos = useMemo(() => (draft ? orderedPhotos(draft.photos) : []), [draft])
  const findingsText = reportFindingsSummary(draft?.findings)
  const previewHtml = useMemo(
    () => (previewOpen && draft ? buildReportSections(draft, settings).map((section) => section.html).join('\n') : ''),
    [previewOpen, draft, settings],
  )
  const previewCompany = draft ? reportCompany(draft, settings) : null

  if (report === undefined) {
    return (
      <div className="card p-8 text-center text-[13px] text-muted">
        Cargando informe técnico…
      </div>
    )
  }

  if (!report || !draft) {
    return (
      <div className="card">
        <EmptyState
          icon={FileText}
          title="Informe no encontrado"
          description="El informe pudo haberse eliminado o el enlace está incompleto."
          action={
            <Button leftIcon={ArrowLeft} onClick={() => navigate('/informes')}>
              Volver a informes
            </Button>
          }
        />
      </div>
    )
  }

  const patch = (value: Partial<TechnicalReport>) => {
    if (!editable) return
    setDraft((prev) => (prev ? { ...prev, ...value } : prev))
    setDirty(true)
  }

  const patchCompany = (value: Partial<TechnicalReport['company']>) => {
    if (!editable) return
    setDraft((prev) => (prev ? { ...prev, company: { ...reportCompany(prev, settings), ...value } } : prev))
    setDirty(true)
  }

  const patchEquipment = (value: Partial<TechnicalReport['equipment']>) => {
    if (!editable) return
    setDraft((prev) => (prev ? { ...prev, equipment: { ...prev.equipment, ...value } } : prev))
    setDirty(true)
  }

  const saveDraft = async (): Promise<TechnicalReport> => {
    const current = draft
    if (!current) throw new Error('Informe no cargado.')
    const saved = await updateTechnicalReport(current.id, current)
    setDraft(cloneReport(saved))
    setDirty(false)
    return saved
  }

  const handleSave = async () => {
    setBusy('save')
    try {
      const saved = await saveDraft()
      toast.success('Borrador guardado', `${reportTitle(saved)} listo para continuar.`)
    } catch (error) {
      toast.error('No se pudo guardar', error instanceof Error ? error.message : undefined)
    } finally {
      setBusy(null)
    }
  }

  const handleFinalize = async () => {
    setBusy('finalize')
    try {
      const current = dirty ? await saveDraft() : draft
      const final = await finalizeTechnicalReport(current.id, account?.name || account?.email)
      setDraft(cloneReport(final))
      setDirty(false)
      toast.success('Garantía rechazada', `Informe ${final.reportNumber || reportTitle(final)} finalizado.`)
    } catch (error) {
      toast.error('No se pudo finalizar', error instanceof Error ? error.message : undefined)
    } finally {
      setBusy(null)
    }
  }

  const exportFile = async (extension: 'docx' | 'pdf') => {
    setBusy(extension)
    try {
      const exporter = await import('../lib/report-export')
      const blob = extension === 'pdf' ? await exporter.buildReportPdf(draft, settings) : await exporter.buildReportDocx(draft, settings)
      downloadBlob(blob, exporter.reportFileName(draft, extension))
      toast.success(extension === 'pdf' ? 'PDF descargado' : 'Word descargado')
    } catch (error) {
      toast.error('No se pudo generar el archivo', error instanceof Error ? error.message : undefined)
    } finally {
      setBusy(null)
    }
  }

  const sharePdf = async () => {
    setBusy('share')
    try {
      const exporter = await import('../lib/report-export')
      const blob = await exporter.buildReportPdf(draft, settings)
      const file = new File([blob], exporter.reportFileName(draft, 'pdf'), { type: 'application/pdf' })
      const shareData: ShareData = { files: [file], title: reportTitle(draft), text: `Informe técnico ${reportTitle(draft)}` }
      if (navigator.canShare?.(shareData)) {
        await navigator.share(shareData)
      } else {
        downloadBlob(blob, file.name)
        toast.info('PDF descargado', 'Adjúntalo manualmente en WhatsApp.')
      }
    } catch (error) {
      if ((error as Error)?.name !== 'AbortError') {
        toast.error('No se pudo compartir', error instanceof Error ? error.message : undefined)
      }
    } finally {
      setBusy(null)
    }
  }

  const applyReason = (reasonId: string) => {
    const template = settings.reports.reasons.find((reason) => reason.id === reasonId)
    if (!template || !order) return
    patch({
      reasonId: template.id,
      reasonLabel: template.label,
      subject: fillReportTemplate(template.subject, order, settings, template),
      diagnosis: fillReportTemplate(template.diagnosis, order, settings, template),
      conclusions: fillReportTemplate(template.conclusions, order, settings, template),
    })
  }

  const applyBrand = (brandId: string) => {
    const brand = settings.reports.brands.find((item) => item.id === brandId)
    if (!brand) return
    patch({
      brandId: brand.id,
      recipientName: brand.addressee,
      recipientFooter: brand.footer,
      footer: brand.footer,
    })
  }

  const choosePhoto = (role: ReportPhotoRole) => {
    if (!editable) return
    uploadRoleRef.current = role
    fileRef.current?.click()
  }

  const handlePhotoFile = async (file: File | undefined) => {
    if (!file || !editable) return
    try {
      const role = uploadRoleRef.current
      const dataUrl = await compressImage(file, 1400, 0.84)
      setDraft((prev) => {
        if (!prev) return prev
        const photosWithoutRole = role === 'evidence' ? prev.photos : prev.photos.filter((photo) => photo.role !== role)
        if (prev.photos.length >= 6 && !prev.photos.some((photo) => photo.role === role)) return prev
        const photo: TechnicalReportPhoto = {
          id: uuid(),
          role,
          label: REPORT_PHOTO_HELP[role],
          dataUrl,
          annotations: [],
        }
        return { ...prev, photos: [...photosWithoutRole, photo] }
      })
      setDirty(true)
    } catch {
      toast.error('No se pudo procesar la foto')
    } finally {
      if (fileRef.current) fileRef.current.value = ''
    }
  }

  const removePhoto = (photoId: string) => {
    setDraft((prev) => (prev ? { ...prev, photos: prev.photos.filter((photo) => photo.id !== photoId) } : prev))
    setDirty(true)
  }

  const savePhotoAnnotations = (photo: TechnicalReportPhoto) => {
    setDraft((prev) =>
      prev ? { ...prev, photos: prev.photos.map((item) => (item.id === photo.id ? photo : item)) } : prev,
    )
    setDirty(true)
    setAnnotating(null)
  }

  const missing = {
    failure: !photos.some((photo) => photo.role === 'failure'),
    serial: !photos.some((photo) => photo.role === 'serial'),
    extra: !photos.some((photo) => photo.role === 'extra'),
    evidence: !photos.some((photo) => photo.role === 'evidence'),
  }
  const final = draft.status === 'final'
  const reportLink = order ? `/ordenes/${order.id}` : undefined

  return (
    <div className="anim-fade-up">
      <PageHeader
        title={reportTitle(draft)}
        subtitle={`${draft.clientName} · ${draft.equipment.brand} ${draft.equipment.model}`}
        eyebrow="Informe técnico"
        onBack={() => navigate(reportLink || '/informes')}
        actions={
          <>
            {!final && (
              <Button variant="secondary" leftIcon={Save} loading={busy === 'save'} onClick={() => void handleSave()}>
                Guardar borrador
              </Button>
            )}
            <Button variant="secondary" leftIcon={Eye} onClick={() => setPreviewOpen(true)}>
              Vista previa
            </Button>
            <Button variant="secondary" leftIcon={Download} loading={busy === 'docx'} onClick={() => void exportFile('docx')}>
              Word
            </Button>
            <Button variant="secondary" leftIcon={Download} loading={busy === 'pdf'} onClick={() => void exportFile('pdf')}>
              PDF
            </Button>
            <Button variant="secondary" leftIcon={MessageCircle} loading={busy === 'share'} onClick={() => void sharePdf()}>
              Compartir
            </Button>
            {!final && (
              <Button
                leftIcon={CircleCheck}
                loading={busy === 'finalize'}
                onClick={() => void handleFinalize()}
              >
                Finalizar informe
              </Button>
            )}
          </>
        }
      />

      <div className="mb-4 flex flex-wrap items-center gap-2 rounded-2xl border border-line bg-surface px-4 py-3">
        <Badge tone={final ? 'success' : 'warn'}>{final ? 'Finalizado' : 'Borrador'}</Badge>
        {order && order.type === 'EG' && (
          <span className="text-[11.5px] text-muted">
            Orden {order.folio} · {order.status === 'garantia_rechazada' ? 'Garantía rechazada' : order.status === 'entregado' ? 'Entregada' : 'En garantía'}
          </span>
        )}
        {dirty && <span className="ml-auto text-[11px] font-semibold text-warn">Cambios sin guardar</span>}
        {final && <span className="ml-auto text-[11px] font-semibold text-eg">Informe bloqueado como versión final</span>}
      </div>

      <div className="grid gap-4 lg:grid-cols-[1fr_380px]">
        <div className="space-y-4">
          <SectionCard title="Encabezado del informe" icon={FileText}>
            <div className="grid gap-3 sm:grid-cols-2">
              <Field label="Marca / destinatario">
                <Select
                  value={draft.brandId}
                  disabled={!editable}
                  onValueChange={applyBrand}
                  options={settings.reports.brands.map((brand) => ({ value: brand.id, label: brand.name }))}
                />
              </Field>
              <Field label="Dirigido a">
                <Input value={draft.recipientName} disabled={!editable} onChange={(event) => patch({ recipientName: event.target.value })} />
              </Field>
              <Field label="Fecha del informe">
                <Input type="date" value={draft.reportDate} disabled={!editable} onChange={(event) => patch({ reportDate: event.target.value })} />
              </Field>
              <Field label="N° Ticket / Guía">
                <Input value={draft.ticketRef} disabled={!editable} onChange={(event) => patch({ ticketRef: event.target.value })} />
              </Field>
            </div>
            <Field label="Asunto" className="mt-3">
              <Input value={draft.subject} disabled={!editable} onChange={(event) => patch({ subject: event.target.value })} />
            </Field>
            <div className="mt-3 grid gap-3 sm:grid-cols-2">
              <Field label="Cliente">
                <Input value={draft.clientName} disabled={!editable} onChange={(event) => patch({ clientName: event.target.value })} />
              </Field>
              <Field label="Documento del cliente">
                <Input value={draft.clientDoc} disabled={!editable} onChange={(event) => patch({ clientDoc: event.target.value })} />
              </Field>
              <Field label="Tipo de equipo">
                <Input value={draft.equipment.type} disabled={!editable} onChange={(event) => patchEquipment({ type: event.target.value })} />
              </Field>
              <Field label="Marca / modelo">
                <div className="grid grid-cols-2 gap-2">
                  <Input value={draft.equipment.brand} disabled={!editable} onChange={(event) => patchEquipment({ brand: event.target.value })} />
                  <Input value={draft.equipment.model} disabled={!editable} onChange={(event) => patchEquipment({ model: event.target.value })} />
                </div>
              </Field>
              <Field label="N° de serie">
                <Input value={draft.equipment.serial} disabled={!editable} onChange={(event) => patchEquipment({ serial: event.target.value })} />
              </Field>
              <Field label="Observaciones iniciales">
                <Input value={draft.equipment.initialObservations} disabled={!editable} onChange={(event) => patchEquipment({ initialObservations: event.target.value })} />
              </Field>
            </div>
          </SectionCard>

          <SectionCard title="Datos del taller para el informe" icon={FileText}>
            <div className="grid gap-3 sm:grid-cols-2">
              <Field label="De (cabecera)">
                <Input
                  value={reportCompany(draft, settings).sender}
                  disabled={!editable}
                  onChange={(event) => patchCompany({ sender: event.target.value })}
                />
              </Field>
              <Field label="Técnico / taller (pie)">
                <Input
                  value={reportCompany(draft, settings).technician}
                  disabled={!editable}
                  onChange={(event) => patchCompany({ technician: event.target.value })}
                />
              </Field>
              <Field label="Celular (pie)">
                <Input
                  value={reportCompany(draft, settings).phone}
                  disabled={!editable}
                  onChange={(event) => patchCompany({ phone: event.target.value })}
                />
              </Field>
              <Field label="Correo (pie)">
                <Input
                  value={reportCompany(draft, settings).email}
                  disabled={!editable}
                  onChange={(event) => patchCompany({ email: event.target.value })}
                />
              </Field>
            </div>
          </SectionCard>

          <SectionCard title="Motivo y hallazgos" icon={ShieldCheck}>
            <Field label="Motivo de rechazo de garantía">
              <Select
                value={draft.reasonId}
                disabled={!editable}
                onValueChange={applyReason}
                options={settings.reports.reasons.map((reason) => ({ value: reason.id, label: reason.label }))}
              />
            </Field>
            <p className="mt-2 text-[11px] text-muted">
              Al cambiar el motivo se aplica su texto base. Puedes editar todos los párrafos antes de finalizar.
            </p>
            <div className="mt-3 grid gap-3 sm:grid-cols-3">
              <Field label="Líquido libre visible">
                <Select
                  value={draft.findings.liquidVisible}
                  disabled={!editable}
                  onValueChange={(value) => patch({ findings: { ...draft.findings, liquidVisible: value as TechnicalReport['findings']['liquidVisible'] } })}
                  options={[
                    { value: 'no_evaluado', label: 'No evaluado' },
                    { value: 'no', label: 'No se observa' },
                    { value: 'si', label: 'Sí' },
                  ]}
                />
              </Field>
              <Field label="Olor">
                <Select
                  value={draft.findings.odor}
                  disabled={!editable}
                  onValueChange={(value) => patch({ findings: { ...draft.findings, odor: value as TechnicalReport['findings']['odor'] } })}
                  options={[
                    { value: 'no', label: 'No' },
                    { value: 'leve', label: 'Leve' },
                    { value: 'penetrante', label: 'Penetrante' },
                    { value: 'persistente', label: 'Persistente' },
                  ]}
                />
              </Field>
              <Field label="Oxidación verdosa">
                <Select
                  value={draft.findings.greenOxidation}
                  disabled={!editable}
                  onValueChange={(value) => patch({ findings: { ...draft.findings, greenOxidation: value as TechnicalReport['findings']['greenOxidation'] } })}
                  options={[
                    { value: 'no', label: 'No' },
                    { value: 'minima', label: 'Mínima' },
                    { value: 'moderada', label: 'Moderada' },
                    { value: 'severa', label: 'Severa' },
                  ]}
                />
              </Field>
            </div>
            <div className="mt-3 flex flex-wrap gap-3 text-[11.5px] text-muted">
              {[
                ['circularStains', 'Manchas circulares en pantalla'],
                ['lines', 'Líneas en pantalla'],
                ['imageLoss', 'Pérdida de imagen'],
              ].map(([key, label]) => (
                <label key={key} className="flex items-center gap-1.5">
                  <input
                    type="checkbox"
                    disabled={!editable}
                    checked={Boolean(draft.findings[key as keyof typeof draft.findings])}
                    onChange={(event) =>
                      patch({ findings: { ...draft.findings, [key]: event.target.checked } })
                    }
                  />
                  {label}
                </label>
              ))}
            </div>
            {findingsText && <p className="mt-3 rounded-xl bg-canvas px-3 py-2 text-[11.5px] text-muted">Hallazgos: {findingsText}.</p>}
          </SectionCard>

          <SectionCard title="Fotos de evidencia" icon={Camera}>
            <input
              ref={fileRef}
              type="file"
              accept="image/png,image/jpeg,image/webp"
              className="hidden"
              onChange={(event) => void handlePhotoFile(event.target.files?.[0])}
            />
            <div className="mb-3 flex flex-wrap gap-2">
              <Button variant="secondary" size="sm" leftIcon={Upload} onClick={() => choosePhoto('failure')} disabled={!editable}>
                {missing.failure ? 'Agregar foto de falla' : 'Cambiar foto de falla'}
              </Button>
              <Button variant="secondary" size="sm" leftIcon={Upload} onClick={() => choosePhoto('serial')} disabled={!editable}>
                {missing.serial ? 'Agregar modelo/serie' : 'Cambiar modelo/serie'}
              </Button>
              <Button
                variant="secondary"
                size="sm"
                leftIcon={ImagePlus}
                onClick={() => choosePhoto('extra')}
                disabled={!editable || (photos.length >= 6 && missing.extra)}
              >
                {missing.extra ? 'Agregar adicional' : 'Cambiar adicional'}
              </Button>
              <Button variant="secondary" size="sm" leftIcon={ImagePlus} onClick={() => choosePhoto('evidence')} disabled={!editable || photos.length >= 6}>
                Agregar evidencia
              </Button>
              <span className="ml-auto self-center text-[11px] text-faint">{photos.length} de 6 fotos</span>
            </div>
            <div className="grid gap-3 sm:grid-cols-2">
              {photos.map((photo, index) => (
                <div key={photo.id} className="rounded-2xl border border-line p-2">
                  <ReportPhotoOverlay src={photo.dataUrl} annotations={photo.annotations} />
                  <div className="mt-2 flex items-center justify-between gap-2">
                    <div className="min-w-0">
                      <p className="text-[11px] font-bold text-ink">{photoLabel(photo, photos)}</p>
                      <p className="truncate text-[10px] text-faint">
                        {index < 2 ? 'Obligatoria' : photo.role === 'extra' ? 'Adicional opcional' : 'Evidencia'}
                      </p>
                    </div>
                    <div className="flex items-center gap-1">
                      <Button variant="secondary" size="sm" leftIcon={Type} onClick={() => setAnnotating(photo)} disabled={!editable}>
                        Anotar
                      </Button>
                      <IconButton icon={Trash2} label="Quitar foto" size="sm" onClick={() => removePhoto(photo.id)} disabled={!editable} />
                    </div>
                  </div>
                </div>
              ))}
            </div>
            {(missing.failure || missing.serial || (missing.extra && missing.evidence) || photos.length < 3) && (
              <p className="mt-3 rounded-xl bg-warn-soft px-3 py-2 text-[11.5px] leading-relaxed text-warn">
                Faltan fotos obligatorias. Debes incluir la falla, el modelo/serie y al menos una foto adicional o de evidencia.
                Mínimo 3 y máximo 6 fotos.
              </p>
            )}
          </SectionCard>

          <SectionCard title="Contenido técnico" icon={FileText}>
            <Field label="I. Resumen">
              <Textarea rows={2} value={draft.summary} disabled={!editable} onChange={(event) => patch({ summary: event.target.value })} />
            </Field>
            <Field label="II. Objetivos" className="mt-3">
              <Textarea rows={3} value={draft.objectives} disabled={!editable} onChange={(event) => patch({ objectives: event.target.value })} />
            </Field>
            <Field label="III. 3.1 Antecedentes" className="mt-3" hint="Historial, reporte del cliente, suministro y referencia de garantía.">
              <div className="space-y-2">
                <Input value={draft.history} disabled={!editable} onChange={(event) => patch({ history: event.target.value })} placeholder="Historial de ingreso" />
                <Textarea rows={2} value={draft.customerReport} disabled={!editable} onChange={(event) => patch({ customerReport: event.target.value })} placeholder="Reporte del cliente y/o usuario" />
                <Input value={draft.powerSupply} disabled={!editable} onChange={(event) => patch({ powerSupply: event.target.value })} placeholder="Suministro eléctrico (ej. 220 VAC)" />
                <Input value={draft.warrantyReference} disabled={!editable} onChange={(event) => patch({ warrantyReference: event.target.value })} placeholder="Referencia de garantía" />
              </div>
            </Field>
            <Field label="III. 3.2 Inspección visual" className="mt-3">
              <Textarea rows={3} value={draft.visualInspection} disabled={!editable} onChange={(event) => patch({ visualInspection: event.target.value })} />
            </Field>
            <Field label="III. 3.3 Diagnóstico del equipo" className="mt-3">
              <Textarea rows={7} value={draft.diagnosis} disabled={!editable} onChange={(event) => patch({ diagnosis: event.target.value })} />
            </Field>
            <Field label="IV. Conclusiones y recomendaciones" className="mt-3">
              <Textarea rows={7} value={draft.conclusions} disabled={!editable} onChange={(event) => patch({ conclusions: event.target.value })} />
            </Field>
            <Field label="Recomendaciones adicionales" className="mt-3" hint="Opcional.">
              <Textarea rows={3} value={draft.recommendations} disabled={!editable} onChange={(event) => patch({ recommendations: event.target.value })} />
            </Field>
          </SectionCard>

          <SectionCard title="Firma y pie del informe" icon={ShieldCheck}>
            <div className="grid gap-3 sm:grid-cols-2">
              <Field label="Responsable de la revisión">
                <Input value={draft.responsible} disabled={!editable} onChange={(event) => patch({ responsible: event.target.value })} />
              </Field>
              <Field label="Cargo">
                <Input value={draft.responsibleRole} disabled={!editable} onChange={(event) => patch({ responsibleRole: event.target.value })} />
              </Field>
            </div>
            <Field label="Pie del taller">
              <Input value={draft.footer} disabled={!editable} onChange={(event) => patch({ footer: event.target.value })} />
            </Field>
            {draft.signatureDataUrl && (
              <img src={draft.signatureDataUrl} alt="Firma del responsable" className="mt-3 h-24 object-contain" />
            )}
            {editable && (
              <div className="mt-2">
                <SignatureCanvas
                  label="Firma del responsable de la revisión"
                  hint="Firma con el dedo o el mouse. Se incluirá en el Word y PDF."
                  height={150}
                  onChange={(dataUrl) => patch({ signatureDataUrl: dataUrl })}
                />
              </div>
            )}
            {!final && (
              <p className="mt-2 text-[11px] text-muted">
                Al finalizar se asigna el número anual y la orden EG pasa a <strong>Garantía rechazada</strong>. Después ya no se
                puede editar este informe.
              </p>
            )}
          </SectionCard>
        </div>

        <aside className="space-y-4">
          <SectionCard title="Vista rápida" icon={FileText}>
            <div className="rounded-2xl border border-line bg-white p-4 text-center text-slate-900">
              <p className="text-[11px] font-bold uppercase tracking-wider text-slate-500">Informe técnico</p>
              <p className="mt-1 font-display text-[19px] font-extrabold text-slate-900">{reportTitle(draft)}</p>
              <p className="mt-1 text-[11px] text-slate-600">{draft.recipientName}</p>
              <div className="mt-3 border-t border-slate-200 pt-3 text-left text-[11.5px] leading-relaxed text-slate-600">
                <p><strong className="text-slate-900">Cliente:</strong> {draft.clientName}</p>
                <p><strong className="text-slate-900">Equipo:</strong> {draft.equipment.brand} {draft.equipment.model}</p>
                <p><strong className="text-slate-900">Serie:</strong> {draft.equipment.serial || '—'}</p>
                <p><strong className="text-slate-900">Motivo:</strong> {draft.reasonLabel}</p>
                <p><strong className="text-slate-900">Fotos:</strong> {photos.length} / 6</p>
                <p><strong className="text-slate-900">Firma:</strong> {draft.signatureDataUrl ? 'Registrada' : 'Pendiente'}</p>
              </div>
            </div>
          </SectionCard>
          <div className="card p-3.5 text-[11.5px] leading-relaxed text-muted">
            <p className="mb-2 text-[11px] font-bold uppercase tracking-wider text-faint">Reglas del informe</p>
            <p>Las fotos 1 y 2 son obligatorias: falla y modelo/serie. La tercera es opcional y las demás sustentan humedad, oxidación, corrosión o daño físico.</p>
            <p className="mt-2">Las anotaciones se guardan como capa separada. La foto original no se altera.</p>
            <p className="mt-2">El Word es editable; el PDF es la versión final para enviar.</p>
            <p className="mt-2">El cliente firma solo el acta de entrega; el informe lleva la firma del responsable.</p>
          </div>
        </aside>
      </div>

      <Modal
        open={previewOpen}
        onClose={() => setPreviewOpen(false)}
        title="Vista previa del informe"
        description="Diseño final para PDF y Word. Los cambios del editor se reflejan al instante."
        size="full"
      >
        <div className="max-h-[80vh] overflow-auto rounded-xl bg-[#eef3f2] p-3 sm:p-5">
          <div className="svt-report">
            <div className="report" dangerouslySetInnerHTML={{ __html: previewHtml }} />
            {previewCompany && (previewCompany.logoLeft || previewCompany.logoRight) && (
              <div className="report-footer-logos">
                {previewCompany.logoLeft ? <img src={previewCompany.logoLeft} alt="Logo del taller" /> : <span />}
                {previewCompany.logoRight ? <img src={previewCompany.logoRight} alt="Sello de la marca" /> : <span />}
              </div>
            )}
          </div>
        </div>
      </Modal>

      <Modal
        open={Boolean(annotating)}
        onClose={() => setAnnotating(null)}
        title="Anotar evidencia"
        description="Círculos, flechas y texto libre. El archivo original se conserva."
        size="xl"
      >
        {annotating && (
          <ReportPhotoAnnotator
            photo={annotating}
            onCancel={() => setAnnotating(null)}
            onSave={savePhotoAnnotations}
          />
        )}
      </Modal>
    </div>
  )
}
