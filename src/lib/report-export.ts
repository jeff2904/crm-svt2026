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
import type { ReportAnnotation, TechnicalReport, TechnicalReportPhoto } from './types'
import { reportFindingsSummary, reportTitle } from './technical-reports'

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
      const ry = (annotation.r ?? 0.1) * canvas.height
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
  if (photo.role === 'failure') return 'Evidencia de la falla'
  if (photo.role === 'serial') return 'Modelo y N° de serie'
  const evidence = photos.filter((item) => item.role === 'evidence')
  return `Evidencia ${Math.max(1, evidence.findIndex((item) => item.id === photo.id) + 1)}`
}

function orderedPhotos(report: TechnicalReport): TechnicalReportPhoto[] {
  const failure = report.photos.filter((photo) => photo.role === 'failure')
  const serial = report.photos.filter((photo) => photo.role === 'serial')
  const evidence = report.photos.filter((photo) => photo.role === 'evidence')
  return [...failure, ...serial, ...evidence]
}

function dataUrlToBytes(dataUrl: string): Uint8Array {
  const base64 = dataUrl.split(',')[1] || ''
  const binary = atob(base64)
  const bytes = new Uint8Array(binary.length)
  for (let index = 0; index < binary.length; index += 1) bytes[index] = binary.charCodeAt(index)
  return bytes
}

function dataUrlImage(dataUrl: string, width: number, height: number, altText: string): ImageRun {
  const isJpeg = /^data:image\/jpe?g/i.test(dataUrl)
  return new ImageRun({
    type: isJpeg ? 'jpg' : 'png',
    data: dataUrlToBytes(dataUrl),
    transformation: { width, height },
    altText: { title: altText, description: altText, name: altText },
  })
}

async function imageSize(dataUrl: string): Promise<{ width: number; height: number }> {
  const image = await loadImage(dataUrl)
  return { width: image.naturalWidth || 4, height: image.naturalHeight || 3 }
}

function wordLines(text: string): Paragraph[] {
  const lines = text.split('\n').map((line) => line.trim()).filter(Boolean)
  if (!lines.length) return [new Paragraph(' ')]
  return lines.map(
    (line, index) =>
      new Paragraph({
        children: [new TextRun({ text: line, size: 20 })],
        spacing: { after: index === lines.length - 1 ? 120 : 40 },
      }),
  )
}

function wordHeaderTable(report: TechnicalReport): Table {
  const rows: [string, string][] = [
    ['Dirigido a', report.recipientName],
    ['De', 'SERVITEC R&J - ST'],
    ['Asunto', report.subject],
    ['Fecha', report.reportDate],
    ['Cliente', report.clientName],
    ['N° Ticket/Guía', report.ticketRef],
  ]
  return new Table({
    width: { size: 100, type: WidthType.PERCENTAGE },
    rows: rows.map(
      ([label, value]) =>
        new TableRow({
          children: [
            new TableCell({
              width: { size: 25, type: WidthType.PERCENTAGE },
              children: [
                new Paragraph({
                  children: [new TextRun({ text: label, italics: true, size: 18 })],
                }),
              ],
            }),
            new TableCell({
              width: { size: 75, type: WidthType.PERCENTAGE },
              children: [
                new Paragraph({
                  children: [new TextRun({ text: value || ' ', bold: true, size: 18 })],
                }),
              ],
            }),
          ],
        }),
    ),
  })
}

function wordEquipmentTable(report: TechnicalReport): Table {
  const values = [
    report.equipment.receivedAt ? report.equipment.receivedAt.slice(0, 10) : '',
    report.equipment.brand,
    report.equipment.model,
    report.equipment.serial,
    report.equipment.initialObservations,
  ]
  const headers = ['FECHA DE INGRESO', 'MARCA', 'MODELO', 'SERIE', 'OBSERVACIONES INICIALES']
  return new Table({
    width: { size: 100, type: WidthType.PERCENTAGE },
    rows: [
      new TableRow({
        tableHeader: true,
        children: headers.map(
          (header) =>
            new TableCell({
              children: [
                new Paragraph({
                  children: [new TextRun({ text: header, bold: true, size: 16 })],
                }),
              ],
            }),
        ),
      }),
      new TableRow({
        children: values.map(
          (value) =>
            new TableCell({
              verticalAlign: VerticalAlign.CENTER,
              children: [new Paragraph({ children: [new TextRun({ text: value || ' ', size: 16 })] })],
            }),
        ),
      }),
    ],
  })
}

async function wordPhotoTable(report: TechnicalReport, photos: TechnicalReportPhoto[], flat: string[]): Promise<Table> {
  const rows: TableRow[] = []
  for (let index = 0; index < photos.length; index += 2) {
    const cells: TableCell[] = []
    for (const offset of [0, 1]) {
      const photo = photos[index + offset]
      if (!photo) {
        cells.push(new TableCell({ children: [new Paragraph(' ')] }))
        continue
      }
      const dataUrl = flat[index + offset]
      const size = await imageSize(dataUrl)
      const width = 210
      const height = Math.min(260, Math.max(80, (size.height / Math.max(1, size.width)) * width))
      cells.push(
        new TableCell({
          width: { size: 50, type: WidthType.PERCENTAGE },
          children: [
            new Paragraph({
              alignment: AlignmentType.CENTER,
              children: [dataUrlImage(dataUrl, width, height, photoLabel(photo, photos))],
            }),
            new Paragraph({
              alignment: AlignmentType.CENTER,
              spacing: { after: 140 },
              children: [new TextRun({ text: photoLabel(photo, photos), bold: true, size: 16 })],
            }),
          ],
        }),
      )
    }
    rows.push(new TableRow({ children: cells }))
  }
  return new Table({ width: { size: 100, type: WidthType.PERCENTAGE }, rows })
}

export async function buildReportDocx(report: TechnicalReport): Promise<Blob> {
  const photos = orderedPhotos(report)
  const flat = await Promise.all(photos.map((photo) => flattenReportPhoto(photo)))
  const findings = reportFindingsSummary(report.findings)
  const signature = report.signatureDataUrl ? dataUrlImage(report.signatureDataUrl, 140, 70, 'Firma del responsable') : null
  const children: any[] = [
    new Paragraph({
      alignment: AlignmentType.CENTER,
      spacing: { after: 220 },
      children: [new TextRun({ text: reportTitle(report), bold: true, size: 30 })],
    }),
    wordHeaderTable(report),
    new Paragraph({ spacing: { before: 220, after: 80 }, children: [new TextRun({ text: 'I. RESUMEN', bold: true, size: 22 })] }),
    ...wordLines(report.summary),
    new Paragraph({ spacing: { before: 160, after: 80 }, children: [new TextRun({ text: '', size: 8 })] }),
    wordEquipmentTable(report),
    new Paragraph({ spacing: { before: 220, after: 80 }, children: [new TextRun({ text: 'II. OBJETIVOS', bold: true, size: 22 })] }),
    ...wordLines(report.objectives),
    new Paragraph({ spacing: { before: 220, after: 80 }, children: [new TextRun({ text: 'III. DIAGNÓSTICO', bold: true, size: 22 })] }),
    new Paragraph({ spacing: { after: 50 }, children: [new TextRun({ text: '3.1 Antecedentes', bold: true, size: 20 })] }),
    ...wordLines(
      [
        `a. Historial de ingreso: ${report.history || '—'}`,
        `b. Reporte del cliente y/o usuario: ${report.customerReport || '—'}`,
        `c. Suministro eléctrico: ${report.powerSupply || '—'}`,
        `d. Referencia de garantía: ${report.warrantyReference || '—'}`,
      ].join('\n'),
    ),
    new Paragraph({ spacing: { before: 120, after: 50 }, children: [new TextRun({ text: '3.2 Inspección visual', bold: true, size: 20 })] }),
    ...wordLines(report.visualInspection),
  ]
  if (findings) children.push(...wordLines(`Hallazgos: ${findings}.`))
  if (photos.length) children.push(await wordPhotoTable(report, photos, flat))
  children.push(
    new Paragraph({ spacing: { before: 120, after: 50 }, children: [new TextRun({ text: '3.3 Diagnóstico del equipo', bold: true, size: 20 })] }),
    ...wordLines(report.diagnosis),
    new Paragraph({ spacing: { before: 220, after: 80 }, children: [new TextRun({ text: 'IV. CONCLUSIONES Y RECOMENDACIONES', bold: true, size: 22 })] }),
    ...wordLines(report.conclusions),
    ...(report.recommendations?.trim() ? wordLines(report.recommendations) : []),
    new Paragraph({ spacing: { before: 260, after: 40 }, children: [new TextRun({ text: `Responsable de la revisión: ${report.responsible}`, bold: true, size: 18 })] }),
    new Paragraph({ children: [new TextRun({ text: `Cargo: ${report.responsibleRole}`, size: 18 })] }),
    new Paragraph({ spacing: { after: 100 }, children: [new TextRun({ text: `Fecha: ${report.reportDate}`, size: 18 })] }),
  )
  if (signature) {
    children.push(
      new Paragraph({
        children: [signature],
        alignment: AlignmentType.LEFT,
        spacing: { after: 80 },
      }),
    )
  }
  const document = new Document({
    creator: 'SERVITEC R&J',
    title: reportTitle(report),
    description: 'Informe técnico de rechazo de garantía',
    styles: {
      default: {
        document: { run: { font: 'Arial', size: 20 } },
      },
    },
    sections: [
      {
        properties: {
          page: { margin: { top: 600, right: 720, bottom: 600, left: 720 } },
        },
        footers: {
          default: new Footer({
            children: [
              new Paragraph({
                alignment: AlignmentType.CENTER,
                border: { top: { style: BorderStyle.SINGLE, size: 4, color: 'CCCCCC' } },
                children: [
                  new TextRun({ text: `${report.recipientFooter || report.footer} · SERVITEC R&J`, size: 14, color: '666666' }),
                ],
              }),
            ],
          }),
        },
        children,
      },
    ],
  })
  return Packer.toBlob(document)
}

export async function buildReportPdf(report: TechnicalReport): Promise<Blob> {
  const photos = orderedPhotos(report)
  const flat = await Promise.all(photos.map((photo) => flattenReportPhoto(photo)))
  const findings = reportFindingsSummary(report.findings)
  const pdfMakeModule: any = await import('pdfmake/build/pdfmake')
  const fontsModule: any = await import('pdfmake/build/vfs_fonts')
  const pdfMake = pdfMakeModule.default || pdfMakeModule
  const fonts = fontsModule.default || fontsModule
  pdfMake.vfs = fonts.pdfMake?.vfs || fonts.vfs || fonts

  const content: any[] = [
    { text: reportTitle(report), style: 'title', alignment: 'center', margin: [0, 0, 0, 10] },
    {
      table: {
        widths: [110, '*'],
        body: [
          ['Dirigido a', report.recipientName],
          ['De', 'SERVITEC R&J - ST'],
          ['Asunto', report.subject],
          ['Fecha', report.reportDate],
          ['Cliente', report.clientName],
          ['N° Ticket/Guía', report.ticketRef],
        ].map((row) => [
          { text: row[0], italics: true, fontSize: 9 },
          { text: row[1] || ' ', bold: true, fontSize: 9 },
        ]),
      },
      layout: 'lightHorizontalLines',
      margin: [0, 0, 0, 10],
    },
    { text: 'I. RESUMEN', style: 'section' },
    { text: report.summary, margin: [0, 0, 0, 8] },
    {
      table: {
        widths: ['*', '*', '*', '*', '*'],
        headerRows: 1,
        body: [
          ['FECHA DE INGRESO', 'MARCA', 'MODELO', 'SERIE', 'OBSERVACIONES INICIALES'].map((text) => ({
            text,
            bold: true,
            fontSize: 8,
          })),
          [
            report.equipment.receivedAt?.slice(0, 10) || '',
            report.equipment.brand,
            report.equipment.model,
            report.equipment.serial,
            report.equipment.initialObservations,
          ].map((text) => ({ text: text || ' ', fontSize: 8 })),
        ],
      },
      margin: [0, 0, 0, 10],
    },
    { text: 'II. OBJETIVOS', style: 'section' },
    { text: report.objectives, margin: [0, 0, 0, 8] },
    { text: 'III. DIAGNÓSTICO', style: 'section' },
    { text: '3.1 Antecedentes', style: 'subsection' },
    {
      ul: [
        `Historial de ingreso: ${report.history || '—'}`,
        `Reporte del cliente y/o usuario: ${report.customerReport || '—'}`,
        `Suministro eléctrico: ${report.powerSupply || '—'}`,
        `Referencia de garantía: ${report.warrantyReference || '—'}`,
      ],
      margin: [0, 0, 0, 8],
    },
    { text: '3.2 Inspección visual', style: 'subsection' },
    { text: report.visualInspection, margin: [0, 0, 0, 6] },
  ]
  if (photos.length) {
    const rows: any[] = []
    for (let index = 0; index < photos.length; index += 2) {
      const row: any[] = []
      for (const offset of [0, 1]) {
        const photo = photos[index + offset]
        if (!photo) {
          row.push({ text: ' ' })
        } else {
          row.push({
            stack: [
              { image: flat[index + offset], fit: [200, 160], alignment: 'center' },
              { text: photoLabel(photo, photos), alignment: 'center', bold: true, fontSize: 8, margin: [0, 4, 0, 0] },
            ],
          })
        }
      }
      rows.push(row)
    }
    content.push({
      table: { widths: ['*', '*'], body: rows },
      layout: 'noBorders',
      margin: [0, 4, 0, 8],
    })
  }
  if (findings) content.push({ text: `Hallazgos: ${findings}.`, margin: [0, 0, 0, 6] })
  content.push(
    { text: '3.3 Diagnóstico del equipo', style: 'subsection' },
    { text: report.diagnosis, margin: [0, 0, 0, 8] },
    { text: 'IV. CONCLUSIONES Y RECOMENDACIONES', style: 'section' },
    { text: report.conclusions, margin: [0, 0, 0, 8] },
  )
  if (report.recommendations?.trim()) content.push({ text: report.recommendations, margin: [0, 0, 0, 8] })
  content.push(
    { text: `Responsable de la revisión: ${report.responsible}`, bold: true, margin: [0, 20, 0, 2] },
    { text: `Cargo: ${report.responsibleRole}`, margin: [0, 0, 0, 2] },
    { text: `Fecha: ${report.reportDate}`, margin: [0, 0, 0, 8] },
  )
  if (report.signatureDataUrl) {
    content.push({ image: report.signatureDataUrl, width: 140, margin: [0, 0, 0, 8] })
  }

  const definition = {
    pageSize: 'LETTER',
    pageMargins: [40, 40, 40, 55],
    styles: {
      title: { fontSize: 16, bold: true },
      section: { fontSize: 11, bold: true, margin: [0, 12, 0, 5] },
      subsection: { fontSize: 9.5, bold: true, margin: [0, 8, 0, 3] },
      default: { fontSize: 9 },
    },
    content,
    footer: (currentPage: number, pageCount: number) => ({
      margin: [40, 12, 40, 0],
      columns: [
        { text: `${report.recipientFooter || report.footer} · SERVITEC R&J`, fontSize: 7, color: '#666666' },
        { text: `Página ${currentPage} de ${pageCount}`, fontSize: 7, color: '#666666', alignment: 'right' },
      ],
    }),
  }

  const pdf = pdfMake.createPdf(definition)
  return (await pdf.getBlob()) as Blob
}

export function reportFileName(report: TechnicalReport, extension: 'pdf' | 'docx'): string {
  const title = report.reportNumber || reportTitle(report)
  const safe = title.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '')
  return `${safe || 'informe-tecnico'}.${extension}`
}
