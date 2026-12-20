import { useEffect, useRef, useState } from 'react'
import { useParams } from 'react-router-dom'
import { toPng } from 'html-to-image'
import { ArrowLeft, Download, FileText, LockKeyhole, ShieldAlert } from 'lucide-react'
import {
  fetchPublicTicket,
  publicTicketOrder,
  publicTicketSettings,
  verifyPublicTicket,
  type PublicTicketResponse,
} from '../lib/public-ticket'
import { AvisoAbandono, TicketIngreso } from '../components/print/documents'
import { Button } from '../components/ui/Button'
import { Field, Input } from '../components/ui/Field'
import { Modal } from '../components/ui/Modal'
import { setLinkSettings } from '../lib/links'
import { formatDate } from '../lib/utils'

export default function TicketPublicPage() {
  const { token = '' } = useParams()
  const [data, setData] = useState<PublicTicketResponse | null | undefined>(undefined)
  const [error, setError] = useState<string | null>(null)
  const [docOpen, setDocOpen] = useState(false)
  const [docValue, setDocValue] = useState('')
  const [docError, setDocError] = useState<string | null>(null)
  const [verifying, setVerifying] = useState(false)
  const [pdfBusy, setPdfBusy] = useState(false)
  const sheetRef = useRef<HTMLDivElement>(null)

  useEffect(() => {
    let active = true
    setData(undefined)
    setError(null)
    fetchPublicTicket(token)
      .then((response) => {
        if (!active) return
        setData(response)
        if (response) setLinkSettings(publicTicketSettings(response.settings))
      })
      .catch((err) => {
        if (active) setError(err instanceof Error ? err.message : 'No se pudo consultar el ticket.')
      })
    return () => {
      active = false
    }
  }, [token])

  useEffect(() => {
    const blockMenu = (event: Event) => event.preventDefault()
    const blockKey = (event: KeyboardEvent) => {
      const key = event.key.toLowerCase()
      if (event.key === 'PrintScreen' || ((event.ctrlKey || event.metaKey) && (key === 'p' || key === 's'))) {
        event.preventDefault()
      }
    }
    document.addEventListener('contextmenu', blockMenu)
    document.addEventListener('dragstart', blockMenu)
    document.addEventListener('selectstart', blockMenu)
    document.addEventListener('keydown', blockKey)
    return () => {
      document.removeEventListener('contextmenu', blockMenu)
      document.removeEventListener('dragstart', blockMenu)
      document.removeEventListener('selectstart', blockMenu)
      document.removeEventListener('keydown', blockKey)
    }
  }, [])

  const settings = data ? publicTicketSettings(data.settings) : null
  const ticket = data?.ticket ? publicTicketOrder(data.ticket) : data?.abandonment ? publicTicketOrder(data.abandonment) : null
  const expired = Boolean(data?.expired)
  const outcome = data?.outcome || 'vigente'
  const docLabel =
    ticket?.client.docType === 'RUC' ? 'RUC registrado' : ticket?.client.docType === 'DNI' ? 'DNI registrado' : 'Documento registrado'

  const downloadPdf = async () => {
    const sheet = sheetRef.current
    if (!sheet || !ticket) return
    setPdfBusy(true)
    try {
      const png = await toPng(sheet, { pixelRatio: 2, backgroundColor: '#ffffff', cacheBust: true })
      const image = new Image()
      await new Promise<void>((resolve, reject) => {
        image.onload = () => resolve()
        image.onerror = () => reject(new Error('No se pudo generar el PDF.'))
        image.src = png
      })
      const { jsPDF } = await import('jspdf')
      const pdf = new jsPDF({ unit: 'mm', format: 'letter', orientation: 'portrait' })
      const pageWidth = pdf.internal.pageSize.getWidth()
      const pageHeight = pdf.internal.pageSize.getHeight()
      const ratio = image.height / image.width
      let width = pageWidth
      let height = width * ratio
      if (height > pageHeight) {
        height = pageHeight
        width = height / ratio
      }
      pdf.addImage(png, 'PNG', (pageWidth - width) / 2, 0, width, height, undefined, 'FAST')
      pdf.save(`${expired ? 'abandono' : 'ticket'}-${ticket.folio}.pdf`)
    } catch (err) {
      setError(err instanceof Error ? err.message : 'No se pudo generar el PDF.')
    } finally {
      setPdfBusy(false)
    }
  }

  const requestPdf = () => {
    setDocValue('')
    setDocError(null)
    setError(null)
    setDocOpen(true)
  }

  const confirmDocument = async () => {
    if (!docValue.trim()) {
      setDocError('Ingresa el documento registrado.')
      return
    }
    setVerifying(true)
    setDocError(null)
    try {
      const ok = await verifyPublicTicket(token, docValue)
      if (!ok) {
        setDocError('El documento no coincide con el registrado.')
        return
      }
      setDocOpen(false)
      await downloadPdf()
    } catch (err) {
      setDocError(err instanceof Error ? err.message : 'No se pudo validar el documento.')
    } finally {
      setVerifying(false)
    }
  }

  const header = (
    <header className="mb-4 flex items-center gap-3">
      <div className="flex h-11 w-11 items-center justify-center rounded-2xl bg-brand font-display text-lg font-extrabold text-white">
        {settings?.business.name?.slice(0, 1) || 'S'}
      </div>
      <div className="min-w-0 flex-1">
        <p className="truncate font-display text-[15px] font-extrabold text-ink">
          {settings?.business.name || 'SERVITEC R&J'}
        </p>
        <p className="truncate text-[11px] text-muted">Ticket de recepción</p>
      </div>
      <a
        href="/"
        className="inline-flex items-center gap-1 rounded-lg border border-line bg-surface px-2.5 py-1.5 text-[11px] font-semibold text-muted hover:text-ink"
      >
        <ArrowLeft className="h-3.5 w-3.5" /> Inicio
      </a>
    </header>
  )

  return (
    <div className="min-h-dvh select-none bg-canvas [-webkit-touch-callout:none]">
      <div className="mx-auto max-w-5xl px-3 py-5 pb-12 sm:px-6">
        {header}

        {data === undefined && !error && (
          <div className="card p-6 text-center">
            <FileText className="mx-auto h-8 w-8 text-brand" />
            <p className="mt-3 text-[13px] font-semibold text-ink">Consultando el ticket…</p>
          </div>
        )}

        {(error || data === null) && (
          <div className="card p-6 text-center">
            <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl bg-warn-soft text-warn">
              <ShieldAlert className="h-6 w-6" />
            </div>
            <h1 className="mt-3 font-display text-[20px] font-extrabold text-ink">Ticket no disponible</h1>
            <p className="mt-1 text-[12.5px] leading-relaxed text-muted">
              {error || 'El enlace no existe, venció o la orden no tiene ticket público.'}
            </p>
          </div>
        )}

        {data && ticket && settings && outcome === 'vigente' && !expired && (
          <>
            <div className="mb-3 rounded-xl border border-line bg-surface px-4 py-3 text-[11.5px] leading-relaxed text-muted">
              Documento privado. Para descargar el PDF debes validar el documento registrado en la recepción.
            </div>
            <div className="overflow-x-auto pb-2">
              <div ref={sheetRef} className="svt-public-sheet mx-auto bg-white shadow-sm">
                <TicketIngreso order={ticket} settings={settings} format="letter" />
              </div>
            </div>
            <div className="mt-4 flex flex-wrap justify-center gap-2">
              <Button leftIcon={Download} loading={pdfBusy} onClick={requestPdf}>
                Descargar PDF
              </Button>
              <a
                href={`/s/${token}`}
                className="inline-flex h-11 items-center gap-2 rounded-xl border border-line bg-surface px-4 text-sm font-semibold text-ink"
              >
                Ver seguimiento
              </a>
            </div>
          </>
        )}

        {data && ticket && settings && outcome === 'abandonado' && (
          <>
            <div className="mb-3 rounded-xl border border-danger/30 bg-danger-soft px-4 py-3 text-[12px] leading-relaxed text-danger">
              <p className="flex items-center gap-2 font-bold">
                <ShieldAlert className="h-4 w-4" /> Producto declarado en abandono
              </p>
              <p className="mt-1">
                El plazo de {data.settings?.operation?.abandonmentDays || 30} días calendario venció el{' '}
                {data.expiresAt ? formatDate(data.expiresAt) : '—'}. El ticket completo ya no está disponible.
              </p>
            </div>
            <div className="mb-3 rounded-xl border border-line bg-surface px-4 py-3 text-[11.5px] leading-relaxed text-muted">
              Para descargar el PDF de abandono debes validar el documento registrado en la recepción.
            </div>
            <div className="overflow-x-auto pb-2">
              <div ref={sheetRef} className="svt-public-sheet mx-auto bg-white shadow-sm">
                <AvisoAbandono order={ticket} settings={settings} format="letter" />
              </div>
            </div>
            <div className="mt-4 flex flex-wrap justify-center gap-2">
              <Button leftIcon={Download} loading={pdfBusy} onClick={requestPdf}>
                Descargar PDF de abandono
              </Button>
              <a
                href={`/s/${token}`}
                className="inline-flex h-11 items-center gap-2 rounded-xl border border-line bg-surface px-4 text-sm font-semibold text-ink"
              >
                Ver seguimiento
              </a>
            </div>
          </>
        )}

        {data && outcome !== 'vigente' && outcome !== 'abandonado' && (
          <div className="card p-6 text-center">
            <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl bg-canvas text-muted">
              <FileText className="h-6 w-6" />
            </div>
            <h1 className="mt-3 font-display text-[20px] font-extrabold text-ink">
              {outcome === 'entregado' ? 'Servicio entregado' : 'Servicio cancelado'}
            </h1>
            <p className="mt-1 text-[12.5px] leading-relaxed text-muted">
              El ticket público venció el {data.expiresAt ? formatDate(data.expiresAt) : '—'} y la orden ya fue cerrada.
            </p>
            <a
              href={`/s/${token}`}
              className="mt-4 inline-flex h-11 items-center gap-2 rounded-xl border border-line bg-surface px-4 text-sm font-semibold text-ink"
            >
              Ver seguimiento
            </a>
          </div>
        )}

        {error && data && <p className="mt-3 text-center text-[11px] text-danger">{error}</p>}

        {/* No se puede impedir una captura del sistema; se desactivan las acciones del navegador. */}
        <p className="mt-5 flex items-center justify-center gap-1.5 text-center text-[10.5px] text-faint">
          <LockKeyhole className="h-3.5 w-3.5" /> Enlace privado · no compartas capturas de este documento
        </p>
      </div>

      <Modal
        open={docOpen}
        onClose={() => setDocOpen(false)}
        title="Validar documento"
        description="Ingresa el documento registrado en la recepción para descargar el PDF."
        size="sm"
        footer={
          <>
            <Button variant="secondary" onClick={() => setDocOpen(false)}>
              Cancelar
            </Button>
            <Button loading={verifying} onClick={() => void confirmDocument()}>
              Descargar PDF
            </Button>
          </>
        }
      >
        <div className="space-y-3">
          <Field label={docLabel} required>
            <Input
              value={docValue}
              onChange={(event) => setDocValue(event.target.value)}
              inputMode="numeric"
              autoComplete="off"
              placeholder={ticket?.client.docType === 'RUC' ? 'RUC de la empresa' : 'DNI registrado'}
            />
          </Field>
          {docError && <p className="text-[11px] text-danger">{docError}</p>}
        </div>
      </Modal>
    </div>
  )
}
