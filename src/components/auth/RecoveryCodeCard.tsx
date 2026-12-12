import { Copy, KeyRound, TriangleAlert } from 'lucide-react'
import { formatRecoveryCode } from '../../lib/local-auth'
import { copyText } from '../../lib/utils'
import { Button } from '../ui/Button'
import { Checkbox } from '../ui/Field'
import { useToast } from '../ui/Toast'

export function RecoveryCodeCard({
  code,
  confirmed,
  onConfirmedChange,
  email,
}: {
  code: string
  confirmed: boolean
  onConfirmedChange: (value: boolean) => void
  email?: string
}) {
  const toast = useToast()
  const formatted = formatRecoveryCode(code)

  const copy = async () => {
    const ok = await copyText(formatted)
    if (ok) toast.success('Código copiado', 'Guárdalo en un lugar seguro.')
    else toast.error('No se pudo copiar', 'Selecciona el código y guárdalo manualmente.')
  }

  return (
    <div className="space-y-3">
      <div className="rounded-2xl border border-brand/25 bg-brand-soft p-4 text-center">
        <div className="mx-auto flex h-9 w-9 items-center justify-center rounded-xl bg-surface text-brand shadow-sm">
          <KeyRound className="h-4 w-4" />
        </div>
        <p className="mt-2 text-[10.5px] font-bold uppercase tracking-[0.16em] text-brand">Código de recuperación</p>
        <p className="mt-2 select-all break-all font-mono text-[21px] font-bold tracking-[0.12em] text-ink">{formatted}</p>
        <Button variant="secondary" size="sm" leftIcon={Copy} className="mt-3" onClick={() => void copy()}>
          Copiar código
        </Button>
      </div>

      <div className="flex items-start gap-2 rounded-xl border border-warn/25 bg-warn-soft px-3 py-2.5 text-warn">
        <TriangleAlert className="mt-0.5 h-4 w-4 shrink-0" />
        <p className="text-[11.5px] leading-relaxed">
          Este código se muestra <strong>una sola vez</strong>. Guárdalo fuera del teléfono o impreso. Sin él, no podrás
          recuperar la contraseña{email ? ` de ${email}` : ''}.
        </p>
      </div>

      <Checkbox
        checked={confirmed}
        onCheckedChange={onConfirmedChange}
        label="He guardado el código en un lugar seguro."
      />
    </div>
  )
}
