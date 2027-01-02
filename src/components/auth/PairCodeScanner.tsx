import { useEffect, useRef, useState } from 'react'
import { Camera, CameraOff, Loader2, QrCode, ScanLine } from 'lucide-react'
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

export function PairCodeScanner({
  open,
  onClose,
  onDetected,
}: {
  open: boolean
  onClose: () => void
  onDetected: (raw: string) => void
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

  const finish = (raw: string) => {
    if (!raw.trim()) return
    stop()
    onDetected(raw.trim())
    onClose()
  }

  const start = async () => {
    setError(null)
    const Detector = getDetector()
    if (!Detector) {
      setError('Este navegador no tiene escáner QR integrado. Pega el código o el enlace manualmente.')
      return
    }
    if (!navigator.mediaDevices?.getUserMedia) {
      setError('No se pudo acceder a la cámara. Pega el código o el enlace manualmente.')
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
            finish(found[0].rawValue)
            return
          }
        } catch {
          /* frame no listo */
        }
        rafRef.current = requestAnimationFrame(() => void loop())
      }
      void loop()
    } catch {
      setError('No se pudo iniciar la cámara. Revisa los permisos o pega el código manualmente.')
      stop()
    }
  }

  return (
    <Modal
      open={open}
      onClose={onClose}
      title="Escanear vínculo de dispositivo"
      description="Abre el QR desde el equipo que ya tiene acceso al taller."
      size="sm"
      icon={ScanLine}
      footer={
        <>
          <Button variant="secondary" onClick={onClose}>
            Cancelar
          </Button>
          <Button onClick={() => finish(code)} disabled={!code.trim()}>
            Continuar con el código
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
                Apunta la cámara al QR que muestra el dispositivo autorizado.
              </p>
            </div>
          )}
          {scanning && (
            <div className="pointer-events-none absolute inset-0 flex items-center justify-center">
              <div className="h-40 w-40 rounded-2xl border-2 border-white/80 shadow-[0_0_0_999px_rgba(6,10,20,0.45)]" />
            </div>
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

        <Field label="Código o enlace de vinculación" hint="Pega aquí el código si no puedes usar la cámara.">
          <Input
            value={code}
            onChange={(event) => setCode(event.target.value)}
            placeholder="Código de invitación"
            autoCapitalize="off"
            autoCorrect="off"
          />
        </Field>
      </div>
    </Modal>
  )
}
