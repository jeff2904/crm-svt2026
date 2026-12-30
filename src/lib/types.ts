// ============================================================
// Modelo de datos — SERVITEC R&J / Marca Blanca
// Todo se guarda localmente (Dexie/IndexedDB). La nube es opcional.
// ============================================================

export type ISODate = string
export type ID = string

export type ServiceType = 'EG' | 'FG'

export type OrderStatus =
  | 'recibido'
  | 'diagnostico'
  | 'espera'
  | 'reparacion'
  | 'listo'
  | 'no_reparado'
  | 'cancelado'
  | 'entregado'

export type DiagnosisDecision = 'pending' | 'accepted' | 'rejected' | 'irreparable'

export type PaymentMethod = 'efectivo' | 'yape' | 'plin' | 'transferencia' | 'tarjeta' | 'otro'

export type TransactionKind = 'ingreso' | 'gasto'

export type TransactionCategory =
  | 'reparacion'
  | 'diagnostico'
  | 'venta'
  | 'liquidacion'
  | 'abono'
  | 'gasto_operativo'
  | 'compra_repuesto'
  | 'otro'

export type PrintFormat = '80' | '58' | 'letter'

export type ThemeMode = 'light' | 'dark' | 'auto'

export type DocType = 'DNI' | 'RUC' | 'CE' | 'PASAPORTE' | 'SIN_DOC'

export interface CounterConfig {
  prefix: string
  year: number
  next: number
  padding: number
}

export interface PaymentMethodConfig {
  id: string
  label: string
  enabled: boolean
}

export interface ApiConfig {
  enabled: boolean
  provider: 'apiperu' | 'apisperu' | 'decolecta' | 'custom'
  /** Si contiene {dni}/{ruc} se usa GET; si no, se hace POST con JSON. */
  urlTemplate: string
  token: string
  /** Campo de la respuesta que trae el nombre (opcional). */
  namePath?: string
}

export interface SupabaseConfig {
  enabled: boolean
  url: string
  anonKey: string
  email: string
  shopId: string
  autoSync: boolean
  lastSyncAt?: string
}

export type SeasonId =
  | 'neutral'
  | 'navidad'
  | 'ano-nuevo'
  | 'fiestas-patrias'
  | 'semana-santa'
  | 'aniversario'
  | 'verano'

export interface SeasonalSettings {
  mode: 'auto' | 'manual' | 'off'
  manualSeasonId: SeasonId
  anniversaryDate: string
  enabledSeasons: SeasonId[]
}

export interface Settings {
  id: 'app'
  schemaVersion: number
  business: {
    name: string
    tagline: string
    ruc: string
    address: string
    city: string
    phone: string
    whatsapp: string
    email: string
    schedule: string
    technician: string
    website: string
  }
  branding: {
    brandColor: string
    egColor: string
    fgColor: string
    theme: ThemeMode
    logoDataUrl: string | null
    sealDataUrl: string | null
    sealText: string
    showLogoOnTicket: boolean
    monogram: string
    seasonal: SeasonalSettings
  }
  operation: {
    defaultCity: string
    brands: string[]
    stores: string[]
    equipmentTypes: string[]
    accessories: string[]
    paymentMethods: PaymentMethodConfig[]
    yapeQr: {
      dataUrl: string | null
      holder: string
      note: string
    }
    defaultWarrantyDays: number
    abandonmentDays: number
    alerts: {
      diagnosisBusinessDays: number
      approvalBusinessDays: number
      partBusinessDays: number
      repairBusinessDays: number
      readyBusinessDays: number
      holidays: string[]
    }
  }
  pricing: {
    diagnosticFee: number
    currency: 'PEN'
    defaultLabor: number
  }
  security: {
    autoLockMinutes: number
  }
  counters: {
    EG: CounterConfig
    FG: CounterConfig
    EQ: CounterConfig
    V: CounterConfig
  }
  documents: {
    ticketTerms: string
    deliveryTerms: string
    legalNote: string
    abandonmentNote: string
    warrantyTerms: string
    warrantyDaysFg: number
    ticketFooter: string
    signatureNote: string
    printFormat: PrintFormat
    showScheduleOnDocs: boolean
    showQrOnTicket: boolean
  }
  integrations: {
    dni: ApiConfig
    ruc: ApiConfig
    supabase: SupabaseConfig
    whatsappCountry: string
    shortLinkBase: string
  }
  messages: {
    trackingTemplate: string
    readyTemplate: string
    deliveryTemplate: string
  }
  createdAt: string
  updatedAt: string
}

export interface AuthAccount {
  id: 'admin'
  name: string
  email: string
  passwordSalt: string
  passwordHash: string
  iterations: number
  recoverySalt: string
  recoveryHash: string
  recoveryIterations: number
  failedAttempts: number
  recoveryAttempts: number
  lockedUntil: string | null
  lastLoginAt: string | null
  createdAt: string
  updatedAt: string
}

export interface Client {  id: ID
  docType: DocType
  docNumber: string
  name: string
  phone: string
  email: string
  address: string
  city: string
  notes: string
  createdAt: ISODate
  updatedAt: ISODate
  deleted?: boolean
}

export interface Equipment {
  id: ID
  code: string
  clientId: ID
  type: string
  brand: string
  model: string
  serial: string
  notes: string
  createdAt: ISODate
  updatedAt: ISODate
  deleted?: boolean
}

export interface EquipmentChecklist {
  scratches: boolean
  dents: boolean
  screenDamaged: boolean
  missingScrews: boolean
  photoIncluded: boolean
}

export interface PartItem {
  id: ID
  name: string
  qty: number
  unitCost: number
  unitPrice: number
}

export interface OrderPayment {
  id: ID
  amount: number
  method: PaymentMethod
  at: ISODate
  kind: 'diagnostico' | 'reparacion' | 'abono' | 'otro'
  note: string
  transactionId?: ID
}

export interface OrderClientSnapshot {
  name: string
  docType: DocType
  docNumber: string
  phone: string
  address: string
  city: string
}

export interface OrderEquipmentSnapshot {
  type: string
  brand: string
  model: string
  serial: string
}

export interface OrderWarrantyInfo {
  store: string
  invoiceNumber: string
  purchaseDate: string
}

export interface OrderDiagnosis {
  fee: number
  chargedAtIntake: boolean
  paidAtIntake: number
  paymentMethod: PaymentMethod
  decision: DiagnosisDecision
  decidedAt?: ISODate
  notes: string
}

export interface OrderQuote {
  items: PartItem[]
  labor: number
  discount: number
  /** Monto final acordado con el cliente (incluye repuestos + mano de obra - descuento). */
  agreedTotal: number
  approvedAt?: ISODate
}

export interface OrderLiquidation {
  amount: number
  provider: string
  reference: string
  receivedAt?: ISODate
}

export interface OrderStatusEvent {
  status: OrderStatus
  at: ISODate
  note?: string
}

export interface Order {
  id: ID
  folio: string
  type: ServiceType
  status: OrderStatus
  trackingToken: string
  publicCode?: string
  clientId: ID
  client: OrderClientSnapshot
  equipmentId: ID
  equipmentCode: string
  equipment: OrderEquipmentSnapshot
  reentry: boolean
  issue: string
  accessories: string[]
  observations: string
  checklist: EquipmentChecklist
  photos: string[]
  warrantyInfo: OrderWarrantyInfo | null
  diagnosis: OrderDiagnosis
  quote: OrderQuote
  payments: OrderPayment[]
  liquidation: OrderLiquidation | null
  /** Descripción del trabajo técnico realmente ejecutado (diagnóstico, repuestos, pruebas). */
  workPerformed?: string
  /** Técnico que ejecutó la reparación. */
  repairTechnician?: string
  /** Recepción múltiple: agrupa varias órdenes del mismo cliente/visita. */
  batchId?: string
  batchCode?: string
  batchIndex?: number
  batchSize?: number
  /** Último cambio de estado (para alertas por etapa). */
  statusSince?: string
  /** Revisión explícita de garantía (EG); no implica diagnóstico cobrado. */
  reviewedAt?: string
  /** Diagnóstico/cotización registrado (FG). */
  diagnosedAt?: string
  /** Motivo cuando el estado es "espera". */
  waitReason?: 'approval' | 'part'
  statusHistory: OrderStatusEvent[]
  clientSignatureUrl: string | null
  clientSignedAt?: ISODate
  acceptedTerms: boolean
  deliveredAt?: ISODate
  deliveredTo?: string
  deliverySignatureUrl?: string | null
  deliveryObservations?: string
  warrantyUntil?: ISODate
  closedAt?: ISODate
  cancelledAt?: ISODate
  cancelReason?: string
  cancelledBy?: string
  /** Ticket público: solo órdenes nuevas. El enlace /t/PUBLICCODE vence a los 30 días. */
  ticketEnabled?: boolean
  ticketExpiresAt?: ISODate
  ticketTermsSnapshot?: string
  ticketAbandonmentNoteSnapshot?: string
  /** Entrega excepcional después del plazo de abandono. */
  deliveryUnlockedAt?: ISODate
  deliveryUnlockedBy?: string
  deliveryUnlockReason?: string
  notes: string
  createdAt: ISODate
  updatedAt: ISODate
  deleted?: boolean
}

export interface Product {
  id: ID
  sku: string
  name: string
  category: string
  brand: string
  price: number
  cost: number
  stock: number
  minStock: number
  active: boolean
  createdAt: ISODate
  updatedAt: ISODate
  deleted?: boolean
}

export interface SaleItem {
  id: ID
  productId?: ID
  sku?: string
  name: string
  qty: number
  unitPrice: number
  unitCost: number
}

export interface Sale {
  id: ID
  folio: string
  date: ISODate
  items: SaleItem[]
  total: number
  cost: number
  paymentMethod: PaymentMethod
  clientId?: ID
  clientName?: string
  note: string
  createdAt: ISODate
  updatedAt: ISODate
  deleted?: boolean
}

export interface Transaction {
  id: ID
  date: ISODate
  kind: TransactionKind
  category: TransactionCategory
  method: PaymentMethod
  amount: number
  description: string
  orderId?: ID
  orderFolio?: string
  saleId?: ID
  saleFolio?: string
  createdAt: ISODate
  updatedAt: ISODate
  deleted?: boolean
}

export interface CashSession {
  id: ID
  /** YYYY-MM-DD en hora de Lima */
  date: string
  openingCash: number
  countedCash: number | null
  closedAt: ISODate | null
  notes: string
  createdAt: ISODate
  updatedAt: ISODate
  deleted?: boolean
}

export interface SyncMeta {
  id: 'state'
  lastPulledAt: ISODate | null
  lastPushedAt: ISODate | null
  lastSyncAt: ISODate | null
  lastError: string | null
  /** Hay un cambio local de configuración pendiente de subir. */
  settingsDirty?: boolean
}

export type EntityName =
  | 'settings'
  | 'clients'
  | 'equipment'
  | 'orders'
  | 'products'
  | 'sales'
  | 'transactions'
  | 'cashSessions'

export interface BackupFile {
  app: 'servitec-rj'
  version: number
  exportedAt: ISODate
  settings: Settings
  clients: Client[]
  equipment: Equipment[]
  orders: Order[]
  products: Product[]
  sales: Sale[]
  transactions: Transaction[]
  cashSessions: CashSession[]
}

export interface TrackedOrder {
  folio: string
  type: ServiceType
  status: OrderStatus
  equipment: string
  receivedAt: ISODate
  updatedAt: ISODate
  businessName: string
  businessPhone: string
  businessSchedule?: string
  estimated?: number | null
  deliveredAt?: ISODate | null
  statusHistory?: { status: OrderStatus; at: ISODate }[]
}
