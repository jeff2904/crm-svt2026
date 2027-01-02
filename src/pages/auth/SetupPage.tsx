import { useState } from 'react'
import { Link, Navigate, useNavigate } from 'react-router-dom'
import { ArrowRight, CircleAlert, ShieldCheck } from 'lucide-react'
import { AuthLayout, AuthSplash } from '../../components/auth/AuthLayout'
import { PasswordInput } from '../../components/auth/PasswordInput'
import { RecoveryCodeCard } from '../../components/auth/RecoveryCodeCard'
import { Button } from '../../components/ui/Button'
import { Field, Input } from '../../components/ui/Field'
import { useAuth } from '../../providers/AuthProvider'
import { useSettings } from '../../providers/SettingsProvider'
import { isValidEmail, passwordIssues } from '../../lib/local-auth'

export default function SetupPage() {
  const { status, prepareAccount, completeSetup } = useAuth()
  const { settings } = useSettings()
  const navigate = useNavigate()
  const [name, setName] = useState('')
  const [email, setEmail] = useState(settings.business.email || '')
  const [password, setPassword] = useState('')
  const [confirm, setConfirm] = useState('')
  const [error, setError] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  const [step, setStep] = useState<'form' | 'recovery'>('form')
  const [recoveryCode, setRecoveryCode] = useState('')
  const [confirmed, setConfirmed] = useState(false)

  if (status === 'loading') return <AuthSplash />
  if (status === 'setup') {
    // continúa con el formulario
  } else if (status === 'unauthenticated') {
    return <Navigate to="/login" replace />
  } else {
    return <Navigate to="/" replace />
  }

  const issues = passwordIssues(password)
  const submit = async (event: React.FormEvent) => {
    event.preventDefault()
    setError(null)
    if (!isValidEmail(email)) {
      setError('Ingresa un correo electrónico válido.')
      return
    }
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
      const code = await prepareAccount({ name, email, password })
      setRecoveryCode(code)
      setStep('recovery')
    } catch (err) {
      setError(err instanceof Error ? err.message : 'No se pudo crear la cuenta.')
    } finally {
      setBusy(false)
    }
  }

  const finish = async () => {
    if (!confirmed) {
      setError('Confirma que guardaste el código de recuperación.')
      return
    }
    setBusy(true)
    setError(null)
    try {
      await completeSetup(password)
      navigate('/', { replace: true })
    } catch (err) {
      setError(err instanceof Error ? err.message : 'No se pudo activar la cuenta.')
    } finally {
      setBusy(false)
    }
  }

  if (step === 'recovery') {
    return (
      <AuthLayout
        badge="Paso 2 de 2"
        title="Guarda tu código de recuperación"
        subtitle="Es la única forma de recuperar el acceso si olvidas tu contraseña. No se volverá a mostrar."
      >
        <div className="space-y-4">
          <RecoveryCodeCard
            code={recoveryCode}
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
          <button
            type="button"
            className="w-full text-center text-[11.5px] font-semibold text-muted hover:text-ink"
            onClick={() => {
              setStep('form')
              setRecoveryCode('')
              setConfirmed(false)
              setError(null)
            }}
          >
            Volver y corregir los datos
          </button>
        </div>
      </AuthLayout>
    )
  }

  return (
    <AuthLayout
      badge="Primer inicio"
      title="Crea la cuenta del taller"
      subtitle="Esta cuenta protege el acceso a la aplicación en este dispositivo. Es local, protegida y funciona sin internet."
    >
      <form onSubmit={submit} className="space-y-4">
        <div className="flex items-start gap-2 rounded-xl border border-brand/20 bg-brand-soft px-3 py-2.5 text-brand">
          <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0" />
          <p className="text-[11.5px] leading-relaxed">
            Una sola cuenta de administrador. Podrás cambiarla y generar un nuevo código desde Ajustes → Seguridad.
          </p>
        </div>

        <Field label="Tu nombre" hint="Opcional; se usa para saludarte dentro del sistema.">
          <Input value={name} onChange={(e) => setName(e.target.value)} placeholder="Ej. Ricardo Palma" autoComplete="name" />
        </Field>

        <Field label="Correo electrónico" required>
          <Input
            type="email"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            placeholder="admin@taller.com"
            autoComplete="email"
            autoFocus
            invalid={Boolean(error) && !isValidEmail(email)}
          />
        </Field>

        <PasswordInput
          label="Contraseña"
          value={password}
          onChange={setPassword}
          autoComplete="new-password"
          placeholder="Mínimo 8 caracteres"
          hint="Al menos 8 caracteres, una letra y un número."
          required
        />

        <PasswordInput
          label="Confirmar contraseña"
          value={confirm}
          onChange={setConfirm}
          autoComplete="new-password"
          placeholder="Repite la contraseña"
          required
        />

        <div className="grid grid-cols-3 gap-1.5">
          {[
            { ok: password.length >= 8, label: '8+ caracteres' },
            { ok: /[A-Za-z]/.test(password), label: 'Una letra' },
            { ok: /[0-9]/.test(password), label: 'Un número' },
          ].map((item) => (
            <div
              key={item.label}
              className={`rounded-lg border px-2 py-1.5 text-center text-[10px] font-semibold ${
                item.ok ? 'border-eg/25 bg-eg-soft text-eg' : 'border-line bg-canvas text-faint'
              }`}
            >
              {item.label}
            </div>
          ))}
        </div>

        {error && (
          <div className="flex items-start gap-2 rounded-xl border border-danger/25 bg-danger-soft px-3 py-2.5 text-danger">
            <CircleAlert className="mt-0.5 h-4 w-4 shrink-0" />
            <p className="text-[11.5px] leading-relaxed">{error}</p>
          </div>
        )}

        <Button type="submit" size="lg" className="w-full" loading={busy} rightIcon={ArrowRight}>
          Crear cuenta segura
        </Button>
        <Link
          to="/acceso"
          className="flex items-center justify-center rounded-xl border border-line bg-surface px-3 py-2.5 text-[12px] font-semibold text-brand hover:border-brand/40"
        >
          Ya tengo una cuenta del taller: vincular este dispositivo
        </Link>
        <p className="text-center text-[10.5px] leading-relaxed text-faint">
          La cuenta local se guarda en este dispositivo. Si ya trabajas con una cuenta del taller en la nube, usa el
          acceso de arriba en lugar de crear otra.
        </p>
      </form>
    </AuthLayout>
  )
}
