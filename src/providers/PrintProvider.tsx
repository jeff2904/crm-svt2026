import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from 'react'
import { createPortal } from 'react-dom'
import { useLocation } from 'react-router-dom'
import { toPng } from 'html-to-image'
import { Copy, Download, MessageCircle, Printer, Share2 } from 'lucide-react'
import type { PrintFormat } from '../lib/types'
import { Button } from '../components/ui/Button'
import { Field, Input, Segmented } from '../components/ui/Field'
import { Modal } from '../components/ui/Modal'
import { useToast } from '../components/ui/Toast'
import { openWhatsApp } from '../lib/links'
import { copyText, downloadDataUrl } from '../lib/utils'
import { PRINT_FORMAT_META } from '../lib/constants'

export interface PrintRequest {
  title: string
  subtitle?: string
  formats?: PrintFormat[]
  initialFormat?: PrintFormat
  render: (format: PrintFormat) => ReactNode
  whatsapp?: { phone: string; text: string; country?: string }
  fileName?: string
}

interface PrintContextValue {
  openPrint: (request: PrintRequest) => void
}

const PrintContext = createContext<PrintContextValue | null>(null)

function pageCss(format: PrintFormat): string {
  if (format === 'letter') return '@page { size: letter portrait; margin: 0; } html, body { width: auto; }'
  if (format === '58') return '@page { size: 58mm auto; margin: 0; } html, body { width: 58mm; }'
  return '@page { size: 80mm auto; margin: 0; } html, body { width: 80mm; }'
}

/** Nombre sugerido para "Guardar como PDF" y para identificar el documento. */
function printableFileName(title: string, format: PrintFormat): string {
  const suffix = format === 'letter' ? '' : ` - ${format === '58' ? '58mm' : '80mm'}`
  return (
    `${title}${suffix}`
      .replace(/[\\/:*?"<>|]+/g, '-')
      .replace(/\s+/g, ' ')
      .trim()
      .slice(0, 120) || 'documento'
  )
}

function PrintPreview({ node, format }: { node: ReactNode; format: PrintFormat }) {
  const wrapRef = useRef<HTMLDivElement>(null)
  const innerRef = useRef<HTMLDivElement>(null)
  const [scale, setScale] = useState(1)
  const [height, setHeight] = useState(0)

  useLayoutEffect(() => {
    const wrap = wrapRef.current
    const inner = innerRef.current
    if (!wrap || !inner) return
    const measure = () => {
      const available = wrap.clientWidth - 24
      const width = inner.scrollWidth || 1
      const s = Math.min(1, available / width)
      setScale(s)
      setHeight(inner.scrollHeight * s)
    }
    measure()
    const timer = setTimeout(measure, 120)
    return () => clearTimeout(timer)
  }, [node, format])

  return (
    <div ref={wrapRef} className="max-h-[50vh] overflow-auto rounded-xl border border-line bg-[#e8ebf3] p-3">
      <div style={{ height: height || undefined }} className="relative">
        <div
          ref={innerRef}
          style={{ transform: `scale(${scale})`, transformOrigin: 'top left', width: 'max-content' }}
          className="shadow-[0_20px_50px_-20px_rgba(0,0,0,0.4)]"
        >
          {node}
        </div>
      </div>
    </div>
  )
}

export function PrintProvider({ children }: { children: ReactNode }) {
  const location = useLocation()
  const [request, setRequest] = useState<PrintRequest | null>(null)
  const [format, setFormat] = useState<PrintFormat>('80')
  const [printing, setPrinting] = useState<{ format: PrintFormat; node: ReactNode; key: number; title: string } | null>(null)
  const [busy, setBusy] = useState<'png' | 'share' | null>(null)
  const captureRef = useRef<HTMLDivElement>(null)
  const toast = useToast()

  // El modal es global: si el usuario cambia de pantalla mientras estaba abierto,
  // debe cerrarse para no dejar el scroll del documento bloqueado.
  useEffect(() => {
    setRequest(null)
    setPrinting(null)
  }, [location.pathname])

  const openPrint = useCallback((req: PrintRequest) => {
    setRequest(req)
    setFormat(req.initialFormat || req.formats?.[0] || '80')
  }, [])

  useEffect(() => {
    if (!printing) return
    const previousTitle = document.title
    // Chrome/Edge usan document.title como nombre sugerido al Guardar como PDF.
    document.title = printing.title
    const style = document.createElement('style')
    style.id = 'svt-print-page-style'
    style.textContent = pageCss(printing.format)
    document.head.appendChild(style)
    document.body.classList.add('svt-printing')

    let done = false
    const cleanup = () => {
      if (done) return
      done = true
      document.title = previousTitle
      document.getElementById('svt-print-page-style')?.remove()
      document.body.classList.remove('svt-printing')
      setPrinting(null)
      window.removeEventListener('afterprint', cleanup)
    }
    window.addEventListener('afterprint', cleanup)
    const trigger = setTimeout(() => {
      try {
        window.print()
      } catch {
        cleanup()
      }
    }, 320)
    const fallback = setTimeout(cleanup, 90_000)
    return () => {
      clearTimeout(trigger)
      clearTimeout(fallback)
      document.title = previousTitle
      window.removeEventListener('afterprint', cleanup)
      document.getElementById('svt-print-page-style')?.remove()
      document.body.classList.remove('svt-printing')
    }
  }, [printing])

  const formats = request?.formats?.length ? request.formats : (['80', '58', 'letter'] as PrintFormat[])
  const node = request ? request.render(format) : null

  const capture = async (): Promise<string | null> => {
    const host = captureRef.current
    if (!host) return null
    // Importante: capturamos la hoja, no el contenedor fuera de pantalla.
    // El contenedor tiene left:-30000px y html-to-image clonaría esa posición,
    // generando un PNG completamente en blanco.
    const target = host.querySelector<HTMLElement>('.svt-print-sheet') ?? host
    return toPng(target, {
      pixelRatio: format === 'letter' ? 1.8 : 3.4,
      backgroundColor: '#ffffff',
      cacheBust: true,
      skipFonts: false,
      width: target.offsetWidth,
      height: target.offsetHeight,
    })
  }

  const safeName = (request?.fileName || request?.title || 'documento')
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '')

  const handlePng = async () => {
    setBusy('png')
    try {
      const dataUrl = await capture()
      if (!dataUrl) throw new Error('No se pudo generar la imagen')
      await downloadDataUrl(`${safeName}-${format}.png`, dataUrl)
      toast.success('Imagen descargada', 'Puedes adjuntarla en WhatsApp o guardarla.')
    } catch (error) {
      toast.error('No se pudo generar la imagen', error instanceof Error ? error.message : undefined)
    } finally {
      setBusy(null)
    }
  }

  const handleShare = async () => {
    setBusy('share')
    try {
      const dataUrl = await capture()
      if (!dataUrl) throw new Error('No se pudo generar la imagen')
      const blob = await (await fetch(dataUrl)).blob()
      const file = new File([blob], `${safeName}-${format}.png`, { type: 'image/png' })
      const shareData: ShareData = { files: [file], title: request?.title, text: request?.whatsapp?.text }
      if (navigator.canShare?.(shareData)) {
        await navigator.share(shareData)
      } else {
        await downloadDataUrl(`${safeName}-${format}.png`, dataUrl)
        if (request?.whatsapp) {
          openWhatsApp(request.whatsapp.phone, request.whatsapp.text || '', request.whatsapp.country)
        }
        toast.info('Imagen descargada', 'Adjúntala manualmente en WhatsApp.')
      }
    } catch (error) {
      if ((error as Error)?.name !== 'AbortError') {
        toast.error('No se pudo compartir', error instanceof Error ? error.message : undefined)
      }
    } finally {
      setBusy(null)
    }
  }

  const value = useMemo<PrintContextValue>(() => ({ openPrint }), [openPrint])

  return (
    <PrintContext.Provider value={value}>
      {children}

      {request && (
        <Modal
          open
          onClose={() => setRequest(null)}
          title={request.title}
          description={request.subtitle}
          size="xl"
          icon={Printer}
          footer={
            <>
              <Button variant="ghost" onClick={() => setRequest(null)} className="mr-auto">
                Cerrar
              </Button>
              <Button variant="secondary" leftIcon={Download} loading={busy === 'png'} onClick={handlePng}>
                PNG
              </Button>
              {typeof navigator !== 'undefined' && typeof navigator.share === 'function' && (
                <Button variant="secondary" leftIcon={Share2} loading={busy === 'share'} onClick={handleShare}>
                  Compartir
                </Button>
              )}
              {request.whatsapp && (
                <Button
                  variant="success"
                  leftIcon={MessageCircle}
                  onClick={() => openWhatsApp(request.whatsapp!.phone, request.whatsapp!.text, request.whatsapp!.country)}
                >
                  WhatsApp
                </Button>
              )}
              <Button
                leftIcon={Printer}
                onClick={() => {
                  if (!request) return
                  setPrinting({
                    format,
                    node: request.render(format),
                    key: Date.now(),
                    title: printableFileName(request.title, format),
                  })
                }}
              >
                Imprimir
              </Button>
            </>
          }
        >
          <div className="space-y-3">
            {request.whatsapp?.phone && (
              <div className="flex flex-col gap-2 rounded-xl border border-line bg-canvas/60 p-3 sm:flex-row sm:items-end">
                <Field label="Número del cliente" hint="No editable. Cópialo para escribirle por WhatsApp." className="min-w-0 flex-1">
                  <Input readOnly value={request.whatsapp.phone} className="font-mono" />
                </Field>
                <Button
                  variant="secondary"
                  leftIcon={Copy}
                  onClick={async () => {
                    const ok = await copyText(request.whatsapp!.phone)
                    if (ok) toast.success('Número copiado')
                    else toast.error('No se pudo copiar el número')
                  }}
                >
                  Copiar número
                </Button>
              </div>
            )}
            <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
              <Segmented
                value={format}
                onChange={(v) => setFormat(v as PrintFormat)}
                options={formats.map((f) => ({ value: f, label: PRINT_FORMAT_META[f].label }))}
                className="sm:max-w-md"
              />
              <p className="text-[11.5px] text-faint">El formato se aplica al imprimir.</p>
            </div>
            <PrintPreview node={node} format={format} />
            <p className="rounded-xl bg-canvas px-3 py-2 text-[11.5px] leading-relaxed text-muted">
              {format === 'letter'
                ? 'Tamaño Carta: ideal para constancias formales. En el diálogo de impresión elige papel Carta o A4 y escala 100%.'
                : 'Tiketera térmica: en el diálogo de impresión elige la impresora térmica y escala 100%. El ancho se ajusta a 58 mm u 80 mm.'}
            </p>
            <p className="text-[10.5px] text-faint">
              Al guardar como PDF se sugerirá: <span className="font-mono text-muted">{printableFileName(request.title, format)}.pdf</span>
            </p>
          </div>

          <div
            ref={captureRef}
            aria-hidden
            style={{ position: 'fixed', left: '-30000px', top: 0, width: 'max-content', pointerEvents: 'none', zIndex: -1 }}
          >
            {request.render(format)}
          </div>
        </Modal>
      )}

      {printing &&
        typeof document !== 'undefined' &&
        (() => {
          const host = document.getElementById('print-root')
          if (!host) return null
          return createPortal(<div key={printing.key}>{printing.node}</div>, host)
        })()}
    </PrintContext.Provider>
  )
}

export function usePrint() {
  const ctx = useContext(PrintContext)
  if (!ctx) throw new Error('usePrint debe usarse dentro de PrintProvider')
  return ctx
}
