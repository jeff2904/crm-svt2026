import { useState } from 'react'
import { Eye, EyeOff } from 'lucide-react'
import { Field, Input } from '../ui/Field'

export function PasswordInput({
  label,
  value,
  onChange,
  autoComplete = 'current-password',
  placeholder = 'Tu contraseña',
  error,
  hint,
  required,
  autoFocus,
}: {
  label: string
  value: string
  onChange: (value: string) => void
  autoComplete?: string
  placeholder?: string
  error?: string
  hint?: string
  required?: boolean
  autoFocus?: boolean
}) {
  const [visible, setVisible] = useState(false)
  return (
    <Field label={label} error={error} hint={hint} required={required}>
      <div className="relative">
        <Input
          type={visible ? 'text' : 'password'}
          value={value}
          onChange={(e) => onChange(e.target.value)}
          autoComplete={autoComplete}
          placeholder={placeholder}
          invalid={Boolean(error)}
          autoFocus={autoFocus}
          className="pr-11"
        />
        <button
          type="button"
          onClick={() => setVisible((v) => !v)}
          aria-label={visible ? 'Ocultar contraseña' : 'Mostrar contraseña'}
          className="absolute inset-y-0 right-0 flex w-11 items-center justify-center text-faint transition-colors hover:text-ink"
        >
          {visible ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
        </button>
      </div>
    </Field>
  )
}
