import { createContext, useCallback, useContext, useEffect, useId, useRef, useState, type ReactNode } from 'react'
import { createPortal } from 'react-dom'
import { X } from 'lucide-react'
import { cn } from '../../lib/utils'
import { lockBodyScroll, unlockBodyScroll } from '../../lib/scroll-lock'
import { Button } from './Button'

type ModalSize = 'sm' | 'md' | 'lg' | 'xl' | 'full'

const sizeClasses: Record<ModalSize, string> = {
  sm: 'sm:max-w-md',
  md: 'sm:max-w-xl',
  lg: 'sm:max-w-3xl',
  xl: 'sm:max-w-5xl',
  full: 'sm:max-w-[min(1100px,96vw)]',
}

export function Modal({
  open,
  onClose,
  title,
  description,
  children,
  footer,
  size = 'md',
  dismissible = true,
  hideClose = false,
  className,
  bodyClassName,
  headerExtra,
  icon: Icon,
}: {
  open: boolean
  onClose: () => void
  title?: ReactNode
  description?: ReactNode
  children: ReactNode
  footer?: ReactNode
  size?: ModalSize
  dismissible?: boolean
  hideClose?: boolean
  className?: string
  bodyClassName?: string
  headerExtra?: ReactNode
  icon?: React.ComponentType<{ className?: string; strokeWidth?: number }>
}) {
  const titleId = useId()
  const panelRef = useRef<HTMLDivElement>(null)
  const restoreRef = useRef<Element | null>(null)
  const onCloseRef = useRef(onClose)
  const dismissibleRef = useRef(dismissible)
  onCloseRef.current = onClose
  dismissibleRef.current = dismissible

  useEffect(() => {
    if (!open) return
    restoreRef.current = document.activeElement
    lockBodyScroll()
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && dismissibleRef.current) onCloseRef.current()
      if (e.key === 'Tab' && panelRef.current) {
        const focusables = panelRef.current.querySelectorAll<HTMLElement>(
          'button:not([disabled]), [href], input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])',
        )
        if (!focusables.length) return
        const first = focusables[0]
        const last = focusables[focusables.length - 1]
        if (e.shiftKey && document.activeElement === first) {
          e.preventDefault()
          last.focus()
        } else if (!e.shiftKey && document.activeElement === last) {
          e.preventDefault()
          first.focus()
        }
      }
    }
    document.addEventListener('keydown', onKey)
    const t = setTimeout(() => {
      const auto = panelRef.current?.querySelector<HTMLElement>('[data-autofocus]')
      if (auto) auto.focus()
      else panelRef.current?.focus()
    }, 60)
    return () => {
      document.removeEventListener('keydown', onKey)
      unlockBodyScroll()
      clearTimeout(t)
      ;(restoreRef.current as HTMLElement | null)?.focus?.()
    }
  }, [open])

  if (!open) return null

  return createPortal(
    <div className="fixed inset-0 z-[90] flex items-end justify-center sm:items-center sm:p-4">
      <div
        className="absolute inset-0 bg-[#060a14]/55 backdrop-blur-[3px] anim-fade"
        onClick={() => dismissible && onClose()}
        aria-hidden
      />
      <div
        ref={panelRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby={title ? titleId : undefined}
        tabIndex={-1}
        className={cn(
          'anim-pop relative flex max-h-[92dvh] w-full flex-col overflow-hidden rounded-t-[26px] border border-line bg-surface shadow-pop outline-none sm:rounded-[22px]',
          sizeClasses[size],
          size === 'full' && 'sm:max-h-[94dvh]',
          className,
        )}
      >
        {(title || !hideClose) && (
          <div className="flex items-start gap-3 border-b border-line px-5 pb-4 pt-4 sm:px-6">
            {Icon && (
              <div className="mt-0.5 flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-brand-soft text-brand">
                <Icon className="h-5 w-5" strokeWidth={2} />
              </div>
            )}
            <div className="min-w-0 flex-1">
              {title && (
                <h2 id={titleId} className="truncate text-[17px] font-bold text-ink">
                  {title}
                </h2>
              )}
              {description && <p className="mt-0.5 text-[13px] leading-relaxed text-muted">{description}</p>}
              {headerExtra}
            </div>
            {!hideClose && (
              <button
                type="button"
                onClick={onClose}
                aria-label="Cerrar"
                className="-mr-1.5 flex h-9 w-9 shrink-0 items-center justify-center rounded-xl text-muted transition-colors hover:bg-canvas hover:text-ink"
              >
                <X className="h-[18px] w-[18px]" />
              </button>
            )}
          </div>
        )}
        <div className={cn('min-h-0 flex-1 overflow-y-auto px-5 py-4 sm:px-6 sm:py-5', bodyClassName)}>{children}</div>
        {footer && (
          <div className="flex flex-wrap items-center justify-end gap-2 border-t border-line bg-surface px-5 py-3.5 pb-safe sm:px-6">
            {footer}
          </div>
        )}
      </div>
    </div>,
    document.body,
  )
}

// ------------------------------------------------------------------
// Confirm dialog (imperative)
// ------------------------------------------------------------------
interface ConfirmOptions {
  title: string
  description?: ReactNode
  confirmText?: string
  cancelText?: string
  tone?: 'danger' | 'primary'
  icon?: React.ComponentType<{ className?: string; strokeWidth?: number }>
}

const ConfirmContext = createContext<(options: ConfirmOptions) => Promise<boolean>>(async () => false)

export function ConfirmProvider({ children }: { children: ReactNode }) {
  const [options, setOptions] = useState<ConfirmOptions | null>(null)
  const resolver = useRef<((value: boolean) => void) | null>(null)

  const confirm = useCallback((opts: ConfirmOptions) => {
    setOptions(opts)
    return new Promise<boolean>((resolve) => {
      resolver.current = resolve
    })
  }, [])

  const close = (value: boolean) => {
    setOptions(null)
    resolver.current?.(value)
    resolver.current = null
  }

  return (
    <ConfirmContext.Provider value={confirm}>
      {children}
      <Modal
        open={Boolean(options)}
        onClose={() => close(false)}
        title={options?.title}
        description={options?.description}
        size="sm"
        icon={options?.icon}
        footer={
          <>
            <Button variant="secondary" onClick={() => close(false)}>
              {options?.cancelText || 'Cancelar'}
            </Button>
            <Button variant={options?.tone === 'danger' ? 'danger' : 'primary'} onClick={() => close(true)} autoFocus>
              {options?.confirmText || 'Confirmar'}
            </Button>
          </>
        }
      >
        {!options?.description && (
          <p className="text-sm leading-relaxed text-muted">
            Esta acción se aplicará de inmediato. Verifica la información antes de continuar.
          </p>
        )}
      </Modal>
    </ConfirmContext.Provider>
  )
}

export function useConfirm() {
  return useContext(ConfirmContext)
}

