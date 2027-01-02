import { useCallback, useEffect, useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import { CircleAlert, Copy, Loader2, QrCode as QrIcon, RefreshCw, Smartphone, Trash2, UserRound } from 'lucide-react'
import { SectionCard, Badge } from '../ui/Misc'
import { Button } from '../ui/Button'
import { Field, Input, Select } from '../ui/Field'
import { QrCode } from '../ui/QrCode'
import { useToast } from '../ui/Toast'
import { useConfirm } from '../ui/Modal'
import { useSettings } from '../../providers/SettingsProvider'
import { buildPairingLink, resolveCloudConfig } from '../../lib/cloud-config'
import {
  cloudUserEmail,
  createDevicePairing,
  hasCloudSession,
  listCloudDevices,
  revokeCloudDevice,
  type CloudDevice,
} from '../../lib/cloud-auth'
import { copyText, formatDateTime } from '../../lib/utils'

interface CreatedPairing {
  token: string
  expiresAt: string
  shopId: string
  role: 'technician' | 'admin'
}

export function DevicesSection() {
  const { settings } = useSettings()
  const toast = useToast()
  const confirm = useConfirm()
  const config = useMemo(() => resolveCloudConfig(settings), [settings])
  const [checking, setChecking] = useState(true)
  const [sessionEmail, setSessionEmail] = useState<string | null>(null)
  const [hasSession, setHasSession] = useState(false)
  const [devices, setDevices] = useState<CloudDevice[]>([])
  const [loading, setLoading] = useState(false)
  const [name, setName] = useState('')
  const [role, setRole] = useState<'technician' | 'admin'>('technician')
  const [creating, setCreating] = useState(false)
  const [pairing, setPairing] = useState<CreatedPairing | null>(null)
  const [error, setError] = useState<string | null>(null)

  const loadDevices = useCallback(async () => {
    if (!config) return
    setLoading(true)
    try {
      const rows = await listCloudDevices(config)
      setDevices(rows)
    } catch (err) {
      setError(err instanceof Error ? err.message : 'No se pudieron cargar los dispositivos.')
    } finally {
      setLoading(false)
    }
  }, [config])

  useEffect(() => {
    if (!config) {
      setChecking(false)
      return
    }
    void (async () => {
      setChecking(true)
      try {
        const active = await hasCloudSession(config)
        setHasSession(active)
        if (active) {
          setSessionEmail(await cloudUserEmail(config))
          await loadDevices()
        }
      } finally {
        setChecking(false)
      }
    })()
  }, [config, loadDevices])

  const create = async () => {
    if (!config) return
    setError(null)
    setCreating(true)
    try {
      const created = await createDevicePairing(config, role, name)
      setPairing({ ...created, shopId: created.shopId || config.shopId || '', role })
      setName('')
      toast.success('Invitación creada', 'El QR vence en 10 minutos y solo puede usarse una vez.')
      await loadDevices()
    } catch (err) {
      const message = err instanceof Error ? err.message : 'No se pudo crear la invitación.'
      setError(message)
      toast.error('No se pudo crear la invitación', message)
    } finally {
      setCreating(false)
    }
  }

  const revoke = async (device: CloudDevice) => {
    if (!config) return
    const ok = await confirm({
      title: '¿Revocar este dispositivo?',
      description: `“${device.name}” perderá el acceso a la sincronización. Los datos que ya tenga descargados podrían seguir visibles sin conexión hasta que vuelva a conectarse.`,
      tone: 'danger',
      confirmText: 'Revocar dispositivo',
      icon: Trash2,
    })
    if (!ok) return
    try {
      await revokeCloudDevice(config, device.id)
      toast.success('Dispositivo revocado')
      await loadDevices()
    } catch (err) {
      const message = err instanceof Error ? err.message : 'No se pudo revocar.'
      setError(message)
      toast.error('No se pudo revocar', message)
    }
  }

  if (!config) {
    return (
      <SectionCard title="Dispositivos y acceso" description="Vincula teléfonos o computadoras del taller con un QR." icon={Smartphone}>
        <div className="rounded-2xl border border-warn/30 bg-warn-soft px-4 py-4 text-[12px] leading-relaxed text-warn">
          Este despliegue todavía no tiene una conexión fija a Supabase. Configura la URL y la anon key en Integraciones
          o declara <code className="rounded bg-white/50 px-1">VITE_SUPABASE_URL</code> y{' '}
          <code className="rounded bg-white/50 px-1">VITE_SUPABASE_ANON_KEY</code> en el hosting para que un dispositivo
          nuevo pueda entrar sin pedir la configuración del taller.
        </div>
      </SectionCard>
    )
  }

  if (checking) {
    return (
      <SectionCard title="Dispositivos y acceso" description="Vincula teléfonos o computadoras del taller con un QR." icon={Smartphone}>
        <p className="flex items-center gap-2 text-[12px] text-muted">
          <Loader2 className="h-4 w-4 animate-spin" /> Consultando la sesión del taller…
        </p>
      </SectionCard>
    )
  }

  if (!hasSession) {
    return (
      <SectionCard title="Dispositivos y acceso" description="Vincula teléfonos o computadoras del taller con un QR." icon={Smartphone}>
        <div className="rounded-2xl border border-line bg-canvas px-4 py-4">
          <p className="text-[12.5px] font-semibold text-ink">Este dispositivo aún no tiene sesión en la nube.</p>
          <p className="mt-1 text-[11.5px] leading-relaxed text-muted">
            Entra con la cuenta del taller para poder generar QR de administrador o técnico. La sesión en la nube no es
            la misma que el PIN local: es la cuenta que autoriza el taller.
          </p>
          <Link
            to="/acceso?switch=1"
            className="mt-3 inline-flex items-center gap-2 rounded-xl bg-brand px-3 py-2 text-[12px] font-semibold text-brand-ink hover:brightness-105"
          >
            Entrar con la cuenta del taller
          </Link>
        </div>
      </SectionCard>
    )
  }

  const link = pairing ? buildPairingLink(pairing.token, { ...config, shopId: pairing.shopId || config.shopId }) : ''

  return (
    <>
      <SectionCard
        title="Dispositivos y acceso"
        description={`Sesión de nube: ${sessionEmail || 'cuenta del taller'}. Cada dispositivo vinculado tiene su propio acceso.`}
        icon={Smartphone}
        action={
          <Button variant="secondary" size="sm" leftIcon={RefreshCw} loading={loading} onClick={() => void loadDevices()}>
            Actualizar
          </Button>
        }
      >
        <div className="grid gap-3 sm:grid-cols-[1fr_170px_auto] sm:items-end">
          <Field label="Nombre del dispositivo o técnico" hint="Ej.: Celular de Juan Pérez">
            <Input value={name} onChange={(event) => setName(event.target.value)} placeholder="Celular de Juan Pérez" />
          </Field>
          <Field label="Rol de la invitación">
            <Select
              value={role}
              onValueChange={(value) => setRole(value as 'technician' | 'admin')}
              options={[
                { value: 'technician', label: 'Técnico' },
                { value: 'admin', label: 'Administrador' },
              ]}
            />
          </Field>
          <Button leftIcon={QrIcon} loading={creating} onClick={() => void create()}>
            Generar QR
          </Button>
        </div>

        {error && (
          <div className="mt-3 flex items-start gap-2 rounded-xl border border-danger/25 bg-danger-soft px-3 py-2.5 text-danger">
            <CircleAlert className="mt-0.5 h-4 w-4 shrink-0" />
            <p className="text-[11.5px] leading-relaxed">{error}</p>
          </div>
        )}

        {pairing && (
          <div className="mt-4 rounded-2xl border border-brand/25 bg-brand-soft/50 p-4">
            <div className="flex flex-col gap-4 sm:flex-row">
              <div className="shrink-0 self-center">
                <QrCode value={link} size={206} level="L" title="Vincular dispositivo con este QR" />
              </div>
              <div className="min-w-0 flex-1">
                <p className="text-[13px] font-bold text-ink">QR de vinculación listo</p>
                <p className="mt-1 text-[11.5px] leading-relaxed text-muted">
                  Abre la aplicación en el dispositivo nuevo, elige <strong>Vincular dispositivo</strong> y escanea este
                  código. Vence en 10 minutos y solo sirve una vez.
                </p>
                <div className="mt-2 rounded-xl border border-line bg-surface px-3 py-2 text-[11px]">
                  <p><span className="font-semibold text-ink">Rol:</span> {pairing.role === 'admin' ? 'Administrador' : 'Técnico'}</p>
                  <p><span className="font-semibold text-ink">Vence:</span> {formatDateTime(pairing.expiresAt)}</p>
                </div>
                <div className="mt-3 flex flex-wrap gap-2">
                  <Button
                    variant="secondary"
                    size="sm"
                    leftIcon={Copy}
                    onClick={() => {
                      void copyText(link).then(() => toast.success('Enlace copiado'))
                    }}
                  >
                    Copiar enlace
                  </Button>
                  <Button
                    variant="secondary"
                    size="sm"
                    leftIcon={Copy}
                    onClick={() => {
                      void copyText(pairing.token).then(() => toast.success('Código copiado'))
                    }}
                  >
                    Copiar código
                  </Button>
                  <Button variant="secondary" size="sm" onClick={() => setPairing(null)}>
                    Ocultar QR
                  </Button>
                </div>
              </div>
            </div>
          </div>
        )}
      </SectionCard>

      <SectionCard title="Dispositivos vinculados" description="Los dispositivos con rol técnico solo tienen acceso operativo." icon={UserRound}>
        {loading && devices.length === 0 ? (
          <p className="flex items-center gap-2 text-[12px] text-muted">
            <Loader2 className="h-4 w-4 animate-spin" /> Cargando dispositivos…
          </p>
        ) : devices.length === 0 ? (
          <div className="rounded-2xl border border-line bg-canvas px-4 py-5 text-center">
            <Smartphone className="mx-auto h-6 w-6 text-faint" />
            <p className="mt-2 text-[12.5px] font-semibold text-ink">Todavía no hay dispositivos vinculados.</p>
            <p className="mt-1 text-[11.5px] text-muted">Genera un QR arriba para autorizar el primero.</p>
          </div>
        ) : (
          <div className="divide-y divide-line">
            {devices.map((device) => {
              const revoked = Boolean(device.revokedAt)
              return (
                <div key={device.id} className="flex flex-col gap-2 py-3 sm:flex-row sm:items-center">
                  <div className="flex min-w-0 flex-1 items-center gap-3">
                    <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-canvas text-muted">
                      <Smartphone className="h-[18px] w-[18px]" />
                    </span>
                    <div className="min-w-0">
                      <p className="flex flex-wrap items-center gap-2 text-[12.5px] font-semibold text-ink">
                        {device.name}
                        <Badge tone={revoked ? 'neutral' : device.role === 'admin' ? 'brand' : 'info'}>
                          {revoked ? 'Revocado' : device.role === 'admin' ? 'Administrador' : 'Técnico'}
                        </Badge>
                      </p>
                      <p className="text-[10.5px] text-muted">
                        Vinculado {device.createdAt ? formatDateTime(device.createdAt) : '—'}
                        {device.revokedAt ? ` · revocado ${formatDateTime(device.revokedAt)}` : ''}
                      </p>
                    </div>
                  </div>
                  {!revoked && (
                    <Button variant="secondary" size="sm" leftIcon={Trash2} onClick={() => void revoke(device)}>
                      Revocar
                    </Button>
                  )}
                </div>
              )
            })}
          </div>
        )}
      </SectionCard>
    </>
  )
}
