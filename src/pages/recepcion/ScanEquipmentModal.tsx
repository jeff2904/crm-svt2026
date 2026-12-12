import { useEffect, useRef, useState } from 'react'
import { Camera, CameraOff, Loader2, QrCode, ScanLine, Search } from 'lucide-react'
import { Modal } from '../../components/ui/Modal'
import { Button } from '../../components/ui/Button'
import { Field, Input } from '../../components/ui/Field'

interface DetectedBarcode {
  rawValue: string
}

type BarcodeDetectorCtor = new (options?: { formats?: string[] }) => {
  detect: (source: ImageBitmapSource | HTMLVideoElement) => Promise<DetectedBarcode[]>
}

function getDetector(): BarcodeDetectorCtor | null {
  if (typeof window === 'undefined') return null
  const ctor = (window as unknown as { BarcodeDetector?: BarcodeDetectorCtor }).BarcodeDetector
  return ctor || null
}

export function extractEquipmentCode(raw: string): string {
  const value = raw.trim()
  const match = value.match(/EQ-\d{4}-\d{1,8}/i)
  if (match) return match[0].toUpperCase()
  const hash = value.match(/#\/e\/([^/?#]+)/)
  if (hash) return decodeURIComponent(hash[1]).toUpperCase()
  return value.toUpperCase()
}

export function ScanEquipmentModal({
  open,
  onClose,
  onFound,
}: {
  open: boolean
  onClose: () => void
  onFound: (code: string) => void
}) {
  const [code, setCode] = useState('')
  const [scanning, setScanning] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const videoRef = useRef<HTMLVideoElement>(null)
  const streamRef = useRef<MediaStream | null>(null)
  const rafRef = useRef<number | null>(null)

  const stop = () => {
    if (rafRef.current) cancelAnimationFrame(rafRef.current)
    rafRef.current = null
    streamRef.current?.getTracks().forEach((track) => track.stop())
    streamRef.current = null
    setScanning(false)
  }

  useEffect(() => {
    if (!open) {
      stop()
      setCode('')
      setError(null)
    }
    return () => stop()
  }, [open])

  const start = async () => {
    setError(null)
    const Detector = getDetector()
    if (!Detector) {
      setError('Este navegador no tiene escáner QR integrado. Ingresa el código manualmente.')
      return
    }
    if (!navigator.mediaDevices?.getUserMedia) {
      setError('No se pudo acceder a la cámara. Ingresa el código manualmente.')
      return
    }
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: 'environment' } })
      streamRef.current = stream
      if (videoRef.current) {
        videoRef.current.srcObject = stream
        await videoRef.current.play()
      }
      setScanning(true)
      const detector = new Detector({ formats: ['qr_code'] })
      const loop = async () => {
        if (!videoRef.current || !streamRef.current) return
        try {
          const found = await detector.detect(videoRef.current)
          if (found.length && found[0]?.rawValue) {
            const detected = extractEquipmentCode(found[0].rawValue)
            stop()
            onFound(detected)
            onClose()
            return
          }
        } catch {
          /* frame no listo */
        }
        rafRef.current = requestAnimationFrame(() => void loop())
      }
      void loop()
    } catch {
      setError('No se pudo iniciar la cámara. Revisa los permisos o ingresa el código manualmente.')
      stop()
    }
  }

  const submit = () => {
    const clean = extractEquipmentCode(code)
    if (!clean) return
    onFound(clean)
    onClose()
  }

  return (
    <Modal
      open={open}
      onClose={onClose}
      title="Escanear equipo"
      description="Escanea la etiqueta QR del activo (EQ-2026-0001) o ingresa el código manualmente."
      size="sm"
      icon={ScanLine}
      footer={
        <>
          <Button variant="secondary" onClick={onClose}>
            Cancelar
          </Button>
          <Button leftIcon={Search} onClick={submit} disabled={!code.trim()}>
            Buscar equipo
          </Button>
        </>
      }
    >
      <div className="space-y-3">
        <div className="relative overflow-hidden rounded-2xl border border-line bg-[#0b1220]">
          <video ref={videoRef} className="aspect-[4/3] w-full object-cover" muted playsInline />
          {!scanning && (
            <div className="absolute inset-0 flex flex-col items-center justify-center gap-2 text-center text-white">
              <div className="flex h-14 w-14 items-center justify-center rounded-2xl bg-white/10">
                <QrCode className="h-7 w-7" />
              </div>
              <p className="max-w-[240px] text-[12px] text-white/70">
                Apunta la cámara al QR de la etiqueta del equipo.
              </p>
            </div>
          )}
          {scanning && (
            <>
              <div className="pointer-events-none absolute inset-0 flex items-center justify-center">
                <div className="h-40 w-40 rounded-2xl border-2 border-white/80 shadow-[0_0_0_999px_rgba(6,10,20,0.45)]" />
              </div>
              <div className="absolute left-1/2 top-1/2 h-0.5 w-36 -translate-x-1/2 -translate-y-1/2 animate-pulse bg-emerald-400" />
            </>
          )}
          <div className="absolute bottom-2 right-2">
            {scanning ? (
              <Button size="xs" variant="danger" leftIcon={CameraOff} onClick={stop}>
                Detener
              </Button>
            ) : (
              <Button size="xs" leftIcon={Camera} onClick={start}>
                Activar cámara
              </Button>
            )}
          </div>
        </div>

        {scanning && (
          <p className="flex items-center justify-center gap-1.5 text-[11.5px] text-muted">
            <Loader2 className="h-3.5 w-3.5 animate-spin" /> Buscando un código QR…
          </p>
        )}
        {error && (
          <p className="rounded-xl border border-warn/30 bg-warn-soft px-3 py-2 text-[11.5px] font-medium text-warn">
            {error}
          </p>
        )}

        <Field label="Código del equipo" hint="Ejemplo: EQ-2026-0001">
          <Input
            value={code}
            onChange={(e) => setCode(e.target.value.toUpperCase())}
            placeholder="EQ-2026-0001"
            className="font-mono"
            onKeyDown={(e) => {
              if (e.key === 'Enter') submit()
            }}
            autoFocus
          />
        </Field>
      </div>
    </Modal>
  )
}
