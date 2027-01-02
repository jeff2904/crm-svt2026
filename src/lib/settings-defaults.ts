import type { PaymentMethodConfig, Settings } from './types'
import { DEFAULT_REPORT_BRANDS, DEFAULT_REPORT_REFERENCE, DEFAULT_REPORT_REASONS } from './report-templates'

export const APP_SCHEMA_VERSION = 1
export const SETTINGS_ID = 'app' as const

const pad = (n: number) => String(n).padStart(2, '0')
export const isoNow = () => new Date().toISOString()

function currentYear() {
  return new Date().getFullYear()
}

export const DEFAULT_PAYMENT_METHODS: PaymentMethodConfig[] = [
  { id: 'efectivo', label: 'Efectivo', enabled: true },
  { id: 'yape', label: 'Yape', enabled: true },
  { id: 'plin', label: 'Plin', enabled: true },
  { id: 'transferencia', label: 'Transferencia', enabled: true },
  { id: 'tarjeta', label: 'Tarjeta', enabled: true },
  { id: 'otro', label: 'Otro', enabled: true },
]

/** Feriados nacionales iniciales. Son editables desde Ajustes → Operación. */
export const DEFAULT_HOLIDAYS = [
  // 2026
  '2026-01-01',
  '2026-04-02',
  '2026-04-03',
  '2026-05-01',
  '2026-06-07',
  '2026-06-29',
  '2026-07-23',
  '2026-07-28',
  '2026-07-29',
  '2026-08-06',
  '2026-08-30',
  '2026-10-08',
  '2026-11-01',
  '2026-12-08',
  '2026-12-09',
  '2026-12-25',
  // 2027
  '2027-01-01',
  '2027-03-25',
  '2027-03-26',
  '2027-05-01',
  '2027-06-07',
  '2027-06-29',
  '2027-07-23',
  '2027-07-28',
  '2027-07-29',
  '2027-08-06',
  '2027-08-30',
  '2027-10-08',
  '2027-11-01',
  '2027-12-08',
  '2027-12-09',
  '2027-12-25',
]

export function createDefaultSettings(): Settings {
  const now = isoNow()
  const year = currentYear()
  return {
    id: SETTINGS_ID,
    schemaVersion: APP_SCHEMA_VERSION,
    business: {
      name: 'SERVITEC R&J',
      tagline: 'Servicio Técnico Especializado',
      ruc: '20610365885',
      address: 'Ricardo Palma 672',
      city: 'Iquitos',
      phone: '923835011',
      whatsapp: '923835011',
      email: '',
      schedule:
        'Lun a Vie: 9:00 a.m. - 1:00 p.m. y 3:00 p.m. - 7:00 p.m. | Sáb: 9:00 a.m. - 1:00 p.m.',
      technician: 'Responsable técnico',
      website: '',
    },
    branding: {
      brandColor: '#4f46e5',
      egColor: '#059669',
      fgColor: '#2563eb',
      theme: 'auto',
      logoDataUrl: null,
      sealDataUrl: null,
      sealText: 'SERVITEC R&J\nServicio Técnico Especializado',
      showLogoOnTicket: true,
      monogram: 'S',
      seasonal: {
        mode: 'auto',
        manualSeasonId: 'neutral',
        anniversaryDate: '',
        enabledSeasons: ['navidad', 'ano-nuevo', 'fiestas-patrias', 'semana-santa', 'aniversario', 'verano'],
      },
    },
    operation: {
      defaultCity: 'Iquitos',
      brands: ['TCL', 'Philips', 'AOC', 'Imaco', 'ESAB'],
      stores: ['Tottus', 'Promart', 'Falabella', 'La Curacao', 'Elektra', 'Mercado Libre', 'Otro'],
      equipmentTypes: [
        'Televisor',
        'Monitor',
        'Laptop',
        'PC de escritorio',
        'Impresora',
        'Consola de videojuegos',
        'Equipo de sonido',
        'Microondas',
        'Tablet',
        'Celular',
        'Otro',
      ],
      accessories: [
        'Cargador',
        'Control remoto',
        'Cable de poder',
        'Base / soporte',
        'Batería',
        'Manual',
        'Caja / empaque',
        'Audífonos',
      ],
      paymentMethods: DEFAULT_PAYMENT_METHODS.map((m) => ({ ...m })),
      yapeQr: {
        dataUrl: null,
        holder: '',
        note: 'Escanea el QR y paga el monto indicado. Luego muestra tu constancia.',
      },
      defaultWarrantyDays: 30,
      abandonmentDays: 30,
      alerts: {
        diagnosisBusinessDays: 2,
        approvalBusinessDays: 3,
        partBusinessDays: 7,
        repairBusinessDays: 3,
        readyBusinessDays: 3,
        holidays: [...DEFAULT_HOLIDAYS],
      },
    },
    pricing: {
      diagnosticFee: 30,
      currency: 'PEN',
      defaultLabor: 0,
    },
    security: {
      autoLockMinutes: 15,
    },
    counters: {
      EG: { prefix: 'EG', year, next: 1, padding: 4 },
      FG: { prefix: 'FG', year, next: 1, padding: 4 },
      EQ: { prefix: 'EQ', year, next: 1, padding: 4 },
      V: { prefix: 'V', year, next: 1, padding: 4 },
      INF: { prefix: 'INFORME', year, next: 1, padding: 3 },
    },
    documents: {
      ticketTerms:
        '1. El equipo se recibe para revisión y diagnóstico técnico. El plazo de atención es de 72 horas hábiles, salvo demora en la obtención de repuestos. 2. El respaldo de la información es responsabilidad del cliente: no nos hacemos responsables por la pérdida o alteración de datos en discos, memorias o sistemas. 3. La garantía cubre únicamente la falla reparada y el repuesto instalado. 4. El cliente declara conocer el estado del equipo consignado en el checklist de recepción. 5. El equipo no retirado dentro del plazo indicado será considerado en abandono. 6. Presente este ticket para retirar el equipo.',
      deliveryTerms:
        'El cliente declara haber recibido el equipo en las condiciones descritas, haber verificado su funcionamiento y haber sido informado del alcance de la garantía. La garantía cubre exclusivamente la falla reparada y el repuesto instalado por el plazo señalado, contado desde la fecha de entrega. No cubre golpes, humedad, sobrevoltaje, manipulación por terceros, instalación inadecuada, uso indebido ni pérdida de información. El saldo pendiente debe cancelarse al momento del retiro.',
      legalNote:
        'Deslinde de responsabilidad: el taller no asume responsabilidad por la pérdida, alteración o daño de la información almacenada en discos, memorias o sistemas del equipo, ni por daños ocultos o preexistentes. Tampoco por daños originados por fluctuaciones eléctricas, instalaciones defectuosas, intervención de terceros o uso indebido posterior a la entrega. El cliente autoriza la revisión y manipulación del equipo exclusivamente para los fines del servicio contratado.',
      abandonmentNote:
        'Transcurridos {dias} días calendario desde la recepción y sin que el cliente haya retirado el equipo pese a las comunicaciones realizadas, se deja constancia de la situación de abandono del bien. El taller podrá aplicar los cargos por almacenaje que correspondan y disponer del equipo conforme a los términos aceptados al momento del ingreso, sin perjuicio de los derechos que asisten al consumidor.',
      warrantyTerms:
        'La garantía cubre únicamente la falla diagnosticada y el repuesto instalado. No cubre daños físicos, humedad, sobrevoltaje, manipulación por terceros ni fallas distintas a la reparada. Válida presentando el acta de entrega o el ticket de ingreso.',
      warrantyDaysFg: 30,
      ticketFooter:
        'Gracias por confiar en nosotros. Conserve este ticket para cualquier consulta o reclamo.',
      signatureNote:
        'Declaro haber leído y aceptado las condiciones del servicio descritas en este documento.',
      printFormat: '80',
      showScheduleOnDocs: true,
      showQrOnTicket: true,
    },
    integrations: {
      dni: {
        enabled: false,
        provider: 'apiperu',
        urlTemplate: 'https://apiperu.dev/api/dni',
        token: '',
      },
      ruc: {
        enabled: false,
        provider: 'apiperu',
        urlTemplate: 'https://apiperu.dev/api/ruc',
        token: '',
      },
      supabase: {
        enabled: false,
        url: '',
        anonKey: '',
        email: '',
        shopId: '',
        autoSync: true,
      },
      whatsappCountry: '51',
      shortLinkBase: '',
    },
    reports: {
      version: 4,
      brands: DEFAULT_REPORT_BRANDS.map((brand) => ({ ...brand })),
      reasons: DEFAULT_REPORT_REASONS.map((reason) => ({ ...reason })),
      defaultReference: DEFAULT_REPORT_REFERENCE,
      defaultResponsibleRole: 'Técnico / Administrador',
      defaultFooter: 'SERVITEC R&J · Servicio Técnico Especializado',
    },
    messages: {
      trackingTemplate:
        'Hola {cliente}, recibimos tu {equipo} en {taller}. Folio {folio}. Seguimiento: {link}',
      readyTemplate:
        'Hola {cliente}, tu {equipo} (folio {folio}) está listo para entrega en {taller}. Te esperamos en {horario}.',
      deliveryTemplate:
        'Hola {cliente}, gracias por tu visita. Tu {equipo} fue entregado según el acta {folio}. Garantía vigente hasta {garantia}. Cualquier consulta al {telefono}.',
    },
    createdAt: now,
    updatedAt: now,
  }
}

export const DEFAULT_ACCESSORIES = createDefaultSettings().operation.accessories
export const DEFAULT_PAYMENT_LABELS: Record<string, string> = Object.fromEntries(
  DEFAULT_PAYMENT_METHODS.map((m) => [m.id, m.label]),
)

export const APP_TIME_ZONE = 'America/Lima'
export const PERU_COUNTRY_CODE = '51'

// Pequeño helper de fecha usado por los defaults de impresión.
export function stamp(date = new Date()) {
  return `${pad(date.getDate())}/${pad(date.getMonth() + 1)}/${date.getFullYear()}`
}
