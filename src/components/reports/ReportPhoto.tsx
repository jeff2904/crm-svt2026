import { useRef, useState } from 'react'
import type { PointerEvent as ReactPointerEvent, SyntheticEvent } from 'react'
import { Circle, Eraser, MoveUpRight, Type, Undo2 } from 'lucide-react'
import type { ReportAnnotation, TechnicalReportPhoto } from '../../lib/types'
import { Button } from '../ui/Button'
import { Input } from '../ui/Field'
import { cn, uuid } from '../../lib/utils'

function usePhotoSize(src: string) {
  const [size, setSize] = useState({ width: 1, height: 1 })
  return {
    size,
    onLoad: (event: SyntheticEvent<HTMLImageElement>) => {
      const image = event.currentTarget
      setSize({ width: image.naturalWidth || 1, height: image.naturalHeight || 1 })
    },
  }
}

function arrowPoints(x1: number, y1: number, x2: number, y2: number, width: number) {
  const angle = Math.atan2(y2 - y1, x2 - x1)
  const size = Math.max(12, width * 0.025)
  return [
    [x2, y2],
    [x2 - size * Math.cos(angle - Math.PI / 6), y2 - size * Math.sin(angle - Math.PI / 6)],
    [x2 - size * Math.cos(angle + Math.PI / 6), y2 - size * Math.sin(angle + Math.PI / 6)],
  ]
    .map(([x, y]) => `${x},${y}`)
    .join(' ')
}

export function ReportPhotoOverlay({
  src,
  annotations,
  className,
}: {
  src: string
  annotations: ReportAnnotation[]
  className?: string
}) {
  const { size, onLoad } = usePhotoSize(src)
  const { width, height } = size
  return (
    <div className={cn('relative overflow-hidden rounded-xl bg-white', className)}>
      <img src={src} alt="Evidencia del informe" onLoad={onLoad} className="block h-auto w-full" />
      <svg
        viewBox={`0 0 ${width} ${height}`}
        className="pointer-events-none absolute inset-0 h-full w-full"
        preserveAspectRatio="none"
        aria-hidden
      >
        {annotations.map((annotation) => {
          if (annotation.type === 'circle') {
            return (
              <g key={annotation.id}>
                <ellipse
                  cx={annotation.x * width}
                  cy={annotation.y * height}
                  rx={(annotation.r || 0.1) * width}
                  ry={(annotation.r || 0.1) * width}
                  fill="none"
                  stroke="rgba(0,0,0,0.85)"
                  strokeWidth={Math.max(5, width * 0.011)}
                />
                <ellipse
                  cx={annotation.x * width}
                  cy={annotation.y * height}
                  rx={(annotation.r || 0.1) * width}
                  ry={(annotation.r || 0.1) * width}
                  fill="none"
                  stroke={annotation.color || '#ffd400'}
                  strokeWidth={Math.max(2.5, width * 0.006)}
                />
              </g>
            )
          }
          if (annotation.type === 'arrow') {
            const x1 = annotation.x * width
            const y1 = annotation.y * height
            const x2 = (annotation.x2 ?? annotation.x) * width
            const y2 = (annotation.y2 ?? annotation.y) * height
            return (
              <g key={annotation.id}>
                <line
                  x1={x1}
                  y1={y1}
                  x2={x2}
                  y2={y2}
                  stroke="rgba(0,0,0,0.85)"
                  strokeWidth={Math.max(6, width * 0.014)}
                  strokeLinecap="round"
                />
                <line
                  x1={x1}
                  y1={y1}
                  x2={x2}
                  y2={y2}
                  stroke={annotation.color || '#ffd400'}
                  strokeWidth={Math.max(3, width * 0.008)}
                  strokeLinecap="round"
                />
                <polygon points={arrowPoints(x1, y1, x2, y2, width)} fill={annotation.color || '#ffd400'} stroke="rgba(0,0,0,0.85)" strokeWidth={Math.max(3, width * 0.006)} />
              </g>
            )
          }
          if (!annotation.text?.trim()) return null
          return (
            <text
              key={annotation.id}
              x={annotation.x * width}
              y={annotation.y * height}
              fill={annotation.color || '#ffd400'}
              stroke="rgba(0,0,0,0.88)"
              strokeWidth={Math.max(3, width * 0.006)}
              paintOrder="stroke"
              fontWeight={700}
              fontSize={(annotation.fontSize || 0.045) * width}
              fontFamily="Arial, sans-serif"
            >
              {annotation.text}
            </text>
          )
        })}
      </svg>
    </div>
  )
}

export function ReportPhotoAnnotator({
  photo,
  onSave,
  onCancel,
}: {
  photo: TechnicalReportPhoto
  onSave: (photo: TechnicalReportPhoto) => void
  onCancel: () => void
}) {
  const [annotations, setAnnotations] = useState<ReportAnnotation[]>(photo.annotations || [])
  const [tool, setTool] = useState<'circle' | 'arrow' | 'text'>('circle')
  const [color, setColor] = useState('#ffd400')
  const [text, setText] = useState('')
  const [start, setStart] = useState<{ x: number; y: number } | null>(null)
  const [draft, setDraft] = useState<ReportAnnotation | null>(null)
  const { size, onLoad } = usePhotoSize(photo.dataUrl)
  const svgRef = useRef<SVGSVGElement>(null)
  const { width, height } = size

  const point = (event: ReactPointerEvent<SVGSVGElement>) => {
    const rect = svgRef.current?.getBoundingClientRect()
    if (!rect) return { x: 0, y: 0 }
    return {
      x: Math.max(0, Math.min(1, (event.clientX - rect.left) / rect.width)),
      y: Math.max(0, Math.min(1, (event.clientY - rect.top) / rect.height)),
    }
  }

  const down = (event: ReactPointerEvent<SVGSVGElement>) => {
    const p = point(event)
    if (tool === 'text') {
      if (!text.trim()) return
      setAnnotations((prev) => [
        ...prev,
        { id: uuid(), type: 'text', x: p.x, y: p.y, text: text.trim(), color, fontSize: 0.045 },
      ])
      return
    }
    setStart(p)
    setDraft({ id: uuid(), type: tool, x: p.x, y: p.y, x2: p.x, y2: p.y, r: 0.04, color })
    event.currentTarget.setPointerCapture(event.pointerId)
  }

  const move = (event: ReactPointerEvent<SVGSVGElement>) => {
    if (!start || !draft) return
    const p = point(event)
    if (tool === 'circle') {
      setDraft({ ...draft, x: start.x, y: start.y, r: Math.max(0.025, Math.hypot(p.x - start.x, p.y - start.y)) })
    } else {
      setDraft({ ...draft, x: start.x, y: start.y, x2: p.x, y2: p.y })
    }
  }

  const up = () => {
    if (draft && (draft.type === 'arrow' ? Math.hypot((draft.x2 || 0) - draft.x, (draft.y2 || 0) - draft.y) > 0.03 : (draft.r || 0) > 0.03)) {
      setAnnotations((prev) => [...prev, draft])
    }
    setStart(null)
    setDraft(null)
  }

  const shown = draft ? [...annotations, draft] : annotations
  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center gap-2">
        {[
          { id: 'circle' as const, label: 'Círculo', icon: Circle },
          { id: 'arrow' as const, label: 'Flecha', icon: MoveUpRight },
          { id: 'text' as const, label: 'Texto', icon: Type },
        ].map(({ id, label, icon: Icon }) => (
          <Button
            key={id}
            size="sm"
            variant={tool === id ? 'primary' : 'secondary'}
            leftIcon={Icon}
            onClick={() => setTool(id)}
          >
            {label}
          </Button>
        ))}
        <label className="ml-auto flex items-center gap-2 text-[11px] text-muted">
          Color
          <input type="color" value={color} onChange={(event) => setColor(event.target.value)} className="h-7 w-9 cursor-pointer rounded border border-line bg-transparent" />
        </label>
      </div>
      {tool === 'text' && (
        <Input value={text} onChange={(event) => setText(event.target.value)} placeholder="Escribe el texto de la anotación" />
      )}
      <p className="text-[11px] text-muted">
        {tool === 'text'
          ? 'Escribe el texto y haz clic en la zona de la foto donde quieres colocarlo.'
          : tool === 'circle'
            ? 'Haz clic en el centro de la zona y arrastra para marcar el círculo.'
            : 'Haz clic en el inicio de la flecha y arrastra hasta el punto final.'}
      </p>
      <div className="relative overflow-hidden rounded-xl border border-line bg-white">
        <img src={photo.dataUrl} alt="Evidencia a anotar" onLoad={onLoad} className="block h-auto w-full select-none" />
        <svg
          ref={svgRef}
          viewBox={`0 0 ${width} ${height}`}
          className="absolute inset-0 h-full w-full cursor-crosshair touch-none"
          preserveAspectRatio="none"
          onPointerDown={down}
          onPointerMove={move}
          onPointerUp={up}
          onPointerCancel={up}
        >
          {shown.map((annotation) => {
            if (annotation.type === 'circle') {
              return (
                <g key={annotation.id}>
                  <ellipse
                    cx={annotation.x * width}
                    cy={annotation.y * height}
                    rx={(annotation.r || 0.1) * width}
                    ry={(annotation.r || 0.1) * width}
                    fill="none"
                    stroke="rgba(0,0,0,0.85)"
                    strokeWidth={Math.max(5, width * 0.011)}
                  />
                  <ellipse
                    cx={annotation.x * width}
                    cy={annotation.y * height}
                    rx={(annotation.r || 0.1) * width}
                    ry={(annotation.r || 0.1) * width}
                    fill="none"
                    stroke={annotation.color || '#ffd400'}
                    strokeWidth={Math.max(2.5, width * 0.006)}
                  />
                </g>
              )
            }
            if (annotation.type === 'arrow') {
              const x1 = annotation.x * width
              const y1 = annotation.y * height
              const x2 = (annotation.x2 ?? annotation.x) * width
              const y2 = (annotation.y2 ?? annotation.y) * height
              return (
                <g key={annotation.id}>
                  <line x1={x1} y1={y1} x2={x2} y2={y2} stroke="rgba(0,0,0,0.85)" strokeWidth={Math.max(6, width * 0.014)} strokeLinecap="round" />
                  <line x1={x1} y1={y1} x2={x2} y2={y2} stroke={annotation.color || '#ffd400'} strokeWidth={Math.max(3, width * 0.008)} strokeLinecap="round" />
                  <polygon points={arrowPoints(x1, y1, x2, y2, width)} fill={annotation.color || '#ffd400'} stroke="rgba(0,0,0,0.85)" strokeWidth={Math.max(3, width * 0.006)} />
                </g>
              )
            }
            if (!annotation.text?.trim()) return null
            return (
              <text
                key={annotation.id}
                x={annotation.x * width}
                y={annotation.y * height}
                fill={annotation.color || '#ffd400'}
                stroke="rgba(0,0,0,0.88)"
                strokeWidth={Math.max(3, width * 0.006)}
                paintOrder="stroke"
                fontWeight={700}
                fontSize={(annotation.fontSize || 0.045) * width}
                fontFamily="Arial, sans-serif"
              >
                {annotation.text}
              </text>
            )
          })}
        </svg>
      </div>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex gap-1.5">
          <Button variant="secondary" size="sm" leftIcon={Undo2} onClick={() => setAnnotations((prev) => prev.slice(0, -1))} disabled={!annotations.length}>
            Deshacer
          </Button>
          <Button variant="ghost" size="sm" leftIcon={Eraser} onClick={() => setAnnotations([])} disabled={!annotations.length}>
            Limpiar
          </Button>
        </div>
        <div className="flex gap-2">
          <Button variant="secondary" onClick={onCancel}>
            Cancelar
          </Button>
          <Button
            onClick={() => {
              onSave({ ...photo, annotations })
            }}
          >
            Guardar anotaciones
          </Button>
        </div>
      </div>
    </div>
  )
}
