import type {
  DocType,
  OrderStatus,
  PaymentMethod,
  ServiceType,
  TransactionCategory,
} from './types'

export type Tone = 'neutral' | 'info' | 'warn' | 'brand' | 'success' | 'danger' | 'accent'

export const ORDER_STATUS_META: Record<
  OrderStatus,
  { label: string; short: string; description: string; tone: Tone; step: number }
> = {
  recibido: {
    label: 'Recibido',
    short: 'Recibido',
    description: 'Equipo registrado y en espera de revisión.',
    tone: 'info',
    step: 0,
  },
  diagnostico: {
    label: 'En diagnóstico',
    short: 'Diagnóstico',
    description: 'El técnico evalúa la falla y prepara la cotización.',
    tone: 'warn',
    step: 1,
  },
  espera: {
    label: 'Esperando aprobación / repuesto',
    short: 'En espera',
    description: 'Pendiente de aprobación del cliente o de la llegada de un repuesto.',
    tone: 'accent',
    step: 2,
  },
  reparacion: {
    label: 'En reparación',
    short: 'Reparación',
    description: 'Trabajo aprobado y en ejecución.',
    tone: 'brand',
    step: 3,
  },
  listo: {
    label: 'Listo para entregar',
    short: 'Listo',
    description: 'Equipo reparado y verificado, listo para el cliente.',
    tone: 'success',
    step: 4,
  },
  no_reparado: {
    label: 'No reparado / Irreparable',
    short: 'No reparado',
    description: 'El servicio concluyó sin reparación. El diagnóstico se cobra.',
    tone: 'danger',
    step: 5,
  },
  cancelado: {
    label: 'Cancelado por el cliente',
    short: 'Cancelado',
    description: 'El cliente desistió del servicio. La orden queda cerrada con constancia.',
    tone: 'danger',
    step: 5,
  },
  garantia_rechazada: {
    label: 'Garantía rechazada',
    short: 'Garantía rechazada',
    description: 'La marca rechazó la garantía por humedad, líquido o daño físico. Se generó el informe técnico.',
    tone: 'danger',
    step: 5,
  },
  entregado: {
    label: 'Entregado (Cerrado)',
    short: 'Entregado',
    description: 'Equipo entregado y orden cerrada.',
    tone: 'neutral',
    step: 6,
  },
}

export const ORDER_STATUS_FLOW: OrderStatus[] = [
  'recibido',
  'diagnostico',
  'espera',
  'reparacion',
  'listo',
  'entregado',
]

export const ACTIVE_ORDER_STATUSES: OrderStatus[] = [
  'recibido',
  'diagnostico',
  'espera',
  'reparacion',
  'listo',
]

export const SERVICE_META: Record<
  ServiceType,
  { label: string; fullLabel: string; shortLabel: string; accent: string; tone: Tone; description: string }
> = {
  EG: {
    label: 'Garantía',
    fullLabel: 'En garantía',
    shortLabel: 'EG',
    accent: 'eg',
    tone: 'success',
    description: 'Servicio cubierto por garantía. Sin costo para el cliente.',
  },
  FG: {
    label: 'Fuera de garantía',
    fullLabel: 'Fuera de garantía',
    shortLabel: 'FG',
    accent: 'fg',
    tone: 'info',
    description: 'Servicio particular con diagnóstico y cotización.',
  },
}

export const DOC_TYPE_LABELS: Record<DocType, string> = {
  DNI: 'DNI',
  RUC: 'RUC',
  CE: 'Carné de extranjería',
  PASAPORTE: 'Pasaporte',
  SIN_DOC: 'Sin documento',
}

export const TRANSACTION_CATEGORY_LABELS: Record<TransactionCategory, string> = {
  reparacion: 'Reparación (FG)',
  diagnostico: 'Diagnóstico no reembolsable',
  venta: 'Venta de mostrador',
  liquidacion: 'Liquidación de garantía (EG)',
  abono: 'Abono / adelanto',
  gasto_operativo: 'Gasto operativo',
  compra_repuesto: 'Compra de repuesto',
  otro: 'Otro',
}

export const INCOME_CATEGORIES: TransactionCategory[] = [
  'reparacion',
  'diagnostico',
  'venta',
  'liquidacion',
  'abono',
  'otro',
]

export const EXPENSE_CATEGORIES: TransactionCategory[] = ['gasto_operativo', 'compra_repuesto', 'otro']

export const PAYMENT_ICON: Record<PaymentMethod, string> = {
  efectivo: 'banknote',
  yape: 'smartphone',
  plin: 'smartphone',
  transferencia: 'landmark',
  tarjeta: 'credit-card',
  otro: 'wallet',
}

export const CHECKLIST_ITEMS: { key: 'scratches' | 'dents' | 'screenDamaged' | 'missingScrews'; label: string }[] = [
  { key: 'scratches', label: 'Rayaduras' },
  { key: 'dents', label: 'Golpes' },
  { key: 'screenDamaged', label: 'Pantalla dañada' },
  { key: 'missingScrews', label: 'Sin tornillos' },
]

export const PRINT_FORMAT_META = {
  '80': { label: 'Tiketera 80 mm', page: '80mm auto', width: '76mm' },
  '58': { label: 'Tiketera 58 mm', page: '58mm auto', width: '52mm' },
  letter: { label: 'Tamaño Carta', page: 'letter', width: '210mm' },
} as const

export const APP_NAV = [
  { to: '/', label: 'Panel', icon: 'layout-dashboard', end: true },
  { to: '/recepcion', label: 'Recepción', icon: 'package-plus' },
  { to: '/ordenes', label: 'Órdenes', icon: 'clipboard-list' },
  { to: '/informes', label: 'Informes', icon: 'file-text' },
  { to: '/clientes', label: 'Clientes', icon: 'users' },
  { to: '/ventas', label: 'Ventas', icon: 'shopping-cart' },
  { to: '/inventario', label: 'Inventario', icon: 'boxes' },
  { to: '/caja', label: 'Caja', icon: 'landmark' },
  { to: '/reportes', label: 'Reportes', icon: 'chart-no-axes-column' },
  { to: '/ajustes', label: 'Ajustes', icon: 'settings' },
]
