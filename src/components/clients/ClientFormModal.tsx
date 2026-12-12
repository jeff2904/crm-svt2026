import { useEffect, useState } from 'react'
import { UserPlus } from 'lucide-react'
import type { Client, DocType, Settings } from '../../lib/types'
import { DOC_TYPE_LABELS } from '../../lib/constants'
import { saveClient, validateClientInput } from '../../lib/clients'
import { onlyDigits } from '../../lib/utils'
import { Modal } from '../ui/Modal'
import { Button } from '../ui/Button'
import { Field, Input, Select } from '../ui/Field'
import { useToast } from '../ui/Toast'

const DOC_OPTIONS = (['DNI', 'RUC', 'CE', 'PASAPORTE', 'SIN_DOC'] as DocType[]).map((value) => ({
  value,
  label: DOC_TYPE_LABELS[value],
}))

export function ClientFormModal({
  open,
  onClose,
  client,
  settings,
  onSaved,
}: {
  open: boolean
  onClose: () => void
  client?: Client | null
  settings: Settings
  onSaved?: (client: Client) => void
}) {
  const toast = useToast()
  const [docType, setDocType] = useState<DocType>(client?.docType || 'DNI')
  const [docNumber, setDocNumber] = useState(client?.docNumber || '')
  const [name, setName] = useState(client?.name || '')
  const [phone, setPhone] = useState(client?.phone || '')
  const [city, setCity] = useState(client?.city || settings.operation.defaultCity)
  const [address, setAddress] = useState(client?.address || '')
  const [email, setEmail] = useState(client?.email || '')
  const [notes, setNotes] = useState(client?.notes || '')
  const [errors, setErrors] = useState<Record<string, string>>({})
  const [saving, setSaving] = useState(false)

  useEffect(() => {
    if (!open) return
    setDocType(client?.docType || 'DNI')
    setDocNumber(client?.docNumber || '')
    setName(client?.name || '')
    setPhone(client?.phone || '')
    setCity(client?.city || settings.operation.defaultCity)
    setAddress(client?.address || '')
    setEmail(client?.email || '')
    setNotes(client?.notes || '')
    setErrors({})
  }, [open, client?.id, settings.operation.defaultCity])

  const submit = async () => {
    const input = { id: client?.id, docType, docNumber, name, phone, city, address, email, notes }
    const found = validateClientInput(input)
    setErrors(found)
    if (Object.keys(found).length) return
    setSaving(true)
    try {
      const saved = await saveClient(input)
      toast.success(client ? 'Cliente actualizado' : 'Cliente registrado', saved.name)
      onSaved?.(saved)
      onClose()
    } catch (error) {
      toast.error('No se pudo guardar', error instanceof Error ? error.message : undefined)
    } finally {
      setSaving(false)
    }
  }

  return (
    <Modal
      open={open}
      onClose={onClose}
      title={client ? 'Editar cliente' : 'Nuevo cliente'}
      description="Los datos se guardan localmente y quedan disponibles sin internet."
      size="md"
      icon={UserPlus}
      footer={
        <>
          <Button variant="secondary" onClick={onClose}>
            Cancelar
          </Button>
          <Button loading={saving} onClick={submit}>
            {client ? 'Guardar cambios' : 'Registrar cliente'}
          </Button>
        </>
      }
    >
      <div className="grid gap-3 sm:grid-cols-2">
        <Field label="Tipo de documento">
          <Select
            value={docType}
            onValueChange={(value) => {
              setDocType(value as DocType)
              setDocNumber('')
            }}
            options={DOC_OPTIONS}
          />
        </Field>
        <Field label={DOC_TYPE_LABELS[docType]} error={errors.docNumber}>
          <Input
            value={docNumber}
            inputMode={docType === 'DNI' || docType === 'RUC' ? 'numeric' : 'text'}
            maxLength={docType === 'DNI' ? 8 : docType === 'RUC' ? 11 : 20}
            onChange={(e) =>
              setDocNumber(
                docType === 'DNI' || docType === 'RUC'
                  ? onlyDigits(e.target.value).slice(0, docType === 'DNI' ? 8 : 11)
                  : e.target.value.toUpperCase(),
              )
            }
            className="font-mono"
          />
        </Field>
        <Field label="Nombre o razón social" required error={errors.name} className="sm:col-span-2">
          <Input value={name} onChange={(e) => setName(e.target.value)} placeholder="Nombre completo" invalid={Boolean(errors.name)} />
        </Field>
        <Field label="Celular" required error={errors.phone}>
          <Input
            value={phone}
            inputMode="tel"
            maxLength={9}
            onChange={(e) => setPhone(onlyDigits(e.target.value).slice(0, 9))}
            placeholder="923835011"
            invalid={Boolean(errors.phone)}
          />
        </Field>
        <Field label="Ciudad">
          <Input value={city} onChange={(e) => setCity(e.target.value)} placeholder={settings.business.city} />
        </Field>
        <Field label="Dirección" className="sm:col-span-2">
          <Input value={address} onChange={(e) => setAddress(e.target.value)} placeholder="Calle / referencia" />
        </Field>
        <Field label="Correo" className="sm:col-span-2">
          <Input value={email} onChange={(e) => setEmail(e.target.value)} type="email" placeholder="cliente@correo.com" />
        </Field>
        <Field label="Notas" className="sm:col-span-2">
          <Input value={notes} onChange={(e) => setNotes(e.target.value)} placeholder="Preferencias, contacto alterno…" />
        </Field>
      </div>
    </Modal>
  )
}
