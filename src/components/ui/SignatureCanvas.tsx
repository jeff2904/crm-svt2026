import { forwardRef, useEffect, useImperativeHandle, useRef, useState } from 'react'
import SignaturePadLib from 'signature_pad'
import { Check, Eraser, PenLine } from 'lucide-react'
import { cn } from '../../lib/utils'

export interface SignaturePadHandle {
  clear: () => void
  isEmpty: () => boolean
  toDataURL: () => string | null
}

interface SignatureCanvasProps {
  onChange?: (dataUrl: string | null) => void
  onConfirm?: (dataUrl: string | null) => void
  height?: number
  className?: string
  penColor?: string
  disabled?: boolean
  label?: string
  hint?: string
  showClear?: boolean
}

export const SignatureCanvas = forwardRef<SignaturePadHandle, SignatureCanvasProps>(function SignatureCanvas(
  {
    onChange,
    onConfirm,
    height = 180,
    className,
    penColor = '#101828',
    disabled,
    label = 'Firma del cliente',
    hint = 'Firme dentro del recuadro con el dedo o el mouse.',
    showClear = true,
  },
  ref,
) {
  const canvasRef = useRef<HTMLCanvasElement>(null)
  const padRef = useRef<SignaturePadLib | null>(null)
  const [empty, setEmpty] = useState(true)

  const commit = () => {
    const pad = padRef.current
    if (!pad) return
    const isEmpty = pad.isEmpty()
    setEmpty(isEmpty)
    onChange?.(isEmpty ? null : pad.toDataURL('image/png'))
  }

  const confirmSignature = () => {
    const pad = padRef.current
    if (!pad) return
    const isEmpty = pad.isEmpty()
    setEmpty(isEmpty)
    const url = isEmpty ? null : pad.toDataURL('image/png')
    onChange?.(url)
    onConfirm?.(url)
  }

  useEffect(() => {
    const canvas = canvasRef.current
    if (!canvas) return
    const onRelease = () => commit()
    canvas.addEventListener('pointerup', onRelease)
    canvas.addEventListener('mouseup', onRelease)
    canvas.addEventListener('touchend', onRelease)
    return () => {
      canvas.removeEventListener('pointerup', onRelease)
      canvas.removeEventListener('mouseup', onRelease)
      canvas.removeEventListener('touchend', onRelease)
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [onChange])

  useEffect(() => {
    const canvas = canvasRef.current
    if (!canvas) return
    const ratio = Math.max(window.devicePixelRatio || 1, 1)
    const init = () => {
      const rect = canvas.getBoundingClientRect()
      const data = padRef.current && !padRef.current.isEmpty() ? padRef.current.toData() : null
      canvas.width = Math.max(1, Math.floor(rect.width * ratio))
      canvas.height = Math.max(1, Math.floor(height * ratio))
      canvas.getContext('2d')?.scale(ratio, ratio)
      if (!padRef.current) {
        padRef.current = new SignaturePadLib(canvas, {
          backgroundColor: 'rgba(255,255,255,0)',
          penColor,
          minWidth: 0.8,
          maxWidth: 2.6,
          throttle: 8,
        })
        padRef.current.addEventListener('end', () => {
          const isEmtpy = padRef.current?.isEmpty() ?? true
          setEmpty(isEmtpy)
          onChange?.(isEmtpy ? null : (padRef.current?.toDataURL('image/png') ?? null))
        })
      } else {
        padRef.current.clear()
        if (data) {
          padRef.current.fromData(data)
          setEmpty(false)
        }
      }
    }
    init()
    const observer = new ResizeObserver(() => {
      if (padRef.current?.isEmpty()) init()
    })
    observer.observe(canvas)
    return () => observer.disconnect()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [height, penColor])

  useImperativeHandle(ref, () => ({
    clear() {
      padRef.current?.clear()
      setEmpty(true)
      onChange?.(null)
    },
    isEmpty() {
      return padRef.current?.isEmpty() ?? true
    },
    toDataURL() {
      if (!padRef.current || padRef.current.isEmpty()) return null
      return padRef.current.toDataURL('image/png')
    },
  }))

  return (
    <div className={cn('overflow-hidden rounded-2xl border border-line bg-surface', className)}>
      <div className="flex items-center justify-between gap-2 border-b border-line px-3 py-2">
        <div className="flex items-center gap-1.5 text-[12px] font-semibold text-muted">
          <PenLine className="h-3.5 w-3.5" />
          {label}
        </div>
        <div className="flex items-center gap-1">
          {!disabled && (
            <button
              type="button"
              onClick={confirmSignature}
              className="inline-flex items-center gap-1 rounded-lg px-2 py-1 text-[11.5px] font-semibold text-brand transition-colors hover:bg-brand-soft"
            >
              <Check className="h-3.5 w-3.5" />
              Usar firma
            </button>
          )}
          {showClear && (
            <button
              type="button"
              onClick={() => {
                padRef.current?.clear()
                setEmpty(true)
                onChange?.(null)
              }}
              disabled={disabled || empty}
              className="inline-flex items-center gap-1 rounded-lg px-2 py-1 text-[11.5px] font-semibold text-faint transition-colors hover:bg-canvas hover:text-ink disabled:opacity-40"
            >
              <Eraser className="h-3.5 w-3.5" />
              Limpiar
            </button>
          )}
        </div>
      </div>
      <div className="relative bg-white" style={{ height }}>
        <canvas
          ref={canvasRef}
          className={cn('absolute inset-0 h-full w-full touch-none', disabled && 'pointer-events-none')}
          style={{ width: '100%', height }}
        />
        {empty && (
          <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center gap-1 text-center">
            <PenLine className="h-5 w-5 text-[#c3cad8]" />
            <p className="text-[12px] font-medium text-[#9aa5b8]">Firme aquí</p>
          </div>
        )}
        <div className="pointer-events-none absolute inset-x-6 bottom-3 border-b border-dashed border-[#c9d1df]" />
      </div>
      {hint && <p className="border-t border-line px-3 py-1.5 text-[11px] text-faint">{hint}</p>}
    </div>
  )
})
