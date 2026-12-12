import {
  useEffect,
  useRef,
  useState,
  type InputHTMLAttributes,
  type ReactNode,
  type SelectHTMLAttributes,
  type TextareaHTMLAttributes,
} from 'react'
import { Check, Minus, Plus, Search, X, type LucideIcon } from 'lucide-react'
import { cn, moneyPlain, parseAmount, round2 } from '../../lib/utils'

// ------------------------------------------------------------------
// Field wrapper
// ------------------------------------------------------------------
export function Field({
  label,
  htmlFor,
  hint,
  error,
  required,
  children,
  className,
  action,
}: {
  label?: ReactNode
  htmlFor?: string
  hint?: ReactNode
  error?: string | null
  required?: boolean
  children: ReactNode
  className?: string
  action?: ReactNode
}) {
  return (
    <div className={cn('min-w-0', className)}>
      {(label || action) && (
        <div className="mb-1.5 flex items-center justify-between gap-2">
          {label && (
            <label htmlFor={htmlFor} className="text-[12.5px] font-semibold tracking-wide text-muted">
              {label}
              {required && <span className="ml-0.5 text-danger">*</span>}
            </label>
          )}
          {action}
        </div>
      )}
      {children}
      {error ? (
        <p className="mt-1.5 text-xs font-medium text-danger">{error}</p>
      ) : hint ? (
        <p className="mt-1.5 text-xs text-faint">{hint}</p>
      ) : null}
    </div>
  )
}

// ------------------------------------------------------------------
// Text input
// ------------------------------------------------------------------
interface InputProps extends InputHTMLAttributes<HTMLInputElement> {
  icon?: LucideIcon
  suffix?: ReactNode
  invalid?: boolean
  inputSize?: 'sm' | 'md'
}

export function Input({ icon: Icon, suffix, invalid, className, inputSize = 'md', ...rest }: InputProps) {
  return (
    <div className="relative">
      {Icon && (
        <Icon
          className={cn(
            'pointer-events-none absolute top-1/2 -translate-y-1/2 text-faint',
            inputSize === 'sm' ? 'left-2.5 h-4 w-4' : 'left-3.5 h-[18px] w-[18px]',
          )}
          strokeWidth={2}
        />
      )}
      <input
        className={cn(
          'input',
          inputSize === 'sm' && 'input-sm',
          Icon && (inputSize === 'sm' ? 'pl-8.5' : 'pl-10.5'),
          suffix && 'pr-24',
          invalid && 'border-danger focus:border-danger focus:ring-danger/15',
          className,
        )}
        {...rest}
      />
      {suffix && <div className="absolute right-2 top-1/2 flex -translate-y-1/2 items-center">{suffix}</div>}
    </div>
  )
}

// ------------------------------------------------------------------
// Money
// ------------------------------------------------------------------
export function MoneyInput({
  value,
  onValueChange,
  placeholder = '0.00',
  disabled,
  autoFocus,
  className,
  id,
  allowNegative = false,
}: {
  value: number
  onValueChange: (value: number) => void
  placeholder?: string
  disabled?: boolean
  autoFocus?: boolean
  className?: string
  id?: string
  allowNegative?: boolean
}) {
  const [text, setText] = useState(value ? moneyPlain(value) : '')
  const [focused, setFocused] = useState(false)

  useEffect(() => {
    if (!focused) setText(value ? moneyPlain(value) : '')
  }, [value, focused])

  return (
    <div className={cn('relative', className)}>
      <span className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 font-mono text-[13px] font-semibold text-faint">
        S/
      </span>
      <input
        id={id}
        inputMode="decimal"
        className="input pl-10 font-mono tabular-nums"
        value={text}
        disabled={disabled}
        autoFocus={autoFocus}
        placeholder={placeholder}
        onFocus={(e) => {
          setFocused(true)
          setText(value ? moneyPlain(value) : '')
          requestAnimationFrame(() => e.target.select())
        }}
        onBlur={() => {
          setFocused(false)
          let n = parseAmount(text)
          if (!allowNegative) n = Math.max(0, n)
          onValueChange(round2(n))
          setText(n ? moneyPlain(n) : '')
        }}
        onChange={(e) => {
          const raw = e.target.value
          setText(raw)
          const n = parseAmount(raw)
          if (Number.isFinite(n)) onValueChange(allowNegative ? round2(n) : Math.max(0, round2(n)))
        }}
      />
    </div>
  )
}

// ------------------------------------------------------------------
// Textarea / Select
// ------------------------------------------------------------------
export function Textarea({
  className,
  invalid,
  ...rest
}: TextareaHTMLAttributes<HTMLTextAreaElement> & { invalid?: boolean }) {
  return (
    <textarea
      className={cn(
        'w-full rounded-xl border border-line bg-surface px-3.5 py-2.5 text-[14.5px] leading-relaxed text-ink outline-none transition placeholder:text-faint focus:border-brand focus:ring-4 focus:ring-brand-ring disabled:opacity-55',
        invalid && 'border-danger focus:border-danger',
        className,
      )}
      {...rest}
    />
  )
}

export interface SelectOption {
  value: string
  label: string
  disabled?: boolean
}

interface SelectProps extends Omit<SelectHTMLAttributes<HTMLSelectElement>, 'onChange'> {
  options: SelectOption[]
  placeholder?: string
  onValueChange?: (value: string) => void
  invalid?: boolean
  inputSize?: 'sm' | 'md'
}

export function Select({
  options,
  placeholder,
  onValueChange,
  invalid,
  className,
  inputSize = 'md',
  value,
  ...rest
}: SelectProps) {
  return (
    <div className="relative">
      <select
        value={value ?? ''}
        onChange={(e) => onValueChange?.(e.target.value)}
        className={cn(
          'input appearance-none pr-9',
          inputSize === 'sm' && 'input-sm pr-8',
          invalid && 'border-danger',
          className,
        )}
        {...rest}
      >
        {placeholder && <option value="">{placeholder}</option>}
        {options.map((option) => (
          <option key={option.value} value={option.value} disabled={option.disabled}>
            {option.label}
          </option>
        ))}
      </select>
      <svg
        className="pointer-events-none absolute right-3 top-1/2 h-4 w-4 -translate-y-1/2 text-faint"
        viewBox="0 0 24 24"
        fill="none"
        stroke="currentColor"
        strokeWidth="2"
      >
        <path d="m6 9 6 6 6-6" />
      </svg>
    </div>
  )
}

// ------------------------------------------------------------------
// Switch / Checkbox
// ------------------------------------------------------------------
export function Switch({
  checked,
  onCheckedChange,
  label,
  description,
  disabled,
  className,
}: {
  checked: boolean
  onCheckedChange: (checked: boolean) => void
  label?: ReactNode
  description?: ReactNode
  disabled?: boolean
  className?: string
}) {
  return (
    <label className={cn('flex cursor-pointer items-start gap-3 select-none', disabled && 'opacity-60', className)}>
      <button
        type="button"
        role="switch"
        aria-checked={checked}
        disabled={disabled}
        onClick={() => onCheckedChange(!checked)}
        className={cn(
          'relative mt-0.5 h-6 w-11 shrink-0 rounded-full transition-colors focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-brand-ring',
          checked ? 'bg-brand' : 'bg-line-strong',
        )}
      >
        <span
          className={cn(
            'absolute left-0.5 top-0.5 h-5 w-5 rounded-full bg-white shadow-sm transition-transform',
            checked ? 'translate-x-5' : 'translate-x-0',
          )}
        />
      </button>
      {(label || description) && (
        <span className="min-w-0">
          {label && <span className="block text-sm font-medium text-ink">{label}</span>}
          {description && <span className="mt-0.5 block text-xs leading-relaxed text-muted">{description}</span>}
        </span>
      )}
    </label>
  )
}

export function Checkbox({
  checked,
  onCheckedChange,
  label,
  description,
  disabled,
  className,
}: {
  checked: boolean
  onCheckedChange: (checked: boolean) => void
  label?: ReactNode
  description?: ReactNode
  disabled?: boolean
  className?: string
}) {
  return (
    <label className={cn('flex cursor-pointer items-start gap-2.5 select-none', disabled && 'opacity-60', className)}>
      <button
        type="button"
        role="checkbox"
        aria-checked={checked}
        disabled={disabled}
        onClick={() => onCheckedChange(!checked)}
        className={cn(
          'mt-0.5 flex h-[18px] w-[18px] shrink-0 items-center justify-center rounded-[5px] border transition-colors focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-brand-ring',
          checked ? 'border-brand bg-brand text-white' : 'border-line-strong bg-surface',
        )}
      >
        {checked && <Check className="h-3 w-3" strokeWidth={3} />}
      </button>
      {(label || description) && (
        <span className="min-w-0">
          {label && <span className="block text-[13.5px] font-medium leading-snug text-ink">{label}</span>}
          {description && <span className="mt-0.5 block text-xs leading-relaxed text-muted">{description}</span>}
        </span>
      )}
    </label>
  )
}

// ------------------------------------------------------------------
// Segmented control
// ------------------------------------------------------------------
export interface SegmentOption<T extends string = string> {
  value: T
  label: ReactNode
  icon?: LucideIcon
  disabled?: boolean
}

export function Segmented<T extends string>({
  value,
  onChange,
  options,
  size = 'md',
  fullWidth = true,
  className,
  tone = 'brand',
}: {
  value: T
  onChange: (value: T) => void
  options: SegmentOption<T>[]
  size?: 'sm' | 'md'
  fullWidth?: boolean
  className?: string
  tone?: 'brand' | 'eg' | 'fg'
}) {
  const activeTone =
    tone === 'eg' ? 'bg-eg text-white' : tone === 'fg' ? 'bg-fg text-white' : 'bg-brand text-white'
  return (
    <div
      className={cn(
        'inline-flex rounded-xl border border-line bg-canvas p-1',
        fullWidth && 'flex w-full',
        className,
      )}
    >
      {options.map((option) => {
        const Icon = option.icon
        const active = option.value === value
        return (
          <button
            key={option.value}
            type="button"
            disabled={option.disabled}
            onClick={() => onChange(option.value)}
            aria-pressed={active}
            className={cn(
              'inline-flex flex-1 items-center justify-center gap-1.5 rounded-lg font-semibold transition-all disabled:opacity-40',
              size === 'sm' ? 'h-7 px-2 text-[12px]' : 'h-9 px-3 text-[13px]',
              active ? cn(activeTone, 'shadow-sm') : 'text-muted hover:text-ink',
            )}
          >
            {Icon && <Icon className="h-4 w-4" strokeWidth={2.1} />}
            {option.label}
          </button>
        )
      })}
    </div>
  )
}

// ------------------------------------------------------------------
// Search, stepper
// ------------------------------------------------------------------
export function SearchInput({
  value,
  onValueChange,
  placeholder = 'Buscar…',
  className,
  autoFocus,
  onClear,
}: {
  value: string
  onValueChange: (value: string) => void
  placeholder?: string
  className?: string
  autoFocus?: boolean
  onClear?: () => void
}) {
  return (
    <div className={cn('relative', className)}>
      <Search className="pointer-events-none absolute left-3.5 top-1/2 h-[18px] w-[18px] -translate-y-1/2 text-faint" />
      <input
        value={value}
        autoFocus={autoFocus}
        onChange={(e) => onValueChange(e.target.value)}
        placeholder={placeholder}
        className="input pl-10 pr-10"
      />
      {value && (
        <button
          type="button"
          aria-label="Limpiar búsqueda"
          onClick={() => {
            onValueChange('')
            onClear?.()
          }}
          className="absolute right-2.5 top-1/2 flex h-6 w-6 -translate-y-1/2 items-center justify-center rounded-full text-faint hover:bg-canvas hover:text-ink"
        >
          <X className="h-3.5 w-3.5" />
        </button>
      )}
    </div>
  )
}

export function QuantityStepper({
  value,
  onChange,
  min = 0,
  max = 999,
  className,
}: {
  value: number
  onChange: (value: number) => void
  min?: number
  max?: number
  className?: string
}) {
  return (
    <div className={cn('inline-flex h-9 items-center rounded-lg border border-line bg-surface', className)}>
      <button
        type="button"
        aria-label="Disminuir"
        className="flex h-full w-8 items-center justify-center text-muted hover:text-ink disabled:opacity-30"
        disabled={value <= min}
        onClick={() => onChange(Math.max(min, round2(value - 1)))}
      >
        <Minus className="h-3.5 w-3.5" />
      </button>
      <input
        value={value}
        inputMode="numeric"
        onChange={(e) => {
          const n = Number(e.target.value.replace(',', '.'))
          if (Number.isFinite(n)) onChange(Math.min(max, Math.max(min, n)))
        }}
        className="w-9 bg-transparent text-center text-[13px] font-semibold tabular-nums outline-none"
      />
      <button
        type="button"
        aria-label="Aumentar"
        className="flex h-full w-8 items-center justify-center text-muted hover:text-ink disabled:opacity-30"
        disabled={value >= max}
        onClick={() => onChange(Math.min(max, round2(value + 1)))}
      >
        <Plus className="h-3.5 w-3.5" />
      </button>
    </div>
  )
}

// ------------------------------------------------------------------
// Chips (list editor)
// ------------------------------------------------------------------
export function ChipsInput({
  values,
  onChange,
  placeholder = 'Agregar…',
  suggestions = [],
  className,
}: {
  values: string[]
  onChange: (values: string[]) => void
  placeholder?: string
  suggestions?: string[]
  className?: string
}) {
  const [draft, setDraft] = useState('')
  const inputRef = useRef<HTMLInputElement>(null)
  const add = (raw: string) => {
    const items = raw
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean)
    if (!items.length) return
    const next = Array.from(new Set([...values, ...items]))
    onChange(next)
    setDraft('')
  }
  const unusedSuggestions = suggestions.filter((s) => !values.includes(s))
  return (
    <div className={cn('rounded-xl border border-line bg-surface p-2', className)}>
      <div className="flex flex-wrap gap-1.5">
        {values.map((value) => (
          <span
            key={value}
            className="inline-flex items-center gap-1 rounded-lg bg-brand-soft px-2 py-1 text-[12.5px] font-medium text-brand"
          >
            {value}
            <button
              type="button"
              aria-label={`Quitar ${value}`}
              onClick={() => onChange(values.filter((v) => v !== value))}
              className="rounded-full p-0.5 hover:bg-brand/15"
            >
              <X className="h-3 w-3" />
            </button>
          </span>
        ))}
        <input
          ref={inputRef}
          value={draft}
          onChange={(e) => setDraft(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === 'Enter' || e.key === ',') {
              e.preventDefault()
              add(draft)
            }
            if (e.key === 'Backspace' && !draft && values.length) {
              onChange(values.slice(0, -1))
            }
          }}
          onBlur={() => add(draft)}
          placeholder={placeholder}
          className="min-w-24 flex-1 bg-transparent px-1.5 py-1 text-[13px] outline-none placeholder:text-faint"
        />
      </div>
      {unusedSuggestions.length > 0 && (
        <div className="mt-2 flex flex-wrap gap-1 border-t border-line pt-2">
          {unusedSuggestions.slice(0, 8).map((s) => (
            <button
              key={s}
              type="button"
              onClick={() => onChange([...values, s])}
              className="rounded-md px-1.5 py-0.5 text-[11.5px] text-faint hover:bg-canvas hover:text-ink"
            >
              + {s}
            </button>
          ))}
        </div>
      )}
    </div>
  )
}
