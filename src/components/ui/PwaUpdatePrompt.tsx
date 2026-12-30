import { useEffect, useRef } from 'react'
import { RefreshCw, X } from 'lucide-react'
import { useRegisterSW } from 'virtual:pwa-register/react'
import { Button } from './Button'

export function PwaUpdatePrompt() {
  const registrationRef = useRef<ServiceWorkerRegistration | null>(null)
  const {
    needRefresh: [needRefresh, setNeedRefresh],
    updateServiceWorker,
  } = useRegisterSW({
    immediate: true,
    onRegisteredSW(_url, registration) {
      registrationRef.current = registration ?? null
    },
    onRegisterError(error) {
      console.error('No se pudo registrar el service worker', error)
    },
  })

  useEffect(() => {
    const check = () => {
      if (document.visibilityState === 'visible' && navigator.onLine) {
        void registrationRef.current?.update().catch(() => undefined)
      }
    }
    window.addEventListener('focus', check)
    document.addEventListener('visibilitychange', check)
    return () => {
      window.removeEventListener('focus', check)
      document.removeEventListener('visibilitychange', check)
    }
  }, [])

  if (!needRefresh) return null

  return (
    <div className="fixed inset-x-0 top-3 z-[110] mx-auto w-[calc(100%-1.5rem)] max-w-xl px-3">
      <div className="flex flex-wrap items-start gap-3 rounded-2xl border border-brand/25 bg-surface p-3.5 shadow-pop">
        <div className="mt-0.5 flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-brand-soft text-brand">
          <RefreshCw className="h-4.5 w-4.5" />
        </div>
        <div className="min-w-0 flex-1">
          <p className="text-[12.5px] font-bold text-ink">Nueva versión disponible</p>
          <p className="mt-0.5 text-[11px] leading-relaxed text-muted">
            Hay mejoras listas para instalarse. Guarda tus cambios antes de actualizar.
          </p>
          <div className="mt-2.5 flex flex-wrap items-center gap-2">
            <Button size="sm" leftIcon={RefreshCw} onClick={() => void updateServiceWorker(true)}>
              Actualizar ahora
            </Button>
            <Button size="sm" variant="ghost" onClick={() => setNeedRefresh(false)}>
              Más tarde
            </Button>
          </div>
        </div>
        <button
          type="button"
          onClick={() => setNeedRefresh(false)}
          aria-label="Cerrar aviso de actualización"
          className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg text-muted hover:bg-canvas hover:text-ink"
        >
          <X className="h-4 w-4" />
        </button>
      </div>
    </div>
  )
}
