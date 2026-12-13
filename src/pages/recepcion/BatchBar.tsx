import { Plus, X } from 'lucide-react'
import type { IntakeFormState } from './types'
import { SERVICE_META } from '../../lib/constants'
import { cn } from '../../lib/utils'
import { Button } from '../../components/ui/Button'
import { ServiceChip } from '../../components/ui/Misc'

export function BatchBar({
  items,
  active,
  onSelect,
  onAdd,
  onRemove,
}: {
  items: IntakeFormState[]
  active: number
  onSelect: (index: number) => void
  onAdd: () => void
  onRemove: (index: number) => void
}) {
  return (
    <div className="mb-4 rounded-2xl border border-line bg-surface p-2.5">
      <div className="flex items-center justify-between gap-2 px-1 pb-2">
        <div>
          <p className="text-[11px] font-bold uppercase tracking-wider text-faint">Equipos de esta recepción</p>
          <p className="text-[11.5px] text-muted">
            {items.length} equipo{items.length === 1 ? '' : 's'} · cada uno tendrá su propio ticket y QR
          </p>
        </div>
        <Button variant="secondary" size="sm" leftIcon={Plus} onClick={onAdd} disabled={items.length >= 10}>
          Agregar equipo
        </Button>
      </div>
      <div className="no-scrollbar flex gap-2 overflow-x-auto pb-1">
        {items.map((item, index) => {
          const current = index === active
          const label = [item.brand, item.model].filter(Boolean).join(' ') || item.equipmentType || 'Nuevo equipo'
          return (
            <div
              key={index}
              className={cn(
                'group flex min-w-[190px] max-w-[260px] shrink-0 items-center gap-2 rounded-xl border p-2 transition-colors',
                current
                  ? item.serviceType === 'EG'
                    ? 'border-eg bg-eg-soft'
                    : 'border-fg bg-fg-soft'
                  : 'border-line bg-canvas hover:border-line-strong',
              )}
            >
              <button type="button" onClick={() => onSelect(index)} className="min-w-0 flex-1 text-left">
                <div className="flex items-center gap-1.5">
                  <span
                    className={cn(
                      'font-mono text-[10px] font-bold',
                      current ? (item.serviceType === 'EG' ? 'text-eg' : 'text-fg') : 'text-faint',
                    )}
                  >
                    #{index + 1}
                  </span>
                  <ServiceChip type={item.serviceType} compact />
                </div>
                <p className="mt-1 truncate text-[11.5px] font-semibold text-ink">{label}</p>
                <p className="truncate text-[10px] text-faint">
                  {item.equipmentCode || SERVICE_META[item.serviceType].shortLabel}
                </p>
              </button>
              {items.length > 1 && (
                <button
                  type="button"
                  onClick={() => onRemove(index)}
                  aria-label={`Quitar equipo ${index + 1}`}
                  className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg text-faint transition-colors hover:bg-danger-soft hover:text-danger"
                >
                  <X className="h-3.5 w-3.5" />
                </button>
              )}
            </div>
          )
        })}
      </div>
    </div>
  )
}
