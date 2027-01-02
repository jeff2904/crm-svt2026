import { useMemo, useState } from 'react'
import { Navigate, useLocation, useNavigate, useSearchParams } from 'react-router-dom'
import { ArrowRight, CircleAlert, Cloud, QrCode, ScanLine } from 'lucide-react'
import { AuthLayout, AuthSplash } from '../../components/auth/AuthLayout'
import { PairCodeScanner } from '../../components/auth/PairCodeScanner'
import { PasswordInput } from '../../components/auth/PasswordInput'
import { Button } from '../../components/ui/Button'
import { Checkbox, Field, Input } from '../../components/ui/Field'
import { useAuth } from '../../providers/AuthProvider'
import { useSettings } from '../../providers/SettingsProvider'
import { lastEmail } from '../../lib/auth-session'
import { configFromPairingLink, fixedCloudConfig, parsePairingPayload, resolveCloudConfig, type CloudConfig } from '../../lib/cloud-config'
import { pinIssues } from '../../lib/local-auth'

type AccessMode = 'login' | 'pair'

export default function CloudAccessPage() {
  const { status, signInCloud, pairDevice } = useAuth()
  const { settings } = useSettings()
  const navigate = useNavigate()
  const location = useLocation()
  const [searchParams] = useSearchParams()
  const initialToken = searchParams.get('pair') || ''
  const initialShopId = searchParams.get('shop')
  const initialConfig = useMemo(
    () => configFromPairingLink(searchParams.get('sb')) || fixedCloudConfig() || resolveCloudConfig(settings),
    [searchParams, settings],
  )
  const [mode, setMode] = useState<AccessMode>(initialToken ? 'pair' : 'login')
  const [config, setConfig] = useState<CloudConfig | null>(initialConfig)
  const [shopId, setShopId] = useState<string | null>(initialShopId)
  const [token, setToken] = useState(initialToken)
  const [email, setEmail] = useState(() => lastEmail())
  const [password, setPassword] = useState('')
  const [pin, setPin] = useState('')
  const [confirmPin, setConfirmPin] = useState('')
  const [remember, setRemember] = useState(true)
  const [scannerOpen, setScannerOpen] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)

  const from = (location.state as { from?: string } | null)?.from || '/'
  const allowSwitch = searchParams.get('switch') === '1'
  const authenticatedSwitch = allowSwitch && (status === 'authenticated' || status === 'locked')
  const pairAvailable = !authenticatedSwitch
  const effectiveMode: AccessMode = authenticatedSwitch ? 'login' : mode

  if (status === 'loading') return <AuthSplash />
  if ((status === 'authenticated' || status === 'locked') && !allowSwitch) return <Navigate to="/" replace />

  const handleScanned = (raw: string) => {
    const parsed = parsePairingPayload(raw)
    setToken(parsed.token)
    if (parsed.config) {
      setConfig(parsed.config)
      setShopId(parsed.shopId || parsed.config.shopId || null)
    } else {
      setShopId(parsed.shopId)
    }
    setMode('pair')
    setError(null)
  }

  const submit = async (event: React.FormEvent) => {
    event.preventDefault()
    if (busy) return
    setError(null)
    if (!config) {
      setError('Este dispositivo necesita el enlace QR del taller para conectarse. Escanea el QR de vinculación.')
      return
    }
    const issues = pinIssues(pin)
    if (issues.length > 0) {
      setError(issues[0])
      return
    }
    if (pin !== confirmPin) {
      setError('Los PIN no coinciden.')
      return
    }
    if (effectiveMode === 'login' && (!email.trim() || !password)) {
      setError('Ingresa el correo y la contraseña del taller.')
      return
    }
    if (effectiveMode === 'pair' && !token.trim()) {
      setError('Escanea el QR o pega el código de vinculación.')
      return
    }
    setBusy(true)
    try {
      if (effectiveMode === 'login') {
        await signInCloud(email, password, pin, remember, config)
      } else {
        const parsed = parsePairingPayload(token)
        const pairConfig = parsed.config || config
        if (!pairConfig) throw new Error('El código no incluye la configuración del taller.')
        await pairDevice(parsed.token, pin, remember, pairConfig, parsed.shopId || shopId)
      }
      navigate(from, { replace: true })
    } catch (err) {
      setError(err instanceof Error ? err.message : 'No se pudo acceder.')
    } finally {
      setBusy(false)
    }
  }

  return (
    <AuthLayout
      badge="Acceso del taller"
      title="Entra a tu taller"
      subtitle="Usa la misma cuenta en todos los dispositivos o vincula este con el QR de un equipo ya autorizado. No se crea otra cuenta."
    >
      <div className={`mb-4 grid gap-2 ${pairAvailable ? 'grid-cols-2' : 'grid-cols-1'}`}>
        <button
          type="button"
          onClick={() => {
            setMode('login')
            setError(null)
          }}
          className={[
            'flex items-center justify-center gap-2 rounded-xl border px-3 py-2.5 text-[12px] font-semibold transition-colors',
            effectiveMode === 'login' ? 'border-brand bg-brand-soft text-brand' : 'border-line bg-surface text-muted hover:text-ink',
          ].join(' ')}
        >
          <Cloud className="h-4 w-4" /> Mi cuenta
        </button>
        {pairAvailable && (
          <button
            type="button"
            onClick={() => {
              setMode('pair')
              setError(null)
            }}
            className={[
              'flex items-center justify-center gap-2 rounded-xl border px-3 py-2.5 text-[12px] font-semibold transition-colors',
              effectiveMode === 'pair' ? 'border-brand bg-brand-soft text-brand' : 'border-line bg-surface text-muted hover:text-ink',
            ].join(' ')}
          >
            <QrCode className="h-4 w-4" /> Vincular dispositivo
          </button>
        )}
      </div>

      <form onSubmit={submit} className="space-y-4">
        {effectiveMode === 'login' ? (
          <>
            <Field label="Correo de la cuenta del taller" required>
              <Input
                type="email"
                value={email}
                onChange={(event) => setEmail(event.target.value)}
                autoComplete="username"
                placeholder="admin@taller.com"
                autoFocus
              />
            </Field>
            <PasswordInput
              label="Contraseña de la cuenta del taller"
              value={password}
              onChange={setPassword}
              autoComplete="current-password"
              placeholder="Tu contraseña"
              required
            />
          </>
        ) : (
          <>
            <div className="rounded-2xl border border-line bg-surface p-3">
              <Button type="button" variant="secondary" leftIcon={ScanLine} onClick={() => setScannerOpen(true)} className="w-full">
                Escanear QR de vinculación
              </Button>
              <p className="mt-2 text-center text-[10.5px] leading-relaxed text-muted">
                El QR debe generarse desde <strong>Ajustes → Dispositivos</strong> en un equipo que ya tiene acceso.
              </p>
            </div>
            <Field label="Código o enlace de vinculación" required>
              <Input
                value={token}
                onChange={(event) => setToken(event.target.value)}
                placeholder="Pega aquí el código de invitación"
                autoCapitalize="off"
                autoCorrect="off"
              />
            </Field>
          </>
        )}

        <div className="grid gap-3 sm:grid-cols-2">
          <PasswordInput
            label="PIN local de este dispositivo"
            value={pin}
            onChange={setPin}
            autoComplete="new-password"
            placeholder="4 a 6 dígitos"
            required
          />
          <PasswordInput
            label="Confirmar PIN local"
            value={confirmPin}
            onChange={setConfirmPin}
            autoComplete="new-password"
            placeholder="Repite el PIN"
            required
          />
        </div>
        <p className="-mt-2 text-[10.5px] leading-relaxed text-muted">
          El PIN permite desbloquear y trabajar sin internet. No reemplaza la contraseña de tu cuenta; puedes cambiarlo más adelante desde Seguridad.
        </p>

        <Checkbox checked={remember} onCheckedChange={setRemember} label="Mantener sesión iniciada en este dispositivo" />

        {error && (
          <div className="flex items-start gap-2 rounded-xl border border-danger/25 bg-danger-soft px-3 py-2.5 text-danger">
            <CircleAlert className="mt-0.5 h-4 w-4 shrink-0" />
            <p className="text-[11.5px] leading-relaxed">{error}</p>
          </div>
        )}

        <Button type="submit" size="lg" className="w-full" loading={busy} rightIcon={ArrowRight}>
          {effectiveMode === 'login' ? 'Entrar al taller' : 'Vincular y entrar'}
        </Button>

        {!config && (
          <p className="rounded-xl border border-warn/30 bg-warn-soft px-3 py-2 text-[11px] leading-relaxed text-warn">
            Aún no se detectó la configuración de la nube. Escanea el QR de vinculación para recibirla, o pide al
            administrador que configure la conexión fija del despliegue.
          </p>
        )}

        <div className="rounded-xl border border-line bg-surface px-3 py-2.5 text-[10.5px] leading-relaxed text-muted">
          <p className="font-semibold text-ink">No se crea una cuenta nueva.</p>
          <p>
            “Mi cuenta” valida la cuenta del taller en la nube. “Vincular dispositivo” autoriza este equipo con su
            propio acceso. En ambos casos se descargan los datos del taller y luego puedes trabajar sin internet.
          </p>
        </div>
      </form>

      <PairCodeScanner open={scannerOpen} onClose={() => setScannerOpen(false)} onDetected={handleScanned} />
    </AuthLayout>
  )
}
