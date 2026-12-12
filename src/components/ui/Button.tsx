import type { ButtonHTMLAttributes, ReactNode } from 'react'
import { Loader2, type LucideIcon } from 'lucide-react'
import { cn } from '../../lib/utils'

export type ButtonVariant = 'primary' | 'secondary' | 'soft' | 'ghost' | 'danger' | 'success' | 'outline' | 'dark'
export type ButtonSize = 'xs' | 'sm' | 'md' | 'lg' | 'icon'

const variants: Record<ButtonVariant, string> = {
  primary:
    'bg-brand text-brand-ink shadow-[0_10px_24px_-14px_var(--brand)] hover:brightness-[1.06] active:brightness-95',
  secondary:
    'border border-line bg-surface text-ink shadow-[0_1px_2px_rgba(15,23,42,0.04)] hover:border-line-strong hover:bg-raised',
  soft: 'bg-brand-soft text-brand hover:bg-brand-soft/80',
  ghost: 'text-muted hover:bg-brand-soft hover:text-ink',
  danger: 'bg-danger text-white shadow-[0_10px_24px_-14px_var(--danger)] hover:brightness-110',
  success: 'bg-eg text-white shadow-[0_10px_24px_-14px_var(--eg)] hover:brightness-110',
  outline: 'border border-line-strong bg-transparent text-ink hover:bg-brand-soft',
  dark: 'bg-ink text-canvas hover:opacity-90',
}

const sizes: Record<ButtonSize, string> = {
  xs: 'h-7 gap-1 rounded-lg px-2 text-[11.5px] font-semibold',
  sm: 'h-9 gap-1.5 rounded-xl px-3 text-[13px] font-semibold',
  md: 'h-11 gap-2 rounded-xl px-4 text-sm font-semibold',
  lg: 'h-12 gap-2 rounded-2xl px-5 text-[15px] font-semibold',
  icon: 'h-10 w-10 rounded-xl',
}

export function buttonClasses(
  variant: ButtonVariant = 'primary',
  size: ButtonSize = 'md',
  fullWidth = false,
  className?: string,
): string {
  return cn(
    'inline-flex select-none items-center justify-center whitespace-nowrap transition-all duration-150 focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-brand-ring disabled:pointer-events-none disabled:opacity-50',
    variants[variant],
    sizes[size],
    fullWidth && 'w-full',
    className,
  )
}

interface ButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: ButtonVariant
  size?: ButtonSize
  fullWidth?: boolean
  loading?: boolean
  leftIcon?: LucideIcon
  rightIcon?: LucideIcon
  children?: ReactNode
}

export function Button({
  variant = 'primary',
  size = 'md',
  fullWidth,
  loading,
  leftIcon: Left,
  rightIcon: Right,
  children,
  className,
  disabled,
  ...rest
}: ButtonProps) {
  return (
    <button
      type="button"
      className={buttonClasses(variant, size, fullWidth, className)}
      disabled={disabled || loading}
      {...rest}
    >
      {loading ? (
        <Loader2 className="h-4 w-4 animate-spin" strokeWidth={2.2} />
      ) : (
        Left && <Left className={size === 'xs' ? 'h-3.5 w-3.5' : size === 'lg' ? 'h-[18px] w-[18px]' : 'h-4 w-4'} strokeWidth={2.1} />
      )}
      {children}
      {Right && !loading && <Right className="h-4 w-4" strokeWidth={2.1} />}
    </button>
  )
}

interface IconButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  icon: LucideIcon
  label: string
  variant?: ButtonVariant
  size?: 'sm' | 'md' | 'lg'
}

export function IconButton({ icon: Icon, label, variant = 'ghost', size = 'md', className, ...rest }: IconButtonProps) {
  const dims = size === 'sm' ? 'h-8 w-8 rounded-lg' : size === 'lg' ? 'h-11 w-11 rounded-xl' : 'h-10 w-10 rounded-xl'
  return (
    <button
      type="button"
      aria-label={label}
      title={label}
      className={cn(
        'inline-flex shrink-0 items-center justify-center transition-colors focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-brand-ring disabled:opacity-50',
        variants[variant],
        dims,
        className,
      )}
      {...rest}
    >
      <Icon className={size === 'sm' ? 'h-4 w-4' : 'h-[18px] w-[18px]'} strokeWidth={2.1} />
    </button>
  )
}
