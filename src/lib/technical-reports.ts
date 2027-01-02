import { db, formatFolio, SETTINGS_ID } from './db'
import { createDefaultSettings } from './settings-defaults'
import type { Order, ReportBrandTemplate, ReportFindings, ReportReasonTemplate, Settings, TechnicalReport } from './types'
import { claimCloudFolio } from './folio'
import { createIntake } from './orders'
import { nowIso, notifyDataChange, todayKey, uuid } from './utils'

function padSequence(sequence: number): string {
  return String(sequence).padStart(3, '0')
}

export function reportCompany(report: TechnicalReport, settings: Settings): TechnicalReport['company'] {
  return (
    report.company || {
      sender: `${settings.business.name || 'SERVITEC R&J'} - ST`,
      legalName: settings.business.name || 'SERVITEC R&J',
      technician: settings.business.technician || report.responsible || settings.business.name || '',
      phone: settings.business.phone || settings.business.whatsapp || '',
      email: settings.business.email || '',
      logoLeft: settings.branding.logoDataUrl || null,
      logoRight: settings.branding.sealDataUrl || null,
    }
  )
}

export function reportTitle(report: Pick<TechnicalReport, 'reportYear' | 'reportSequence' | 'reportNumber'>): string {
  if (report.reportNumber) return report.reportNumber
  if (report.reportSequence) return `INFORME ${report.reportYear} – N°${padSequence(report.reportSequence)}`
  return 'INFORME – BORRADOR'
}

export function defaultFindings(): ReportFindings {
  return {
    liquidVisible: 'no_evaluado',
    odor: 'no',
    greenOxidation: 'no',
    circularStains: false,
    lines: false,
    imageLoss: false,
  }
}

function findBrand(settings: Settings, order: Order): ReportBrandTemplate {
  const brands = settings.reports?.brands?.length ? settings.reports.brands : []
  const needle = `${order.equipment.brand} ${order.warrantyInfo?.store || ''}`.toLowerCase()
  return (
    brands.find((brand) => needle.includes(brand.name.toLowerCase()) || needle.includes(brand.addressee.toLowerCase())) ||
    brands[0] || {
      id: 'default',
      name: 'TCL PERÚ',
      addressee: 'TCL PERÚ',
      footer: 'Taller Autorizado',
      objectives: '',
    }
  )
}

function findReason(settings: Settings, reasonId?: string): ReportReasonTemplate {
  const reasons = settings.reports?.reasons?.length ? settings.reports.reasons : []
  return (
    (reasonId ? reasons.find((reason) => reason.id === reasonId) : undefined) ||
    reasons.find((reason) => reason.id === 'humedad') ||
    reasons[0] || {
      id: 'otro',
      label: 'Otro',
      subject: 'Diagnóstico de {{tipo_equipo}} – rechazo de garantía',
      diagnosis: '',
      conclusions: '',
    }
  )
}

export function fillReportTemplate(
  text: string,
  order: Order,
  settings: Settings,
  reason?: Pick<ReportReasonTemplate, 'label'>,
): string {
  const equipment = `${order.equipment.type || 'equipo'} ${order.equipment.brand || ''} ${order.equipment.model || ''}`.trim()
  const issueRaw = (order.issue || '').trim()
  const issueFirst = issueRaw.split(/(?<=[.!?])\s+/)[0]?.replace(/[.!?]+$/, '').trim() || ''
  const issuePhrase = issueFirst
    ? `la falla reportada (${issueFirst.charAt(0).toLowerCase()}${issueFirst.slice(1)})`
    : 'la falla reportada'
  const values: Record<string, string> = {
    tipo_equipo: order.equipment.type || 'equipo',
    tipo_equipo_mayus: (order.equipment.type || 'EQUIPO').toUpperCase(),
    falla_reportada: issuePhrase,
    zona_afectada: 'el interior del equipo',
    componentes_afectados: 'los componentes internos',
    posible_origen: 'el interior del equipo',
    componentes: 'los componentes internos',
    falla: issuePhrase,
    recomendacion_cliente: 'realizar la reparación fuera de garantía',
    descripcion_motivo: 'la causa técnica identificada no se encuentra relacionada con un defecto de fabricación',
    conclusion_tecnica: 'la falla no se encuentra cubierta por las condiciones de garantía del fabricante',
    equipo: equipment,
    cliente: order.client.name,
    folio: order.folio,
    marca: order.equipment.brand || '[marca]',
    modelo: order.equipment.model || '[modelo]',
    serie: order.equipment.serial || '[serie]',
    motivo: reason?.label || '[motivo]',
    referencia_garantia: settings.reports?.defaultReference || '[referencia de garantía]',
  }
  return text.replace(/\{\{(\w+)\}\}/g, (_, key: string) => values[key] ?? `[completar ${key}]`)
}

export function reportFindingsSummary(findings: ReportFindings | undefined): string {
  if (!findings) return ''
  const parts: string[] = []
  if (findings.liquidVisible === 'si') parts.push('líquido libre visible')
  if (findings.liquidVisible === 'no') parts.push('no se observa líquido libre')
  if (findings.odor === 'leve') parts.push('olor leve')
  if (findings.odor === 'penetrante') parts.push('olor penetrante')
  if (findings.odor === 'persistente') parts.push('olor penetrante persistente')
  if (findings.greenOxidation !== 'no') {
    parts.push(`oxidación verdosa ${findings.greenOxidation === 'minima' ? 'mínima' : findings.greenOxidation}`)
  }
  if (findings.circularStains) parts.push('manchas circulares')
  if (findings.lines) parts.push('líneas en pantalla')
  if (findings.imageLoss) parts.push('pérdida de imagen')
  return parts.join('; ')
}

export async function getTechnicalReport(id: string): Promise<TechnicalReport | undefined> {
  const row = await db.technicalReports.get(id)
  return row && !row.deleted ? row : undefined
}

export async function listTechnicalReports(): Promise<TechnicalReport[]> {
  const rows = await db.technicalReports.toArray()
  return rows.filter((row) => !row.deleted).sort((a, b) => b.createdAt.localeCompare(a.createdAt))
}

export async function createWarrantyReport(orderId: string, accountName?: string): Promise<TechnicalReport> {
  const order = await db.orders.get(orderId)
  if (!order || order.deleted) throw new Error('Orden no encontrada.')
  if (order.type !== 'EG') throw new Error('El informe de rechazo solo aplica a órdenes en garantía (EG).')
  if (order.status === 'entregado') throw new Error('La orden ya fue entregada.')
  if (order.technicalReportId) {
    const existing = await db.technicalReports.get(order.technicalReportId)
    if (existing && !existing.deleted) return existing
  }
  const settings = (await db.settings.get(SETTINGS_ID)) ?? createDefaultSettings()
  const brand = findBrand(settings, order)
  const reason = findReason(settings)
  const now = nowIso()
  const year = new Date().getFullYear()
  const report: TechnicalReport = {
    id: uuid(),
    orderId: order.id,
    orderFolio: order.folio,
    company: {
      sender: `${settings.business.name || 'SERVITEC R&J'} - ST`,
      legalName: settings.business.name || 'SERVITEC R&J',
      technician: settings.business.technician || accountName || settings.business.name || '',
      phone: settings.business.phone || settings.business.whatsapp || '',
      email: settings.business.email || '',
      logoLeft: settings.branding.logoDataUrl || null,
      logoRight: settings.branding.sealDataUrl || null,
    },
    reportYear: year,
    reportSequence: null,
    reportNumber: null,
    status: 'draft',
    brandId: brand.id,
    recipientName: brand.addressee,
    recipientFooter: brand.footer,
    subject: fillReportTemplate(reason.subject, order, settings, reason),
    reportDate: todayKey(),
    ticketRef: order.folio,
    clientName: order.client.name,
    clientDoc: [order.client.docType, order.client.docNumber].filter(Boolean).join(' '),
    equipment: {
      type: order.equipment.type,
      brand: order.equipment.brand,
      model: order.equipment.model,
      serial: order.equipment.serial,
      receivedAt: order.createdAt,
      initialObservations: order.issue,
    },
    summary:
      'En el presente informe se da a conocer el diagnóstico del equipo ingresado a nuestras instalaciones o visitado a domicilio:',
    objectives: brand.objectives || settings.reports?.brands?.[0]?.objectives || '',
    history: order.reentry ? 'REINGRESO' : 'PRIMERA VEZ',
    customerReport: order.issue,
    powerSupply: '',
    warrantyReference: settings.reports?.defaultReference || '',
    visualInspection: '',
    diagnosis: fillReportTemplate(reason.diagnosis, order, settings, reason),
    conclusions: fillReportTemplate(reason.conclusions, order, settings, reason),
    recommendations: '',
    reasonId: reason.id,
    reasonLabel: reason.label,
    findings: defaultFindings(),
    responsible: settings.business.technician || accountName || '',
    responsibleRole: settings.reports?.defaultResponsibleRole || 'Técnico / Administrador',
    signatureDataUrl: null,
    footer: brand.footer || settings.reports?.defaultFooter || '',
    photos: [],
    createdAt: now,
    updatedAt: now,
  }
  await db.transaction('rw', [db.technicalReports, db.orders], async () => {
    await db.technicalReports.put(report)
    await db.orders.put({ ...order, technicalReportId: report.id, updatedAt: now })
  })
  notifyDataChange()
  return report
}

export async function updateTechnicalReport(id: string, patch: Partial<TechnicalReport>): Promise<TechnicalReport> {
  const current = await db.technicalReports.get(id)
  if (!current || current.deleted) throw new Error('Informe no encontrado.')
  if (current.status === 'final') throw new Error('El informe finalizado ya no se puede editar.')
  const next: TechnicalReport = { ...current, ...patch, id: current.id, updatedAt: nowIso() }
  await db.technicalReports.put(next)
  notifyDataChange()
  return next
}

export function reportReadyError(report: TechnicalReport): string | null {
  if (!report.recipientName.trim()) return 'Indica el destinatario del informe.'
  if (!report.subject.trim()) return 'El asunto del informe no puede quedar vacío.'
  if (!report.responsible.trim()) return 'Indica el responsable de la revisión.'
  if (!report.signatureDataUrl) return 'Falta la firma del responsable de la revisión.'
  const roles = report.photos.map((photo) => photo.role)
  const evidence = report.photos.filter((photo) => photo.role === 'evidence').length
  const extra = report.photos.filter((photo) => photo.role === 'extra').length
  if (!roles.includes('failure') || !roles.includes('serial') || (extra < 1 && evidence < 1)) {
    return 'Agrega las fotos obligatorias: falla, modelo/serie y al menos una adicional o evidencia.'
  }
  if (report.photos.length < 3 || report.photos.length > 6) return 'El informe debe tener entre 3 y 6 fotos.'
  if (!report.diagnosis.trim() || !report.conclusions.trim()) return 'Completa el diagnóstico y las conclusiones.'
  return null
}

async function claimReportNumber(): Promise<{ year: number; sequence: number; number: string }> {
  const settings = (await db.settings.get(SETTINGS_ID)) ?? createDefaultSettings()
  const year = new Date().getFullYear()
  const existing = (await db.technicalReports.toArray())
    .filter((row) => !row.deleted && row.reportYear === year && row.reportSequence)
    .map((row) => row.reportSequence as number)
  const maxExisting = existing.length ? Math.max(...existing) : 0

  const claim = await claimCloudFolio(settings, 'INF', 1_200)
  if (claim) {
    const parts = claim.folio.split('-')
    const claimYear = Number(parts[parts.length - 2]) || year
    const claimSeq = Number(parts[parts.length - 1]) || maxExisting + 1
    const counter = {
      ...settings.counters.INF,
      year: claimYear,
      next: Math.max(settings.counters.INF?.next || 1, claim.next || claimSeq + 1),
    }
    await db.settings.put({
      ...settings,
      counters: { ...settings.counters, INF: counter },
      updatedAt: nowIso(),
    })
    return {
      year: claimYear,
      sequence: Math.max(claimSeq, maxExisting + 1),
      number: `INFORME ${claimYear} – N°${padSequence(Math.max(claimSeq, maxExisting + 1))}`,
    }
  }

  const counter = { ...(settings.counters.INF || { prefix: 'INFORME', year, next: 1, padding: 3 }) }
  if (counter.year < year) {
    counter.year = year
    counter.next = 1
  }
  const sequence = Math.max(1, counter.next || 1, maxExisting + 1)
  counter.next = sequence + 1
  await db.settings.put({ ...settings, counters: { ...settings.counters, INF: counter }, updatedAt: nowIso() })
  return { year, sequence, number: `INFORME ${year} – N°${padSequence(sequence)}` }
}

export async function finalizeTechnicalReport(id: string, finalizedBy?: string): Promise<TechnicalReport> {
  const report = await db.technicalReports.get(id)
  if (!report || report.deleted) throw new Error('Informe no encontrado.')
  if (report.status === 'final') return report
  const error = reportReadyError(report)
  if (error) throw new Error(error)
  const order = await db.orders.get(report.orderId)
  if (!order) throw new Error('Orden asociada no encontrada.')
  if (order.type !== 'EG') throw new Error('El informe solo aplica a órdenes EG.')

  const number = report.reportNumber
    ? { year: report.reportYear, sequence: report.reportSequence || 0, number: report.reportNumber }
    : await claimReportNumber()
  const now = nowIso()
  const finalReport: TechnicalReport = {
    ...report,
    status: 'final',
    reportYear: number.year,
    reportSequence: number.sequence,
    reportNumber: number.number,
    finalizedAt: now,
    finalizedBy: finalizedBy?.trim() || undefined,
    updatedAt: now,
  }

  const closedStatus = order.status === 'entregado' ? 'entregado' : 'garantia_rechazada'
  const nextOrder: Order = {
    ...order,
    status: closedStatus,
    statusSince: order.status === closedStatus ? order.statusSince : now,
    closedAt: order.closedAt ?? now,
    warrantyResult: 'rejected',
    warrantyRejectedAt: order.warrantyRejectedAt ?? now,
    warrantyRejectionReason: report.reasonLabel,
    warrantyRejectedBy: finalizedBy?.trim() || undefined,
    technicalReportId: report.id,
    statusHistory:
      order.status === closedStatus
        ? order.statusHistory
        : [...order.statusHistory, { status: closedStatus, at: now, note: `Garantía rechazada: ${report.reasonLabel}` }],
    updatedAt: now,
  }

  await db.transaction('rw', [db.technicalReports, db.orders], async () => {
    await db.technicalReports.put(finalReport)
    await db.orders.put(nextOrder)
  })
  notifyDataChange()
  return finalReport
}

export async function createLinkedFgOrder(orderId: string, accountName?: string): Promise<Order> {
  const original = await db.orders.get(orderId)
  if (!original || original.deleted) throw new Error('Orden no encontrada.')
  if (original.type !== 'EG') throw new Error('La orden de origen debe ser EG.')
  if (original.warrantyResult !== 'rejected' && original.status !== 'garantia_rechazada') {
    throw new Error('Primero finaliza el rechazo de garantía.')
  }
  if (original.linkedFgOrderId) {
    const existing = await db.orders.get(original.linkedFgOrderId)
    if (existing && !existing.deleted) return existing
  }
  const report = original.technicalReportId ? await db.technicalReports.get(original.technicalReportId) : undefined
  if (!report || report.status !== 'final') throw new Error('El informe técnico debe estar finalizado.')
  const settings = (await db.settings.get(SETTINGS_ID)) ?? createDefaultSettings()
  const claim = await claimCloudFolio(settings, 'FG')
  const result = await createIntake(
    {
      client: {
        id: original.clientId,
        docType: original.client.docType,
        docNumber: original.client.docNumber,
        name: original.client.name,
        phone: original.client.phone,
        email: '',
        address: original.client.address,
        city: original.client.city,
      },
      equipment: {
        id: original.equipmentId,
        code: original.equipmentCode,
        type: original.equipment.type,
        brand: original.equipment.brand,
        model: original.equipment.model,
        serial: original.equipment.serial,
        notes: '',
      },
      serviceType: 'FG',
      issue: original.issue,
      accessories: [],
      observations: '',
      checklist: { scratches: false, dents: false, screenDamaged: false, missingScrews: false, photoIncluded: false },
      photos: [],
      warrantyInfo: null,
      diagnosis: {
        fee: settings.pricing.diagnosticFee,
        chargedAtIntake: false,
        paidAtIntake: 0,
        paymentMethod: 'efectivo',
        notes: '',
      },
      reentry: true,
      clientSignatureUrl: null,
      acceptedTerms: true,
      notes: '',
    },
    claim ? { order: claim } : undefined,
  )
  const now = nowIso()
  await db.transaction('rw', [db.orders], async () => {
    await db.orders.put({
      ...result.order,
      originOrderId: original.id,
      originFolio: original.folio,
      originReportId: report.id,
      updatedAt: now,
    })
    await db.orders.put({
      ...original,
      linkedFgOrderId: result.order.id,
      updatedAt: now,
    })
  })
  notifyDataChange()
  return { ...result.order, originOrderId: original.id, originFolio: original.folio, originReportId: report.id }
}

export async function ensureReportTemplate(settings: Settings, reasonId: string): Promise<ReportReasonTemplate> {
  return findReason(settings, reasonId)
}
