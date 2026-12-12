import { useEffect, useState } from 'react'
import { Link, Navigate, useNavigate } from 'react-router-dom'
import { ArrowLeft, ArrowRight, CircleAlert, KeyRound } from 'lucide-react'
import { AuthLayout, AuthSplash } from '../../components/auth/AuthLayout'
import { PasswordInput } from '../../components/auth/PasswordInput'
import { RecoveryCodeCard } from '../../components/auth/RecoveryCodeCard'
import { Button } from '../../components/ui/Button'
import { Field, Input } from '../../components/ui/Field'
import { useAuth } from '../../providers/AuthProvider'
import { lastEmail } from '../../lib/auth-session'
import { passwordIssues } from '../../lib/local-auth'

export default function RecoveryPage() {
  const { status, account, resetPassword, signIn } = useAuth()
  const navigate = useNavigate()
  const [email, setEmail] = useState(() => account?.email || lastEmail())
  const [code, setCode] = useState('')
  const [password, setPassword] = useState('')
  const [confirm, setConfirm] = useState('')
  const [error, setError] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  const [step, setStep] = useState<'form' | 'done'>('form')
  const [newRecoveryCode, setNewRecoveryCode] = useState('')
  const [confirmed, setConfirmed] = useState(false)

  useEffect(() => {
    if (step !== 'done' || confirmed) return
    const warn = (event: BeforeUnloadEvent) => {
      event.preventDefault()
      event.returnValue = ''
    }
    window.addEventListener('beforeunload', warn)
    return () => window.removeEventListener('beforeunload', warn)
  }, [step, confirmed])

  if (status === 'loading') return <AuthSplash />
  if (status === 'setup') return <Navigate to="/setup" replace />
  if (status === 'authenticated' || status === 'locked') return <Navigate to="/" replace />

  const submit = async (event: React.FormEvent) => {
    event.preventDefault()
    setError(null)
    if (!code.trim()) {
      setError('Ingresa tu código de recuperación.')
      return
    }
    const issues = passwordIssues(password)
    if (issues.length > 0) {
      setError(issues[0])
      return
    }
    if (password !== confirm) {
      setError('Las contraseñas no coinciden.')
      return
    }
    setBusy(true)
    try {
      const generated = await resetPassword(email, code, password)
      setNewRecoveryCode(generated)
      setStep('done')
    } catch (err) {
      setError(err instanceof Error ? err.message : 'No se pudo restablecer la contraseña.')
    } finally {
      setBusy(false)
    }
  }

  const finish = async () => {
    if (!confirmed) {
      setError('Confirma que guardaste el nuevo código.')
      return
    }
    setBusy(true)
    setError(null)
    try {
      await signIn(email, password, true)
      navigate('/', { replace: true })
    } catch (err) {
      setError(err instanceof Error ? err.message : 'No se pudo iniciar sesión.')
    } finally {
      setBusy(false)
    }
  }

  if (step === 'done') {
    return (
      <AuthLayout
        badge="Contraseña actualizada"
        title="Guarda tu nuevo código"
        subtitle="La contraseña cambió correctamente. Este es el nuevo código de recuperación y se muestra una sola vez."
      >
        <div className="space-y-4">
          <RecoveryCodeCard
            code={newRecoveryCode}
            confirmed={confirmed}
            onConfirmedChange={setConfirmed}
            email={email.trim().toLowerCase()}
          />
          {error && (
            <div className="flex items-start gap-2 rounded-xl border border-danger/25 bg-danger-soft px-3 py-2.5 text-danger">
              <CircleAlert className="mt-0.5 h-4 w-4 shrink-0" />
              <p className="text-[11.5px] leading-relaxed">{error}</p>
            </div>
          )}
          <Button size="lg" className="w-full" loading={busy} disabled={!confirmed} rightIcon={ArrowRight} onClick={() => void finish()}>
            Entrar al sistema
          </Button>
        </div>
      </AuthLayout>
    )
  }

  return (
    <AuthLayout
      badge="Recuperar acceso"
      title="Restablece tu contraseña"
      subtitle="Usa el código de recuperación que guardaste cuando creaste la cuenta. No necesita internet."
    >
      <form onSubmit={submit} className="space-y-4">
        <div className="flex items-start gap-2 rounded-xl border border-line bg-surface px-3 py-2.5 text-muted">
          <KeyRound className="mt-0.5 h-4 w-4 shrink-0 text-brand" />
          <p className="text-[11.5px] leading-relaxed">
            El código tiene 16 caracteres. Puedes escribirlo con o sin guiones, en mayúsculas o minúsculas.
          </p>
        </div>

        <Field label="Correo electrónico" required>
          <Input
            type="email"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            autoComplete="username"
            placeholder="admin@taller.com"
            required
          />
        </Field>

        <Field label="Código de recuperación" required>
          <Input
            value={code}
            onChange={(e) => setCode(e.target.value.toUpperCase())}
            placeholder="XXXX-XXXX-XXXX-XXXX"
            autoComplete="one-time-code"
            className="font-mono tracking-[0.12em]"
            required
          />
        </Field>

        <PasswordInput
          label="Nueva contraseña"
          value={password}
          onChange={setPassword}
          autoComplete="new-password"
          placeholder="Mínimo 8 caracteres"
          hint="Al menos 8 caracteres, una letra y un número."
          required
        />
        <PasswordInput
          label="Confirmar nueva contraseña"
          value={confirm}
          onChange={setConfirm}
          autoComplete="new-password"
          placeholder="Repite la contraseña"
          required
        />

        {error && (
          <div className="flex items-start gap-2 rounded-xl border border-danger/25 bg-danger-soft px-3 py-2.5 text-danger">
            <CircleAlert className="mt-0.5 h-4 w-4 shrink-0" />
            <p className="text-[11.5px] leading-relaxed">{error}</p>
          </div>
        )}

        <Button type="submit" size="lg" className="w-full" loading={busy} rightIcon={ArrowRight}>
          Restablecer contraseña
        </Button>

        <Link to="/login" className="flex items-center justify-center gap-1.5 text-[11.5px] font-semibold text-muted hover:text-ink">
          <ArrowLeft className="h-3.5 w-3.5" /> Volver al inicio de sesión
        </Link>
      </form>
    </AuthLayout>
  )
}
