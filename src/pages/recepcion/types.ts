import type { EquipmentChecklist, PaymentMethod, ServiceType } from '../../lib/types'
import type { Settings } from '../../lib/types'
import type { DocType } from '../../lib/types'
import { isValidRuc } from '../../lib/utils'

export interface IntakeFormState {
  clientId?: string
  docType: DocType
  docNumber: string
  name: string
  phone: string
  city: string
  address: string
  email: string

  serviceType: ServiceType

  equipmentId?: string
  equipmentCode: string
  equipmentType: string
  brand: string
  model: string
  serial: string
  reentry: boolean

  issue: string
  accessories: string[]
  observations: string
  checklist: EquipmentChecklist
  photos: string[]

  warrantyStore: string
  warrantyInvoice: string
  warrantyDate: string

  diagnosticFee: number
  chargedAtIntake: boolean
  paidAtIntake: number
  paymentMethod: PaymentMethod
  diagnosisNotes: string

  termsAccepted: boolean
  signature: string | null
  notes: string
}

export function emptyChecklist(): EquipmentChecklist {
  return { scratches: false, dents: false, screenDamaged: false, missingScrews: false, photoIncluded: false }
}

export function initialForm(settings: Settings): IntakeFormState {
  const payment = (settings.operation.paymentMethods.find((m) => m.enabled)?.id || 'efectivo') as PaymentMethod
  return {
    docType: 'DNI',
    docNumber: '',
    name: '',
    phone: '',
    city: settings.operation.defaultCity || settings.business.city,
    address: '',
    email: '',
    serviceType: 'FG',
    equipmentCode: '',
    equipmentType: '',
    brand: '',
    model: '',
    serial: '',
    reentry: false,
    issue: '',
    accessories: [],
    observations: '',
    checklist: emptyChecklist(),
    photos: [],
    warrantyStore: '',
    warrantyInvoice: '',
    warrantyDate: '',
    diagnosticFee: settings.pricing.diagnosticFee,
    chargedAtIntake: false,
    paidAtIntake: settings.pricing.diagnosticFee,
    paymentMethod: payment,
    diagnosisNotes: '',
    termsAccepted: false,
    signature: null,
    notes: '',
  }
}

export interface StepErrors {
  [key: string]: string | undefined
}

export function validateClientStep(form: IntakeFormState): StepErrors {
  const errors: StepErrors = {}
  if (!form.name.trim() || form.name.trim().length < 2) errors.name = 'Ingresa el nombre o razón social.'
  if (form.docType === 'DNI' && !/^\d{8}$/.test(form.docNumber)) errors.docNumber = 'El DNI debe tener 8 dígitos.'
  if (form.docType === 'RUC' && !/^\d{11}$/.test(form.docNumber)) errors.docNumber = 'El RUC debe tener 11 dígitos.'
  if (form.docType === 'RUC' && /^\d{11}$/.test(form.docNumber) && !isValidRuc(form.docNumber))
    errors.docNumber = 'RUC inválido: debe iniciar con 10 o 20 y tener dígito verificador correcto.'
  if ((form.docType === 'CE' || form.docType === 'PASAPORTE') && form.docNumber.trim().length < 5)
    errors.docNumber = 'Ingresa un número de documento válido.'
  if (!/^9\d{8}$/.test(form.phone)) errors.phone = 'El celular debe tener 9 dígitos y empezar con 9.'
  if (!form.city.trim()) errors.city = 'Indica la ciudad.'
  return errors
}

export function validateEquipmentStep(form: IntakeFormState): StepErrors {
  const errors: StepErrors = {}
  if (!form.equipmentType.trim()) errors.equipmentType = 'Selecciona o escribe el tipo de equipo.'
  if (!form.brand.trim()) errors.brand = 'Indica la marca del equipo.'
  return errors
}

export function validateConditionStep(form: IntakeFormState): StepErrors {
  const errors: StepErrors = {}
  if (!form.issue.trim() || form.issue.trim().length < 4) errors.issue = 'Describe la falla reportada por el cliente.'
  if (form.serviceType === 'EG') {
    if (!form.warrantyStore.trim()) errors.warrantyStore = 'Indica la tienda o proveedor de compra.'
    if (!form.warrantyInvoice.trim()) errors.warrantyInvoice = 'Ingresa el número de boleta o factura.'
    if (!form.warrantyDate) errors.warrantyDate = 'Indica la fecha de compra.'
  }
  if (form.serviceType === 'FG' && form.chargedAtIntake && form.paidAtIntake < 0)
    errors.paidAtIntake = 'El monto no puede ser negativo.'
  return errors
}

export function validateReviewStep(form: IntakeFormState, signatureRequired = true): StepErrors {
  const errors: StepErrors = {}
  if (!form.termsAccepted) errors.terms = 'El cliente debe aceptar las condiciones del servicio.'
  if (signatureRequired && !form.signature) errors.signature = 'Captura la firma del cliente.'
  return errors
}
