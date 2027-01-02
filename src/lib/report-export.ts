import {
  AlignmentType,
  BorderStyle,
  Document,
  Footer,
  ImageRun,
  Packer,
  Paragraph,
  Table,
  TableCell,
  TableRow,
  TextRun,
  VerticalAlign,
  WidthType,
} from 'docx'
import type { ReportAnnotation, Settings, TechnicalReport, TechnicalReportPhoto } from './types'
import { buildReportSections } from './report-document'
import { reportCompany, reportFindingsSummary, reportTitle } from './technical-reports'

function loadImage(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const image = new Image()
    image.onload = () => resolve(image)
    image.onerror = () => reject(new Error('No se pudo cargar una imagen del informe.'))
    image.src = src
  })
}

function drawArrow(ctx: CanvasRenderingContext2D, annotation: ReportAnnotation, width: number, height: number) {
  const x1 = annotation.x * width
  const y1 = annotation.y * height
  const x2 = (annotation.x2 ?? annotation.x) * width
  const y2 = (annotation.y2 ?? annotation.y) * height
  const draw = (color: string, lineWidth: number) => {
    ctx.strokeStyle = color
    ctx.fillStyle = color
    ctx.lineWidth = lineWidth
    ctx.beginPath()
    ctx.moveTo(x1, y1)
    ctx.lineTo(x2, y2)
    ctx.stroke()
    const angle = Math.atan2(y2 - y1, x2 - x1)
    const size = Math.max(12, width * 0.025)
    ctx.beginPath()
    ctx.moveTo(x2, y2)
    ctx.lineTo(x2 - size * Math.cos(angle - Math.PI / 6), y2 - size * Math.sin(angle - Math.PI / 6))
    ctx.lineTo(x2 - size * Math.cos(angle + Math.PI / 6), y2 - size * Math.sin(angle + Math.PI / 6))
    ctx.closePath()
    ctx.fill()
  }
  draw('rgba(0,0,0,0.85)', Math.max(6, width * 0.01))
  draw(annotation.color || '#ffd400', Math.max(3, width * 0.005))
}

export async function flattenReportPhoto(photo: TechnicalReportPhoto): Promise<string> {
  if (!photo.annotations?.length) return photo.dataUrl
  const image = await loadImage(photo.dataUrl)
  const canvas = document.createElement('canvas')
  canvas.width = image.naturalWidth || 1200
  canvas.height = image.naturalHeight || 900
  const ctx = canvas.getContext('2d')
  if (!ctx) return photo.dataUrl
  ctx.fillStyle = '#ffffff'
  ctx.fillRect(0, 0, canvas.width, canvas.height)
  ctx.drawImage(image, 0, 0, canvas.width, canvas.height)

  for (const annotation of photo.annotations) {
    if (annotation.type === 'arrow') {
      drawArrow(ctx, annotation, canvas.width, canvas.height)
      continue
    }
    if (annotation.type === 'circle') {
      const x = annotation.x * canvas.width
      const y = annotation.y * canvas.height
      const rx = (annotation.r ?? 0.1) * canvas.width
      const ry = (annotation.r ?? 0.1) * canvas.width
      ctx.beginPath()
      ctx.ellipse(x, y, rx, ry, 0, 0, Math.PI * 2)
      ctx.strokeStyle = 'rgba(0,0,0,0.85)'
      ctx.lineWidth = Math.max(6, canvas.width * 0.012)
      ctx.stroke()
      ctx.beginPath()
      ctx.ellipse(x, y, rx, ry, 0, 0, Math.PI * 2)
      ctx.strokeStyle = annotation.color || '#ffd400'
      ctx.lineWidth = Math.max(3, canvas.width * 0.006)
      ctx.stroke()
      continue
    }
    if (annotation.type === 'text') {
      const text = annotation.text?.trim()
      if (!text) continue
      const fontSize = Math.max(16, (annotation.fontSize || 0.045) * canvas.width)
      const x = annotation.x * canvas.width
      const y = annotation.y * canvas.height
      ctx.font = `700 ${fontSize}px Arial, sans-serif`
      ctx.lineJoin = 'round'
      ctx.strokeStyle = 'rgba(0,0,0,0.88)'
      ctx.lineWidth = Math.max(4, fontSize * 0.14)
      ctx.strokeText(text, x, y)
      ctx.fillStyle = annotation.color || '#ffd400'
      ctx.fillText(text, x, y)
    }
  }
  return canvas.toDataURL('image/jpeg', 0.92)
}

export function photoLabel(photo: TechnicalReportPhoto, photos: TechnicalReportPhoto[]): string {
  if (photo.role === 'failure') return 'EVIDENCIA DE LA FALLA'
  if (photo.role === 'serial') return 'MODELO Y N° DE SERIE'
  if (photo.role === 'extra') return 'EVIDENCIA ADICIONAL'
  const evidence = photos.filter((item) => item.role === 'evidence')
  return `Evidencia ${Math.max(1, evidence.findIndex((item) => item.id === photo.id) + 1)}`
}

function orderedPhotos(report: TechnicalReport): TechnicalReportPhoto[] {
  const failure = report.photos.filter((photo) => photo.role === 'failure')
  const serial = report.photos.filter((photo) => photo.role === 'serial')
  const extra = report.photos.filter((photo) => photo.role === 'extra')
  const evidence = report.photos.filter((photo) => photo.role === 'evidence')
  return [...failure, ...serial, ...extra, ...evidence]
}

function cropDataUrlToRatio(dataUrl: string, ratio: number, outHeight = 600): Promise<string> {
  return new Promise((resolve) => {
    const image = new Image()
    image.onload = () => {
      const outWidth = Math.round(outHeight * ratio)
      const sourceRatio = image.width / image.height
      let sx = 0
      let sy = 0
      let sw = image.width
      let sh = image.height
      if (sourceRatio > ratio) {
        sh = image.height
        sw = sh * ratio
        sx = (image.width - sw) / 2
      } else {
        sw = image.width
        sh = sw / ratio
        sy = (image.height - sh) / 2
      }
      const canvas = document.createElement('canvas')
      canvas.width = outWidth
      canvas.height = outHeight
      const ctx = canvas.getContext('2d')
      if (!ctx) {
        resolve(dataUrl)
        return
      }
      ctx.drawImage(image, sx, sy, sw, sh, 0, 0, outWidth, outHeight)
      try {
        resolve(canvas.toDataURL('image/jpeg', 0.78))
      } catch {
        resolve(dataUrl)
      }
    }
    image.onerror = () => resolve(dataUrl)
    image.src = dataUrl
  })
}

function screenRatioForRow(count: number): number {
  const REF_WIDTH = 660
  const REF_GAP = 18
  const REF_HEIGHT = 280
  const colW = count <= 1 ? REF_WIDTH : (REF_WIDTH - REF_GAP * (count - 1)) / count
  return colW / REF_HEIGHT
}

async function buildImageMap(report: TechnicalReport): Promise<Record<string, string>> {
  const imageMap: Record<string, string> = {}
  const failure = report.photos.find((photo) => photo.role === 'failure')
  const serial = report.photos.find((photo) => photo.role === 'serial')
  const extra = report.photos.find((photo) => photo.role === 'extra')
  const fixed = [failure, serial, extra].filter(Boolean) as TechnicalReportPhoto[]
  if (fixed.length) {
    const ratio = screenRatioForRow(fixed.length)
    for (const photo of fixed) {
      imageMap[`single-${photo.role}`] = await cropDataUrlToRatio(await flattenReportPhoto(photo), ratio)
    }
  }
  const evidence = report.photos.filter((photo) => photo.role === 'evidence')
  for (let index = 0; index < evidence.length; index += 2) {
    const pair = evidence.slice(index, index + 2)
    const ratio = screenRatioForRow(pair.length)
    for (const photo of pair) {
      imageMap[`evid-${evidence.indexOf(photo)}`] = await cropDataUrlToRatio(await flattenReportPhoto(photo), ratio)
    }
  }
  return imageMap
}

function dataUrlToBytes(dataUrl: string): Uint8Array {
  const base64 = dataUrl.split(',')[1] || ''
  const binary = atob(base64)
  const bytes = new Uint8Array(binary.length)
  for (let index = 0; index < binary.length; index += 1) bytes[index] = binary.charCodeAt(index)
  return bytes
}

function imageType(dataUrl: string): 'jpg' | 'png' {
  return /^data:image\/jpe?g/i.test(dataUrl) ? 'jpg' : 'png'
}

async function imageDims(dataUrl: string): Promise<{ width: number; height: number }> {
  const image = await loadImage(dataUrl)
  return { width: image.naturalWidth || 4, height: image.naturalHeight || 3 }
}

function fitBox(natural: { width: number; height: number }, maxW: number, maxH: number) {
  const ratio = natural.width / natural.height
  let width = maxW
  let height = maxW / ratio
  if (height > maxH) {
    height = maxH
    width = maxH * ratio
  }
  return { width, height }
}

function dataUrlImage(dataUrl: string, width: number, height: number, altText: string): ImageRun {
  return new ImageRun({
    type: imageType(dataUrl),
    data: dataUrlToBytes(dataUrl),
    transformation: { width, height },
    altText: { title: altText, description: altText, name: altText },
  })
}

async function wordPhotoTable(dataUrls: string[], captions: string[]): Promise<Table> {
  const rows: TableRow[] = []
  for (let index = 0; index < dataUrls.length; index += 2) {
    const cells: TableCell[] = []
    for (const offset of [0, 1]) {
      const dataUrl = dataUrls[index + offset]
      if (!dataUrl) {
        cells.push(new TableCell({ children: [new Paragraph(' ')] }))
        continue
      }
      const dims = await imageDims(dataUrl)
      const width = 330
      const height = Math.min(300, Math.max(80, (dims.height / Math.max(1, dims.width)) * width))
      cells.push(
        new TableCell({
          width: { size: 50, type: WidthType.PERCENTAGE },
          verticalAlign: VerticalAlign.CENTER,
          children: [
            new Paragraph({
              alignment: AlignmentType.CENTER,
              spacing: { after: 40 },
              children: [dataUrlImage(dataUrl, width, height, captions[index + offset] || 'Evidencia')],
            }),
            new Paragraph({
              alignment: AlignmentType.CENTER,
              spacing: { after: 140 },
              children: [new TextRun({ text: captions[index + offset] || '', bold: true, size: 21 })],
            }),
          ],
        }),
      )
    }
    rows.push(new TableRow({ children: cells }))
  }
  return new Table({ width: { size: 100, type: WidthType.PERCENTAGE }, rows })
}

function border() {
  return {
    top: { style: BorderStyle.SINGLE, size: 4, color: '999999' },
    bottom: { style: BorderStyle.SINGLE, size: 4, color: '999999' },
    left: { style: BorderStyle.SINGLE, size: 4, color: '999999' },
    right: { style: BorderStyle.SINGLE, size: 4, color: '999999' },
    insideHorizontal: { style: BorderStyle.SINGLE, size: 4, color: '999999' },
    insideVertical: { style: BorderStyle.SINGLE, size: 4, color: '999999' },
  }
}

function wordMetaTable(report: TechnicalReport, settings: Settings): Table {
  const company = reportCompany(report, settings)
  const rows: [string, string][] = [
    ['Dirigido a:', report.recipientName || '—'],
    ['De:', company.sender],
    ['Asunto:', report.subject || '—'],
    ['Fecha:', formatDocDate(report.reportDate)],
    ['Cliente:', report.clientDoc ? `${report.clientName} · ${report.clientDoc}` : report.clientName || '—'],
    ['N° Ticket/Guía:', report.ticketRef || '—'],
  ]
  return new Table({
    width: { size: 100, type: WidthType.PERCENTAGE },
    borders: border(),
    rows: rows.map(
      ([label, value]) =>
        new TableRow({
          children: [
            new TableCell({
              width: { size: 20, type: WidthType.PERCENTAGE },
              shading: { fill: 'FAFAFA' },
              children: [
                new Paragraph({
                  alignment: AlignmentType.RIGHT,
                  children: [new TextRun({ text: label, italics: true, size: 24 })],
                }),
              ],
            }),
            new TableCell({
              width: { size: 80, type: WidthType.PERCENTAGE },
              children: [new Paragraph({ children: [new TextRun({ text: value, bold: true, size: 24 })] })],
            }),
          ],
        }),
    ),
  })
}

function wordEquipmentTable(report: TechnicalReport): Table {
  const widths = [17, 12, 16, 19, 36]
  return new Table({
    width: { size: 100, type: WidthType.PERCENTAGE },
    borders: border(),
    rows: [
      new TableRow({
        tableHeader: true,
        children: ['Fecha de Ingreso', 'Marca', 'Modelo', 'Serie', 'Observaciones Iniciales'].map(
          (header, index) =>
            new TableCell({
              width: { size: widths[index], type: WidthType.PERCENTAGE },
              shading: { fill: 'EEF3F2' },
              children: [new Paragraph({ children: [new TextRun({ text: header, bold: true, size: 21 })] })],
            }),
        ),
      }),
      new TableRow({
        children: [
          formatDocDate(report.equipment.receivedAt),
          report.equipment.brand || '-',
          report.equipment.model || '-',
          report.equipment.serial || '-',
          report.equipment.initialObservations || report.customerReport || '-',
        ].map((value, index) =>
          new TableCell({
            width: { size: widths[index], type: WidthType.PERCENTAGE },
            verticalAlign: VerticalAlign.TOP,
            children: [new Paragraph({ children: [new TextRun({ text: value || '-', size: 23 })] })],
          }),
        ),
      }),
    ],
  })
}

function formatDocDate(value: string | undefined): string {
  if (!value) return '—'
  const dateOnly = /^(\d{4})-(\d{2})-(\d{2})$/.exec(value)
  if (dateOnly) return `${dateOnly[3]}/${dateOnly[2]}/${dateOnly[1]}`
  const date = new Date(value)
  if (Number.isNaN(date.getTime())) return value
  return new Intl.DateTimeFormat('es-PE', { day: '2-digit', month: '2-digit', year: 'numeric' }).format(date)
}

function cleanLines(value: string): string[] {
  return value
    .split('\n')
    .map((line) => line.trim().replace(/^[•\-*]\s*/, '').replace(/^\d+\s*[.)-]\s*/, '').trim())
    .filter(Boolean)
}

function docTitle(report: TechnicalReport): Paragraph {
  return new Paragraph({
    alignment: AlignmentType.CENTER,
    spacing: { after: 200 },
    children: [new TextRun({ text: reportTitle(report), bold: true, size: 32 })],
  })
}

function docSection(text: string): Paragraph {
  return new Paragraph({
    spacing: { before: 220, after: 60 },
    children: [new TextRun({ text, bold: true, size: 27 })],
  })
}

function docSubsection(text: string, pageBreakBefore = false): Paragraph {
  return new Paragraph({
    pageBreakBefore,
    spacing: { before: 140, after: 50 },
    children: [new TextRun({ text, bold: true, size: 25 })],
  })
}

function docParagraphs(value: string, size = 25): Paragraph[] {
  const lines = value
    .split('\n')
    .map((line) => line.trim())
    .filter(Boolean)
  return (lines.length ? lines : ['']).map(
    (line) => new Paragraph({ spacing: { after: 60 }, children: [new TextRun({ text: line, size })] }),
  )
}

function docBullets(value: string): Paragraph[] {
  return cleanLines(value).map(
    (line) =>
      new Paragraph({
        spacing: { after: 40 },
        indent: { left: 280, hanging: 180 },
        children: [new TextRun({ text: `• ${line}`, size: 25 })],
      }),
  )
}

function docConclusions(value: string): Paragraph[] {
  const lines = cleanLines(value)
  return (lines.length ? lines : ['']).map(
    (line, index) =>
      new Paragraph({
        spacing: { after: 60 },
        indent: { left: 300, hanging: 200 },
        children: [new TextRun({ text: `${index + 1}. ${line}`, size: 25 })],
      }),
  )
}

async function wordLogosFooter(report: TechnicalReport, settings: Settings): Promise<Footer> {
  const company = reportCompany(report, settings)
  const cells: TableCell[] = []
  for (const dataUrl of [company.logoLeft, company.logoRight]) {
    if (!dataUrl) {
      cells.push(new TableCell({ width: { size: 20, type: WidthType.PERCENTAGE }, children: [new Paragraph(' ')] }))
      continue
    }
    const dims = await imageDims(dataUrl)
    const box = fitBox(dims, 120, 50)
    cells.push(
      new TableCell({
        width: { size: 20, type: WidthType.PERCENTAGE },
        verticalAlign: VerticalAlign.BOTTOM,
        children: [
          new Paragraph({
            alignment: cells.length === 0 ? AlignmentType.LEFT : AlignmentType.RIGHT,
            children: [dataUrlImage(dataUrl, box.width, box.height, 'Logo del taller')],
          }),
        ],
      }),
    )
  }
  const center = new TableCell({
    width: { size: 60, type: WidthType.PERCENTAGE },
    verticalAlign: VerticalAlign.CENTER,
    children: [
      new Paragraph({
        alignment: AlignmentType.CENTER,
        children: [
          new TextRun({
            text: `${report.recipientFooter || `Taller Autorizado ${report.recipientName}`} · SERVITEC R&J`,
            size: 14,
            color: '666666',
          }),
        ],
      }),
    ],
  })
  cells.splice(1, 0, center)
  return new Footer({
    children: [
      new Table({
        width: { size: 100, type: WidthType.PERCENTAGE },
        rows: [new TableRow({ children: cells })],
      }),
    ],
  })
}

export async function buildReportDocx(report: TechnicalReport, settings: Settings): Promise<Blob> {
  const company = reportCompany(report, settings)
  const imageMap = await buildImageMap(report)
  let embeddedFont: Uint8Array | null = null
  try {
    const response = await fetch(`${import.meta.env.BASE_URL}fonts/InterVariable.ttf`)
    if (response.ok) embeddedFont = new Uint8Array(await response.arrayBuffer())
  } catch {
    // Si la fuente no está disponible, Word usará la sustitución instalada.
  }
  const photos = orderedPhotos(report)
  const fixed = photos.filter((photo) => photo.role === 'failure' || photo.role === 'serial' || photo.role === 'extra')
  const evidence = photos.filter((photo) => photo.role === 'evidence')
  const fixedData = fixed.map((photo) => imageMap[`single-${photo.role}`]).filter(Boolean)
  const fixedCaptions = fixed.map((photo) => photoLabel(photo, photos))
  const evidenceData = evidence.map((photo) => imageMap[`evid-${evidence.indexOf(photo)}`]).filter(Boolean)
  const evidenceCaptions = evidence.map((photo, index) => `Evidencia ${index + 1}`)

  const children: any[] = [
    docTitle(report),
    wordMetaTable(report, settings),
    docSection('I. RESUMEN:'),
    ...docParagraphs(report.summary || 'En el presente informe se da a conocer el diagnóstico del equipo ingresado a nuestras instalaciones o visitado a domicilio:'),
    wordEquipmentTable(report),
    docSection('II. OBJETIVOS:'),
    ...docParagraphs(report.objectives || ''),
    docSection('III. DIAGNÓSTICO:'),
    docSubsection('3.1 Antecedentes:'),
    ...docBullets(
      [
        `a. Historial de ingreso: ${report.history || '—'}`,
        `b. Reporte del cliente y/o usuario: ${report.customerReport || '-'}`,
        `c. Suministro eléctrico: ${report.powerSupply || '—'}`,
        ...(report.warrantyReference ? [`d. Referencia de garantía: ${report.warrantyReference}`] : []),
      ].join('\n'),
    ),
    docSubsection('3.2 Inspección visual:'),
  ]
  if (report.visualInspection?.trim()) children.push(...docParagraphs(report.visualInspection))
  if (fixedData.length) children.push(await wordPhotoTable(fixedData, fixedCaptions))
  else children.push(new Paragraph({ children: [new TextRun({ text: 'Aún no has subido fotos', color: '999999', size: 23 })] }))
  const findings = reportFindingsSummary(report.findings)

  children.push(docSubsection('3.3 Diagnóstico del equipo:'))
  children.push(...docBullets(report.diagnosis))
  if (findings) children.push(...docBullets(`Hallazgos: ${findings}.`))
  if (evidenceData.length) children.push(await wordPhotoTable(evidenceData, evidenceCaptions))

  children.push(docSection('IV. CONCLUSIONES Y RECOMENDACIONES:'))
  children.push(...docConclusions(report.conclusions))
  if (report.recommendations?.trim()) children.push(...docParagraphs(report.recommendations))

  if (report.signatureDataUrl) {
    const dims = await imageDims(report.signatureDataUrl)
    const box = fitBox(dims, 180, 80)
    children.push(
      new Paragraph({
        spacing: { before: 260, after: 40 },
        alignment: AlignmentType.LEFT,
        children: [dataUrlImage(report.signatureDataUrl, box.width, box.height, 'Firma del responsable')],
      }),
    )
  }
  children.push(
    new Paragraph({
      alignment: AlignmentType.CENTER,
      spacing: { after: 40 },
      children: [new TextRun({ text: `Responsable de la revisión${report.responsibleRole ? ` · ${report.responsibleRole}` : ''}`, size: 20, color: '555555' })],
    }),
    new Paragraph({
      alignment: AlignmentType.CENTER,
      spacing: { after: 180 },
      children: [new TextRun({ text: report.responsible || company.technician, bold: true, size: 24 })],
    }),
    new Paragraph({
      alignment: AlignmentType.CENTER,
      spacing: { before: 180, after: 20 },
      children: [new TextRun({ text: report.footer || `Taller Autorizado ${report.recipientName || ''}`, bold: true, size: 25 })],
    }),
    new Paragraph({
      alignment: AlignmentType.CENTER,
      spacing: { after: 20 },
      children: [new TextRun({ text: company.technician || report.responsible || '', size: 24 })],
    }),
    ...(company.phone
      ? [new Paragraph({ alignment: AlignmentType.CENTER, spacing: { after: 20 }, children: [new TextRun({ text: `Cel: ${company.phone}`, size: 24 })] })]
      : []),
    ...(company.email
      ? [new Paragraph({ alignment: AlignmentType.CENTER, spacing: { after: 20 }, children: [new TextRun({ text: company.email, size: 24 })] })]
      : []),
  )

  const document = new Document({
    creator: 'SERVITEC R&J',
    title: reportTitle(report),
    description: 'Informe técnico de rechazo de garantía',
    styles: {
      default: {
        document: { run: { font: 'Inter', size: 25 } },
      },
    },
    ...(embeddedFont
      ? {
          embedFonts: true,
          fonts: [
            {
              name: 'Inter',
              data: embeddedFont as unknown as Buffer,
              bold: embeddedFont as unknown as Buffer,
            },
          ],
        }
      : {}),
    sections: [
      {
        properties: {
          page: { size: { width: 11906, height: 16838 }, margin: { top: 567, right: 567, bottom: 567, left: 567 } },
        },
        footers: { default: await wordLogosFooter(report, settings) },
        children,
      },
    ],
  })
  return Packer.toBlob(document)
}

function waitForImages(container: HTMLElement): Promise<void> {
  const images = Array.from(container.querySelectorAll('img')) as HTMLImageElement[]
  return Promise.all(
    images.map(
      (image) =>
        new Promise<void>((resolve) => {
          if (image.complete) {
            resolve()
            return
          }
          image.onload = () => resolve()
          image.onerror = () => resolve()
        }),
    ),
  ).then(() => undefined)
}

export async function buildReportPdf(report: TechnicalReport, settings: Settings): Promise<Blob> {
  const [{ jsPDF }, html2canvasModule] = await Promise.all([import('jspdf'), import('html2canvas')])
  const html2canvas = html2canvasModule.default || html2canvasModule
  const imageMap = await buildImageMap(report)
  const sections = buildReportSections(report, settings, { imageMap, pdf: true })
  const company = reportCompany(report, settings)
  const logos = { left: company.logoLeft, right: company.logoRight }
  const pdf = new jsPDF({ orientation: 'p', unit: 'mm', format: 'a4', compress: true })
  const marginMM = 10
  const contentWidthMM = 190
  const pageWidthMM = 210
  const pageHeightMM = 297
  const hasLogos = Boolean(logos.left || logos.right)
  const maxY = pageHeightMM - marginMM
  const gapMM = 4
  const stage = document.createElement('div')
  stage.style.position = 'fixed'
  stage.style.left = '-9999px'
  stage.style.top = '0'
  stage.style.width = '660px'
  stage.style.background = '#ffffff'
  stage.style.fontFamily = "'Inter Variable', 'Inter', 'Helvetica Neue', Helvetica, Arial, sans-serif"
  stage.style.padding = '0'
  document.body.appendChild(stage)

  try {
    if (document.fonts?.ready) await document.fonts.ready
    let y = marginMM
    let firstOnPage = true
    for (const section of sections) {
      stage.innerHTML = `<div class="svt-report"><div class="cuerpo" style="width:660px;">${section.html}</div></div>`
      await waitForImages(stage)
      const canvas = await html2canvas(stage, { scale: 1.5, useCORS: true, backgroundColor: '#ffffff' })
      const imgData = canvas.toDataURL('image/jpeg', 0.72)
      const imgHeightMM = canvas.height * (contentWidthMM / canvas.width)
      const mustBreak = Boolean(section.forceBreak) && !firstOnPage
      const noFit = !firstOnPage && y + imgHeightMM > maxY
      if (mustBreak || noFit) {
        pdf.addPage()
        y = marginMM
        firstOnPage = true
      }
      pdf.addImage(imgData, 'JPEG', marginMM, y, contentWidthMM, imgHeightMM, undefined, 'FAST')
      y += imgHeightMM + gapMM
      firstOnPage = false
    }

    if (hasLogos) {
      const leftBox = logos.left ? fitBox(await imageDims(logos.left), 34, 13) : null
      const rightBox = logos.right ? fitBox(await imageDims(logos.right), 34, 13) : null
      const totalPages = (pdf.internal as unknown as { getNumberOfPages: () => number }).getNumberOfPages()
      for (let page = 1; page <= totalPages; page += 1) {
        pdf.setPage(page)
        const footerY = pageHeightMM - marginMM
        if (logos.left && leftBox) {
          pdf.addImage(logos.left, imageType(logos.left).toUpperCase(), marginMM, footerY - leftBox.height, leftBox.width, leftBox.height, 'logoLeft', 'FAST')
        }
        if (logos.right && rightBox) {
          pdf.addImage(
            logos.right,
            imageType(logos.right).toUpperCase(),
            pageWidthMM - marginMM - rightBox.width,
            footerY - rightBox.height,
            rightBox.width,
            rightBox.height,
            'logoRight',
            'FAST',
          )
        }
      }
    }
  } finally {
    stage.remove()
  }
  return pdf.output('blob') as Blob
}

export function reportFileName(report: TechnicalReport, extension: 'pdf' | 'docx'): string {
  const title = report.reportNumber || reportTitle(report)
  const safe = title.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '')
  return `${safe || 'informe-tecnico'}.${extension}`
}
