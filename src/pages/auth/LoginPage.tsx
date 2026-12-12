import { useState } from 'react'
import { Link, Navigate, useLocation, useNavigate } from 'react-router-dom'
import { ArrowRight, CircleAlert, LockKeyhole } from 'lucide-react'
import { AuthLayout, AuthSplash } from '../../components/auth/AuthLayout'
import { PasswordInput } from '../../components/auth/PasswordInput'
import { Button } from '../../components/ui/Button'
import { Checkbox, Field, Input } from '../../components/ui/Field'
import { useAuth } from '../../providers/AuthProvider'
import { lastEmail } from '../../lib/auth-session'

export default function LoginPage() {
  const { status, signIn } = useAuth()
  const navigate = useNavigate()
  const location = useLocation()
  const [email, setEmail] = useState(() => lastEmail())
  const [password, setPassword] = useState('')
  const [remember, setRemember] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)

  const from = (location.state as { from?: string } | null)?.from || '/'

  if (status === 'loading') return <AuthSplash />
  if (status === 'setup') return <Navigate to="/setup" replace />
  if (status === 'authenticated' || status === 'locked') return <Navigate to="/" replace />

  const submit = async (event: React.FormEvent) => {
    event.preventDefault()
    if (busy) return
    setError(null)
    if (!email.trim() || !password) {
      setError('Ingresa tu correo y contraseña.')
      return
    }
    setBusy(true)
    try {
      await signIn(email, password, remember)
      navigate(from, { replace: true })
    } catch (err) {
      setError(err instanceof Error ? err.message : 'No se pudo iniciar sesión.')
    } finally {
      setBusy(false)
    }
  }

  return (
    <AuthLayout
      badge="Acceso privado"
      title="Bienvenido de nuevo"
      subtitle="Ingresa con la cuenta de administrador de este taller. La app sigue funcionando sin internet."
    >
      <form onSubmit={submit} className="space-y-4">
        <Field label="Correo electrónico" required>
          <Input
            type="email"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            autoComplete="username"
            placeholder="admin@taller.com"
            autoFocus
          />
        </Field>

        <PasswordInput
          label="Contraseña"
          value={password}
          onChange={setPassword}
          autoComplete="current-password"
          placeholder="Tu contraseña"
          required
        />

        <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
          <Checkbox
            checked={remember}
            onCheckedChange={setRemember}
            label="Mantener sesión iniciada"
          />
          <Link to="/recuperar" className="text-[11.5px] font-semibold text-brand hover:underline">
            ¿Olvidaste tu contraseña?
          </Link>
        </div>

        {error && (
          <div className="flex items-start gap-2 rounded-xl border border-danger/25 bg-danger-soft px-3 py-2.5 text-danger">
            <CircleAlert className="mt-0.5 h-4 w-4 shrink-0" />
            <p className="text-[11.5px] leading-relaxed">{error}</p>
          </div>
        )}

        <Button type="submit" size="lg" className="w-full" loading={busy} rightIcon={ArrowRight}>
          Iniciar sesión
        </Button>

        <div className="flex items-start gap-2 rounded-xl border border-line bg-surface px-3 py-2.5 text-muted">
          <LockKeyhole className="mt-0.5 h-3.5 w-3.5 shrink-0 text-eg" />
          <p className="text-[10.5px] leading-relaxed">
            Acceso local protegido. La cuenta y los datos viven en este dispositivo; Supabase solo se usa si activas la
            sincronización.
          </p>
        </div>
      </form>
    </AuthLayout>
  )
}
