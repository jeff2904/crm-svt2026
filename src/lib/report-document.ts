import type { Settings, TechnicalReport, TechnicalReportPhoto } from './types'
import { reportCompany, reportFindingsSummary, reportTitle } from './technical-reports'

export interface ReportDocumentSection {
  key: string
  html: string
  forceBreak?: boolean
}

function escapeHtml(value: string): string {
  return String(value ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;')
}

function formatDocDate(value: string | undefined): string {
  if (!value) return '—'
  const dateOnly = /^(\d{4})-(\d{2})-(\d{2})$/.exec(value)
  if (dateOnly) return `${dateOnly[3]}/${dateOnly[2]}/${dateOnly[1]}`
  const date = new Date(value)
  if (Number.isNaN(date.getTime())) return value
  return new Intl.DateTimeFormat('es-PE', { day: '2-digit', month: '2-digit', year: 'numeric' }).format(date)
}

function cleanLine(line: string): string {
  return line
    .trim()
    .replace(/^[•\-*]\s*/, '')
    .replace(/^\d+\s*[.)-]\s*/, '')
    .trim()
}

function lines(value: string): string[] {
  return value
    .split('\n')
    .map(cleanLine)
    .filter(Boolean)
}

function photoCaption(photo: TechnicalReportPhoto, index: number): string {
  if (photo.role === 'failure') return 'EVIDENCIA DE LA FALLA'
  if (photo.role === 'serial') return 'MODELO Y N° DE SERIE'
  if (photo.role === 'extra') return 'EVIDENCIA ADICIONAL'
  return `Evidencia ${index + 1}`
}

function orderedEvidence(photos: TechnicalReportPhoto[]): TechnicalReportPhoto[] {
  return photos.filter((photo) => photo.role === 'evidence')
}

function photoBox(photo: TechnicalReportPhoto, src: string, caption: string): string {
  return `<div class="foto-box"><img src="${src}" alt="${escapeHtml(caption)}">${
    caption ? `<div class="foto-caption">${escapeHtml(caption)}</div>` : ''
  }</div>`
}

export function buildReportSections(
  report: TechnicalReport,
  settings: Settings,
  options: { imageMap?: Record<string, string>; pdf?: boolean } = {},
): ReportDocumentSection[] {
  const company = reportCompany(report, settings)
  const evidence = orderedEvidence(report.photos)
  const failure = report.photos.find((photo) => photo.role === 'failure')
  const serial = report.photos.find((photo) => photo.role === 'serial')
  const extra = report.photos.find((photo) => photo.role === 'extra')
  const image = (key: string, photo: TechnicalReportPhoto) => options.imageMap?.[key] || photo.dataUrl
  const gridClass = options.pdf ? 'fotos-grid pdf-flex' : 'fotos-grid'
  const findings = reportFindingsSummary(report.findings)
  const fixed = [
    failure ? { photo: failure, src: image('single-failure', failure), caption: photoCaption(failure, 0) } : null,
    serial ? { photo: serial, src: image('single-serial', serial), caption: photoCaption(serial, 0) } : null,
    extra ? { photo: extra, src: image('single-extra', extra), caption: photoCaption(extra, 0) } : null,
  ].filter(Boolean) as { photo: TechnicalReportPhoto; src: string; caption: string }[]

  const sections: ReportDocumentSection[] = [
    {
      key: 'header',
      html: `
        <div class="rep-title">${escapeHtml(reportTitle(report))}</div>
        <table class="meta-table">
          <tr><td class="lbl">Dirigido a:</td><td class="val">${escapeHtml(report.recipientName || '—')}</td></tr>
          <tr><td class="lbl">De:</td><td class="val">${escapeHtml(company.sender)}</td></tr>
          <tr><td class="lbl">Asunto:</td><td class="val">${escapeHtml(report.subject || '—')}</td></tr>
          <tr><td class="lbl">Fecha:</td><td class="val">${escapeHtml(formatDocDate(report.reportDate))}</td></tr>
          ${report.clientName ? `<tr><td class="lbl">Cliente:</td><td class="val">${escapeHtml(report.clientName)}${report.clientDoc ? ` · ${escapeHtml(report.clientDoc)}` : ''}</td></tr>` : ''}
          ${report.ticketRef ? `<tr><td class="lbl">N° Ticket/Guía:</td><td class="val">${escapeHtml(report.ticketRef)}</td></tr>` : ''}
        </table>`,
    },
    {
      key: 'resumen',
      html: `
        <h2 class="sec">I. RESUMEN:</h2>
        <div class="cuerpo"><p>${escapeHtml(report.summary || 'En el presente informe se da a conocer el diagnóstico del equipo ingresado a nuestras instalaciones o visitado a domicilio:')}</p></div>
        <table class="resumen-table">
          <tr><th>Fecha de Ingreso</th><th>Marca</th><th>Modelo</th><th>Serie</th><th>Observaciones Iniciales</th></tr>
          <tr>
            <td>${escapeHtml(formatDocDate(report.equipment.receivedAt))}</td>
            <td>${escapeHtml(report.equipment.brand || '-')}</td>
            <td>${escapeHtml(report.equipment.model || '-')}</td>
            <td>${escapeHtml(report.equipment.serial || '-')}</td>
            <td>${escapeHtml(report.equipment.initialObservations || report.customerReport || '-')}</td>
          </tr>
        </table>`,
    },
    {
      key: 'objetivos',
      html: `
        <h2 class="sec">II. OBJETIVOS:</h2>
        <div class="cuerpo"><p>${escapeHtml(report.objectives || '')}</p></div>`,
    },
    {
      key: 'antecedentes',
      html: `
        <h2 class="sec">III. DIAGNÓSTICO:</h2>
        <h3 class="subsec">3.1 Antecedentes:</h3>
        <ul class="antecedentes">
          <li><b>a. Historial de ingreso:</b> ${escapeHtml(report.history || '—')}</li>
          <li><b>b. Reporte del cliente y/o usuario:</b> ${escapeHtml(report.customerReport || '-')}</li>
          <li><b>c. Suministro eléctrico:</b> ${escapeHtml(report.powerSupply || '—')}</li>
          ${report.warrantyReference ? `<li><b>d. Referencia de garantía:</b> ${escapeHtml(report.warrantyReference)}</li>` : ''}
        </ul>`,
    },
  ]

  sections.push({
    key: 'inspeccion',
    html: `
      <h3 class="subsec">3.2 Inspección visual:</h3>
      ${report.visualInspection?.trim() ? `<div class="cuerpo"><p>${escapeHtml(report.visualInspection)}</p></div>` : ''}
      ${
        fixed.length
          ? `<div class="${gridClass}">${fixed.map((item) => photoBox(item.photo, item.src, item.caption)).join('')}</div>`
          : '<div class="empty-note">Aún no has subido fotos</div>'
      }`,
  })

  const diagnosis = lines(report.diagnosis)
  sections.push({
    key: 'diagnostico',
    html: `
      <h3 class="subsec">3.3 Diagnóstico del equipo:</h3>
      <ul class="diag-list">${diagnosis.map((line) => `<li>${escapeHtml(line)}</li>`).join('')}${
        findings ? `<li><b>Hallazgos:</b> ${escapeHtml(findings)}.</li>` : ''
      }</ul>`,
  })

  const evidencePairs: TechnicalReportPhoto[][] = []
  for (let index = 0; index < evidence.length; index += 2) evidencePairs.push(evidence.slice(index, index + 2))
  evidencePairs.forEach((pair, pairIndex) => {
    sections.push({
      key: `evidencia-${pairIndex}`,
      html: `<div class="${gridClass}">${pair
        .map((photo) => photoBox(photo, image(`evid-${evidence.indexOf(photo)}`, photo), photoCaption(photo, evidence.indexOf(photo))))
        .join('')}</div>`,
    })
  })

  const conclusionItems = lines(report.conclusions)
  const extraRecommendation = report.recommendations?.trim()
  sections.push({
    key: 'conclusiones',
    html: `
      <h2 class="sec">IV. CONCLUSIONES Y RECOMENDACIONES:</h2>
      <ol class="conclusiones">${conclusionItems.map((line) => `<li>${escapeHtml(line)}</li>`).join('')}${
        extraRecommendation ? `<li>${escapeHtml(cleanLine(extraRecommendation))}</li>` : ''
      }</ol>`,
  })

  sections.push({
    key: 'firma',
    html: `
      <div class="firma-final">
        ${report.signatureDataUrl ? `<img class="firma-img" src="${report.signatureDataUrl}" alt="Firma del responsable">` : ''}
        <div class="firma-label">Responsable de la revisión${report.responsibleRole ? ` · ${escapeHtml(report.responsibleRole)}` : ''}</div>
        <div class="firma-name">${escapeHtml(report.responsible || company.technician)}</div>
        <div class="taller">${escapeHtml(report.footer || `Taller Autorizado ${report.recipientName || ''}`)}</div>
        <div>${escapeHtml(company.technician || report.responsible || '')}</div>
        ${company.phone ? `<div>Cel: ${escapeHtml(company.phone)}</div>` : ''}
        ${company.email ? `<div>${escapeHtml(company.email)}</div>` : ''}
      </div>`,
  })

  return sections
}

export function buildReportHtml(report: TechnicalReport, settings: Settings): string {
  return buildReportSections(report, settings)
    .map((section) => section.html)
    .join('\n')
}
