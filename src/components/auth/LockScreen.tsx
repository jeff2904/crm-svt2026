import { useEffect, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { ArrowRight, CircleAlert, KeyRound, LogOut, LockKeyhole } from 'lucide-react'
import { useAuth } from '../../providers/AuthProvider'
import { useSettings } from '../../providers/SettingsProvider'
import { Logo } from '../brand/Logo'
import { PasswordInput } from './PasswordInput'
import { Button } from '../ui/Button'

export function LockScreen() {
  const { account, unlock, signOut } = useAuth()
  const { settings } = useSettings()
  const navigate = useNavigate()
  const [password, setPassword] = useState('')
  const [error, setError] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)

  useEffect(() => {
    const previous = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    return () => {
      document.body.style.overflow = previous
    }
  }, [])

  const submit = async (event: React.FormEvent) => {
    event.preventDefault()
    if (!password || busy) return
    setBusy(true)
    setError(null)
    try {
      await unlock(password)
      setPassword('')
    } catch (err) {
      setError(err instanceof Error ? err.message : 'No se pudo desbloquear.')
    } finally {
      setBusy(false)
    }
  }

  const logout = () => {
    signOut()
    navigate('/login', { replace: true })
  }

  const pinOnly = account?.provider === 'cloud'

  return (
    <div className="fixed inset-0 z-[200] flex min-h-dvh items-center justify-center overflow-y-auto bg-canvas px-4 py-8">
      <div
        className="pointer-events-none absolute inset-0 opacity-70"
        style={{
          backgroundImage: `radial-gradient(60% 50% at 50% 0%, ${settings.branding.brandColor}22 0%, transparent 70%)`,
        }}
      />
      <div className="relative w-full max-w-[420px] rounded-3xl border border-line bg-surface p-6 shadow-2xl sm:p-8">
        <div className="flex items-center justify-between gap-3">
          <Logo size="md" />
          <span className="inline-flex items-center gap-1.5 rounded-full border border-warn/25 bg-warn-soft px-2.5 py-1 text-[10px] font-bold uppercase tracking-wider text-warn">
            <LockKeyhole className="h-3 w-3" /> Bloqueado
          </span>
        </div>

        <div className="mt-5">
          <h1 className="font-display text-[24px] font-extrabold tracking-tight text-ink">Sesión bloqueada</h1>
          <p className="mt-1 text-[12px] leading-relaxed text-muted">
            Por seguridad, la sesión se bloqueó por inactividad. Ingresa tu {pinOnly ? 'PIN local' : 'contraseña'} para continuar donde estabas.
          </p>
        </div>

        <div className="mt-4 rounded-xl border border-line bg-canvas px-3 py-2.5">
          <p className="text-[11.5px] font-semibold text-ink">{account?.name || settings.business.technician}</p>
          <p className="truncate text-[11px] text-muted">
            {account?.email?.endsWith('@taller.local') ? 'Dispositivo vinculado' : account?.email}
          </p>
        </div>

        <form onSubmit={submit} className="mt-4 space-y-3">
          <PasswordInput
            label={pinOnly ? 'PIN local' : 'Contraseña'}
            value={password}
            onChange={setPassword}
            autoComplete="current-password"
            placeholder={pinOnly ? 'Tu PIN local' : 'Tu contraseña'}
            autoFocus
            required
          />
          {error && (
            <div className="flex items-start gap-2 rounded-xl border border-danger/25 bg-danger-soft px-3 py-2.5 text-danger">
              <CircleAlert className="mt-0.5 h-4 w-4 shrink-0" />
              <p className="text-[11.5px] leading-relaxed">{error}</p>
            </div>
          )}
          <Button type="submit" size="lg" className="w-full" loading={busy} disabled={!password} rightIcon={ArrowRight}>
            Desbloquear
          </Button>
        </form>

        <div className="mt-4 flex flex-col items-center gap-2 border-t border-line pt-3">
          <button
            type="button"
            onClick={() => {
              signOut()
              navigate(pinOnly ? '/acceso' : '/recuperar', { replace: true })
            }}
            className="inline-flex items-center gap-1.5 text-[11.5px] font-semibold text-brand hover:underline"
          >
            <KeyRound className="h-3.5 w-3.5" /> {pinOnly ? 'Usar cuenta del taller' : 'Olvidé mi contraseña'}
          </button>
          <button
            type="button"
            onClick={logout}
            className="inline-flex items-center gap-1.5 text-[11px] font-semibold text-muted hover:text-ink"
          >
            <LogOut className="h-3.5 w-3.5" /> Cerrar sesión
          </button>
        </div>
      </div>
    </div>
  )
}
