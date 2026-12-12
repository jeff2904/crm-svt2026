import { createContext, useCallback, useContext, useMemo, useRef, useState, type ReactNode } from 'react'
import { createPortal } from 'react-dom'
import { CircleCheck, CircleX, Info, TriangleAlert, X } from 'lucide-react'
import { cn, uuid } from '../../lib/utils'

type ToastTone = 'success' | 'error' | 'info' | 'warning'

interface ToastItem {
  id: string
  title: string
  description?: string
  tone: ToastTone
  duration: number
}

interface ToastApi {
  push: (input: { title: string; description?: string; tone?: ToastTone; duration?: number }) => string
  success: (title: string, description?: string) => string
  error: (title: string, description?: string) => string
  info: (title: string, description?: string) => string
  warning: (title: string, description?: string) => string
  dismiss: (id: string) => void
}

const ToastContext = createContext<ToastApi | null>(null)

const toneIcon = {
  success: CircleCheck,
  error: CircleX,
  info: Info,
  warning: TriangleAlert,
}

const toneClass: Record<ToastTone, string> = {
  success: 'text-eg bg-eg-soft',
  error: 'text-danger bg-danger-soft',
  info: 'text-info bg-info-soft',
  warning: 'text-warn bg-warn-soft',
}

function ToastCard({ item, onClose }: { item: ToastItem; onClose: () => void }) {
  const Icon = toneIcon[item.tone]
  return (
    <div
      role="status"
      className="anim-fade-up pointer-events-auto flex w-[min(92vw,380px)] items-start gap-3 rounded-2xl border border-line bg-surface p-3.5 shadow-pop"
    >
      <div className={cn('flex h-9 w-9 shrink-0 items-center justify-center rounded-xl', toneClass[item.tone])}>
        <Icon className="h-[18px] w-[18px]" strokeWidth={2.2} />
      </div>
      <div className="min-w-0 flex-1 pt-0.5">
        <p className="text-[13.5px] font-semibold leading-snug text-ink">{item.title}</p>
        {item.description && <p className="mt-0.5 text-xs leading-relaxed text-muted">{item.description}</p>}
      </div>
      <button
        type="button"
        aria-label="Cerrar aviso"
        onClick={onClose}
        className="rounded-lg p-1 text-faint hover:bg-canvas hover:text-ink"
      >
        <X className="h-3.5 w-3.5" />
      </button>
    </div>
  )
}

export function ToastProvider({ children }: { children: ReactNode }) {
  const [toasts, setToasts] = useState<ToastItem[]>([])
  const timers = useRef(new Map<string, ReturnType<typeof setTimeout>>())

  const dismiss = useCallback((id: string) => {
    setToasts((prev) => prev.filter((t) => t.id !== id))
    const timer = timers.current.get(id)
    if (timer) clearTimeout(timer)
    timers.current.delete(id)
  }, [])

  const push = useCallback(
    (input: { title: string; description?: string; tone?: ToastTone; duration?: number }) => {
      const id = uuid()
      const item: ToastItem = {
        id,
        title: input.title,
        description: input.description,
        tone: input.tone ?? 'info',
        duration: input.duration ?? 4200,
      }
      setToasts((prev) => [...prev.slice(-3), item])
      const timer = setTimeout(() => dismiss(id), item.duration)
      timers.current.set(id, timer)
      return id
    },
    [dismiss],
  )

  const api = useMemo<ToastApi>(
    () => ({
      push,
      dismiss,
      success: (title, description) => push({ title, description, tone: 'success' }),
      error: (title, description) => push({ title, description, tone: 'error', duration: 6000 }),
      info: (title, description) => push({ title, description, tone: 'info' }),
      warning: (title, description) => push({ title, description, tone: 'warning', duration: 5500 }),
    }),
    [push, dismiss],
  )

  return (
    <ToastContext.Provider value={api}>
      {children}
      {createPortal(
        <div className="pointer-events-none fixed inset-x-0 top-3 z-[200] flex flex-col items-center gap-2 px-3 sm:left-auto sm:right-4 sm:top-4 sm:items-end">
          {toasts.map((item) => (
            <ToastCard key={item.id} item={item} onClose={() => dismiss(item.id)} />
          ))}
        </div>,
        document.body,
      )}
    </ToastContext.Provider>
  )
}

export function useToast(): ToastApi {
  const ctx = useContext(ToastContext)
  if (!ctx) throw new Error('useToast debe usarse dentro de ToastProvider')
  return ctx
}
