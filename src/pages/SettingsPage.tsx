import { useEffect, useRef, useState } from 'react'
import { useNavigate, useSearchParams } from 'react-router-dom'
import { useLiveQuery } from 'dexie-react-hooks'
import {
  Building2,
  CircleAlert,
  CircleCheck,
  Cloud,
  CloudOff,
  Copy,
  Database,
  Download,
  Eye,
  EyeOff,
  FileText,
  HardDriveDownload,
  HardDriveUpload,
  Image,
  KeyRound,
  Loader2,
  Lock,
  LogOut,
  Paintbrush,
  Palette,
  Plug,
  RefreshCw,
  Save,
  Settings as SettingsIcon,
  ShieldCheck,
  Smartphone,
  Sparkles,
  Trash2,
  Upload,
  Wallet,
  Wrench,
} from 'lucide-react'
import schemaSql from '../../supabase/schema.sql?raw'
import type { ApiConfig, CounterConfig, PaymentMethodConfig, ReportBrandTemplate, ReportReasonTemplate, ReportSettings, Settings } from '../lib/types'
import { db, formatFolio } from '../lib/db'
import { createDefaultSettings, DEFAULT_PAYMENT_METHODS, SETTINGS_ID } from '../lib/settings-defaults'
import { applySettingsToDom, useSettings } from '../providers/SettingsProvider'
import { useSync } from '../providers/SyncProvider'
import { useAuth } from '../providers/AuthProvider'
import { runSync, resetSyncCursor } from '../lib/sync'
import { passwordIssues, pinIssues } from '../lib/local-auth'
import { PasswordInput } from '../components/auth/PasswordInput'
import { RecoveryCodeCard } from '../components/auth/RecoveryCodeCard'
import { SeasonalThemeSection } from '../components/settings/SeasonalThemeSection'
import { DevicesSection } from '../components/settings/DevicesSection'
import { buildBackup, restoreBackup, validateBackup, clearAllData } from '../lib/backup'
import { clientFromSettings, ensureCloudShop, getSupabaseClient, signIn, signOut, signUp, translateAuthError, getSessionUser } from '../lib/supabase'
import { lookupDni, lookupRuc } from '../lib/dni'
import { orderBalance, orderCharge, orderPaid } from '../lib/order-math'
import { compressImage, copyText, downloadFile, formatDateOnly, formatDateTime, humanBytes, money, onlyDigits, todayKey, toCsv, uuid } from '../lib/utils'
import { useToast } from '../components/ui/Toast'
import { Modal, useConfirm } from '../components/ui/Modal'
import { PageHeader, SectionCard, Badge, InfoRow } from '../components/ui/Misc'
import { Button, IconButton } from '../components/ui/Button'
import { ChipsInput, Field, Input, MoneyInput, Segmented, Select, Switch, Textarea } from '../components/ui/Field'
import { Logo, Seal } from '../components/brand/Logo'
import { cn } from '../lib/utils'

type TabKey = 'business' | 'brand' | 'operation' | 'documents' | 'reports' | 'integrations' | 'security' | 'devices' | 'data'

const TABS: { value: TabKey; label: string; icon: typeof Building2 }[] = [
  { value: 'business', label: 'Negocio', icon: Building2 },
  { value: 'brand', label: 'Marca y tema', icon: Palette },
  { value: 'operation', label: 'Operación', icon: Wrench },
  { value: 'documents', label: 'Documentos', icon: ShieldCheck },
  { value: 'reports', label: 'Informes', icon: FileText },
  { value: 'integrations', label: 'Integraciones', icon: Plug },
  { value: 'security', label: 'Seguridad', icon: Lock },
  { value: 'devices', label: 'Dispositivos', icon: Smartphone },
  { value: 'data', label: 'Datos y respaldo', icon: Database },
]

export default function AjustesPage() {
  const [searchParams] = useSearchParams()
  const initial = (searchParams.get('tab') as TabKey | null) || 'business'
  const [tab, setTab] = useState<TabKey>(TABS.some((t) => t.value === initial) ? initial : 'business')

  return (
    <div className="anim-fade-up">
      <PageHeader
        title="Ajustes"
        subtitle="Marca blanca, operación, seguridad, documentos legales, integraciones y respaldo. Todos los datos viven en tu dispositivo."
        icon={SettingsIcon}
      />

      <div className="grid gap-4 lg:grid-cols-[220px_1fr]">
        <div className="no-scrollbar -mx-1 flex gap-1 overflow-x-auto px-1 pb-1 lg:mx-0 lg:flex-col lg:overflow-visible lg:px-0">
          {TABS.map((item) => {
            const Icon = item.icon
            const active = tab === item.value
            return (
              <button
                key={item.value}
                type="button"
                onClick={() => setTab(item.value)}
                className={cn(
                  'flex shrink-0 items-center gap-2 rounded-xl px-3 py-2.5 text-[12.5px] font-semibold transition-colors lg:w-full',
                  active ? 'bg-brand-soft text-brand' : 'text-muted hover:bg-surface hover:text-ink',
                )}
              >
                <Icon className="h-4 w-4" /> {item.label}
              </button>
            )
          })}
        </div>

        <div className="min-w-0 space-y-4">
          {tab === 'business' && <BusinessSection />}
          {tab === 'brand' && <BrandSection />}
          {tab === 'operation' && <OperationSection />}
          {tab === 'documents' && <DocumentsSection />}
      {tab === 'reports' && <ReportsSection />}
          {tab === 'integrations' && <IntegrationsSection />}
          {tab === 'security' && <SecuritySection />}
          {tab === 'devices' && <DevicesSection />}
          {tab === 'data' && <DataSection />}
        </div>
      </div>
    </div>
  )
}

function SaveRow({ saving, onSave, label = 'Guardar cambios', extra }: { saving: boolean; onSave: () => void; label?: string; extra?: React.ReactNode }) {
  return (
    <div className="mt-4 flex flex-wrap items-center justify-between gap-2 border-t border-line pt-3">
      {extra || <span className="text-[11px] text-faint">Los cambios se guardan en este dispositivo.</span>}
      <Button leftIcon={Save} loading={saving} onClick={onSave}>
        {label}
      </Button>
    </div>
  )
}

function useSectionSave() {
  const { update } = useSettings()
  const toast = useToast()
  const [saving, setSaving] = useState(false)
  const save = async (mutator: (draft: Settings) => void, message = 'Ajustes guardados') => {
    setSaving(true)
    try {
      await update(mutator)
      toast.success(message)
      return true
    } catch (error) {
      toast.error('No se pudo guardar', error instanceof Error ? error.message : undefined)
      return false
    } finally {
      setSaving(false)
    }
  }
  return { saving, save }
}

// ==================================================================
// BUSINESS
// ==================================================================
function BusinessSection() {
  const { settings } = useSettings()
  const { saving, save } = useSectionSave()
  const [business, setBusiness] = useState(() => ({ ...settings.business }))
  const [businessDirty, setBusinessDirty] = useState(false)

  useEffect(() => {
    if (!businessDirty) setBusiness({ ...settings.business })
  }, [settings.updatedAt, businessDirty])

  const set = (patch: Partial<typeof business>) => {
    setBusiness((prev) => ({ ...prev, ...patch }))
    setBusinessDirty(true)
  }

  return (
    <>
      <SectionCard title="Identidad del negocio" description="Se imprime en tickets, actas y reportes." icon={Building2}>
        <div className="grid gap-3 sm:grid-cols-2">
          <Field label="Nombre comercial" required>
            <Input value={business.name} onChange={(e) => set({ name: e.target.value })} placeholder="SERVITEC R&J" />
          </Field>
          <Field label="Eslogan / giro">
            <Input value={business.tagline} onChange={(e) => set({ tagline: e.target.value })} placeholder="Servicio Técnico Especializado" />
          </Field>
          <Field label="RUC">
            <Input value={business.ruc} onChange={(e) => set({ ruc: onlyDigits(e.target.value).slice(0, 11) })} className="font-mono" />
          </Field>
          <Field label="Teléfono / WhatsApp">
            <Input value={business.phone} onChange={(e) => set({ phone: onlyDigits(e.target.value).slice(0, 12) })} />
          </Field>
          <Field label="WhatsApp para enlaces">
            <Input value={business.whatsapp} onChange={(e) => set({ whatsapp: onlyDigits(e.target.value).slice(0, 12) })} />
          </Field>
          <Field label="Correo">
            <Input value={business.email} onChange={(e) => set({ email: e.target.value })} type="email" placeholder="taller@correo.com" />
          </Field>
          <Field label="Dirección">
            <Input value={business.address} onChange={(e) => set({ address: e.target.value })} placeholder="Ricardo Palma 672" />
          </Field>
          <Field label="Ciudad por defecto">
            <Input value={business.city} onChange={(e) => set({ city: e.target.value })} placeholder="Iquitos" />
          </Field>
          <Field label="Responsable técnico">
            <Input value={business.technician} onChange={(e) => set({ technician: e.target.value })} placeholder="Nombre del técnico" />
          </Field>
          <Field label="Sitio web / red social">
            <Input value={business.website} onChange={(e) => set({ website: e.target.value })} placeholder="Opcional" />
          </Field>
          <Field label="Horario de atención" className="sm:col-span-2" hint="Se imprime en tickets y actas.">
            <Textarea rows={2} value={business.schedule} onChange={(e) => set({ schedule: e.target.value })} />
          </Field>
        </div>
        <SaveRow
          saving={saving}
          onSave={async () => {
            const ok = await save((draft) => {
              draft.business = business
            }, 'Ajustes guardados')
            if (ok) setBusinessDirty(false)
          }}
        />
      </SectionCard>

      <SectionCard title="Marca blanca" description="Cambia la identidad sin tocar el código. El nombre se usa en la app, el título del navegador y los documentos." icon={Sparkles}>
        <div className="rounded-xl border border-line bg-canvas px-3 py-2.5 text-[11.5px] leading-relaxed text-muted">
          Esta instalación está configurada para <strong className="text-ink">{settings.business.name}</strong>. Puedes renombrarla para
          otro taller, cambiar RUC, colores, logo y sello; los datos existentes permanecen.
        </div>
      </SectionCard>
    </>
  )
}

// ==================================================================
// BRAND
// ==================================================================
function BrandSection() {
  const { settings, update } = useSettings()
  const toast = useToast()
  const { saving, save } = useSectionSave()
  const [brand, setBrand] = useState(() => ({ ...settings.branding }))
  const [brandDirty, setBrandDirty] = useState(false)
  const logoRef = useRef<HTMLInputElement>(null)
  const sealRef = useRef<HTMLInputElement>(null)

  // Si el branding llega por sync, refresca solo cuando no hay cambios sin guardar.
  useEffect(() => {
    if (!brandDirty) setBrand({ ...settings.branding })
  }, [settings.updatedAt, brandDirty])

  const set = (patch: Partial<typeof brand>) => {
    setBrand((prev) => ({ ...prev, ...patch }))
    setBrandDirty(true)
  }

  const upload = async (file: File | undefined, kind: 'logo' | 'seal') => {
    if (!file) return
    try {
      const dataUrl = await compressImage(file, kind === 'logo' ? 900 : 700, 0.9)
      setBrand((prev) => ({ ...prev, [kind === 'logo' ? 'logoDataUrl' : 'sealDataUrl']: dataUrl }))
      await update((draft) => {
        if (kind === 'logo') draft.branding.logoDataUrl = dataUrl
        else draft.branding.sealDataUrl = dataUrl
      })
      toast.success(kind === 'logo' ? 'Logo actualizado' : 'Sello actualizado')
    } catch {
      toast.error('No se pudo procesar la imagen')
    }
  }

  const setTheme = async (theme: Settings['branding']['theme']) => {
    setBrand((prev) => ({ ...prev, theme }))
    await update((draft) => {
      draft.branding.theme = theme
    })
  }

  return (
    <>
      <SectionCard title="Tema de apariencia" description="Claro, oscuro o automático según el sistema." icon={Paintbrush}>
        <Segmented
          value={settings.branding.theme}
          onChange={(value) => void setTheme(value as Settings['branding']['theme'])}
          options={[
            { value: 'light', label: 'Claro' },
            { value: 'dark', label: 'Oscuro' },
            { value: 'auto', label: 'Automático' },
          ]}
          className="max-w-md"
        />
        <p className="mt-2 text-[11.5px] text-muted">
          El tema se aplica al instante. Los documentos impresos siempre usan fondo blanco.
        </p>
      </SectionCard>

      <SeasonalThemeSection />

      <SectionCard title="Colores institucionales" description="Acento general y colores por tipo de servicio." icon={Palette}>
        <div className="grid gap-3 sm:grid-cols-3">
          <ColorField label="Color institucional" value={brand.brandColor} onChange={(value) => set({ brandColor: value })} />
          <ColorField label="Acento En Garantía (EG)" value={brand.egColor} onChange={(value) => set({ egColor: value })} />
          <ColorField label="Acento Fuera de Garantía (FG)" value={brand.fgColor} onChange={(value) => set({ fgColor: value })} />
        </div>
        <div className="mt-3 grid gap-2 sm:grid-cols-2">
          <div className="rounded-xl border border-eg/30 bg-eg-soft p-3">
            <div className="flex items-center gap-2">
              <span className="h-2.5 w-2.5 rounded-full" style={{ background: brand.egColor }} />
              <p className="text-[12px] font-bold text-eg">Ticket / acta EG</p>
            </div>
            <p className="mt-0.5 text-[11px] text-muted">Verde por defecto. Se usa en todo el flujo de garantía.</p>
          </div>
          <div className="rounded-xl border border-fg/30 bg-fg-soft p-3">
            <div className="flex items-center gap-2">
              <span className="h-2.5 w-2.5 rounded-full" style={{ background: brand.fgColor }} />
              <p className="text-[12px] font-bold text-fg">Ticket / acta FG</p>
            </div>
            <p className="mt-0.5 text-[11px] text-muted">Azul por defecto. Se usa en servicios fuera de garantía.</p>
          </div>
        </div>
        <div className="mt-3 flex flex-wrap gap-2">
          <Button
            variant="secondary"
            size="sm"
            leftIcon={RefreshCw}
            onClick={() => {
              setBrand((prev) => ({ ...prev, brandColor: '#4f46e5', egColor: '#059669', fgColor: '#2563eb' }))
              setBrandDirty(true)
            }}
          >
            Restablecer paleta
          </Button>
          <Button
            variant="secondary"
            size="sm"
            leftIcon={Eye}
            onClick={() => {
              applySettingsToDom({ ...settings, branding: { ...settings.branding, ...brand } })
              toast.info('Vista previa aplicada', 'Guarda para conservar los colores.')
            }}
          >
            Vista previa
          </Button>
        </div>
        <SaveRow
          saving={saving}
          onSave={async () => {
            const ok = await save(
              (draft) => {
                draft.branding = { ...draft.branding, ...brand, theme: draft.branding.theme }
              },
              'Marca actualizada',
            )
            if (ok) setBrandDirty(false)
          }}
        />
      </SectionCard>

      <SectionCard title="Logo y sello del taller" description="Se estampan en tickets, actas y reportes." icon={Image}>
        <div className="grid gap-4 sm:grid-cols-2">
          <div className="rounded-xl border border-line p-3">
            <p className="text-[11px] font-bold uppercase tracking-wider text-faint">Logo</p>
            <div className="mt-2 flex h-28 items-center justify-center rounded-lg bg-canvas">
              {brand.logoDataUrl ? (
                <img src={brand.logoDataUrl} alt="Logo" className="max-h-24 max-w-full object-contain" />
              ) : (
                <Logo size="xl" />
              )}
            </div>
            <div className="mt-2 flex gap-1.5">
              <Button variant="secondary" size="sm" leftIcon={Upload} onClick={() => logoRef.current?.click()}>
                Subir logo
              </Button>
              {brand.logoDataUrl && (
                <Button
                  variant="ghost"
                  size="sm"
                  leftIcon={Trash2}
                  onClick={async () => {
                    setBrand((prev) => ({ ...prev, logoDataUrl: null }))
                    await update((draft) => {
                      draft.branding.logoDataUrl = null
                    })
                  }}
                >
                  Quitar
                </Button>
              )}
            </div>
            <input ref={logoRef} type="file" accept="image/*" className="hidden" onChange={(e) => void upload(e.target.files?.[0], 'logo')} />
          </div>

          <div className="rounded-xl border border-line p-3">
            <p className="text-[11px] font-bold uppercase tracking-wider text-faint">Firma / sello</p>
            <div className="mt-2 flex h-28 items-center justify-center rounded-lg bg-canvas">
              {brand.sealDataUrl ? (
                <img src={brand.sealDataUrl} alt="Sello" className="max-h-24 max-w-full object-contain" />
              ) : (
                <Seal size="lg" />
              )}
            </div>
            <div className="mt-2 flex gap-1.5">
              <Button variant="secondary" size="sm" leftIcon={Upload} onClick={() => sealRef.current?.click()}>
                Subir sello
              </Button>
              {brand.sealDataUrl && (
                <Button
                  variant="ghost"
                  size="sm"
                  leftIcon={Trash2}
                  onClick={async () => {
                    setBrand((prev) => ({ ...prev, sealDataUrl: null }))
                    await update((draft) => {
                      draft.branding.sealDataUrl = null
                    })
                  }}
                >
                  Quitar
                </Button>
              )}
            </div>
            <input ref={sealRef} type="file" accept="image/*" className="hidden" onChange={(e) => void upload(e.target.files?.[0], 'seal')} />
          </div>
        </div>

        <div className="mt-3 grid gap-3 sm:grid-cols-2">
          <Field label="Texto del sello (si no cargas imagen)">
            <Textarea rows={2} value={brand.sealText} onChange={(e) => set({ sealText: e.target.value })} />
          </Field>
          <Field label="Monograma" hint="Se usa como logo por defecto (1 o 2 letras).">
            <Input
              value={brand.monogram}
              maxLength={2}
              onChange={(e) => set({ monogram: e.target.value.toUpperCase() })}
              className="font-display text-lg"
            />
          </Field>
        </div>
        <div className="mt-3 flex items-center justify-between gap-3 rounded-xl bg-canvas px-3 py-2.5">
          <div>
            <p className="text-[12px] font-semibold text-ink">Mostrar logo en documentos</p>
            <p className="text-[11px] text-muted">Si está desactivado, solo se imprime el nombre del taller.</p>
          </div>
          <Switch checked={brand.showLogoOnTicket} onCheckedChange={(checked) => set({ showLogoOnTicket: checked })} />
        </div>
        <SaveRow
          saving={saving}
          onSave={async () => {
            const ok = await save(
              (draft) => {
                draft.branding = { ...draft.branding, ...brand, theme: draft.branding.theme }
              },
              'Branding actualizado',
            )
            if (ok) setBrandDirty(false)
          }}
        />
      </SectionCard>
    </>
  )
}

function ColorField({ label, value, onChange }: { label: string; value: string; onChange: (value: string) => void }) {
  return (
    <Field label={label}>
      <div className="flex items-center gap-2 rounded-xl border border-line bg-surface p-1.5">
        <input
          type="color"
          value={value}
          onChange={(e) => onChange(e.target.value)}
          className="h-9 w-10 cursor-pointer rounded-lg border-0 bg-transparent p-0"
          aria-label={label}
        />
        <input
          value={value}
          onChange={(e) => onChange(e.target.value)}
          className="min-w-0 flex-1 bg-transparent font-mono text-[12px] uppercase text-ink outline-none"
          maxLength={7}
        />
      </div>
    </Field>
  )
}

// ==================================================================
// OPERATION
// ==================================================================
function OperationSection() {
  const { settings } = useSettings()
  const toast = useToast()
  const { saving, save } = useSectionSave()
  const [operation, setOperation] = useState(() => {
    const raw = JSON.parse(JSON.stringify(settings.operation)) as Settings['operation']
    const defaults = createDefaultSettings().operation.alerts
    return { ...raw, alerts: { ...defaults, ...(raw.alerts || {}) } }
  })
  const [pricing, setPricing] = useState(() => ({ ...settings.pricing }))
  const [counters, setCounters] = useState(() => JSON.parse(JSON.stringify(settings.counters)) as Settings['counters'])
  const [holidayDraft, setHolidayDraft] = useState('')
  const [operationDirty, setOperationDirty] = useState(false)
  const qrRef = useRef<HTMLInputElement>(null)

  // Refresca catálogos/alertas solo si no hay cambios pendientes.
  useEffect(() => {
    if (operationDirty) return
    const raw = JSON.parse(JSON.stringify(settings.operation)) as Settings['operation']
    const defaults = createDefaultSettings().operation.alerts
    setOperation({ ...raw, alerts: { ...defaults, ...(raw.alerts || {}) } })
    setPricing({ ...settings.pricing })
    setCounters(JSON.parse(JSON.stringify(settings.counters)) as Settings['counters'])
  }, [settings.updatedAt, operationDirty])

  const set = (patch: Partial<typeof operation>) => {
    setOperation((prev) => ({ ...prev, ...patch }))
    setOperationDirty(true)
  }
  const setAlert = (patch: Partial<Settings['operation']['alerts']>) => {
    setOperation((prev) => ({ ...prev, alerts: { ...prev.alerts, ...patch } }))
    setOperationDirty(true)
  }
  const setCounter = (kind: keyof Settings['counters'], patch: Partial<CounterConfig>) => {
    setCounters((prev) => ({ ...prev, [kind]: { ...prev[kind], ...patch } }))
    setOperationDirty(true)
  }

  const setPayment = (id: string, patch: Partial<PaymentMethodConfig>) => {
    setOperation((prev) => ({
      ...prev,
      paymentMethods: prev.paymentMethods.map((m) => (m.id === id ? { ...m, ...patch } : m)),
    }))
    setOperationDirty(true)
  }

  const yapeQr = operation.yapeQr || {
    dataUrl: null,
    holder: '',
    note: 'Escanea el QR y paga el monto indicado. Luego muestra tu constancia.',
  }

  const uploadYapeQr = async (file: File | undefined) => {
    if (!file) return
    try {
      const dataUrl = await compressImage(file, 700, 0.95)
      set({ yapeQr: { ...yapeQr, dataUrl } })
      toast.success('QR de Yape cargado', 'Pulsa Guardar cambios para conservarlo.')
    } catch {
      toast.error('No se pudo procesar la imagen del QR')
    }
  }

  return (
    <>
      <SectionCard title="Catálogos operativos" description="Marcas, tiendas, tipos de equipo y accesorios editables." icon={Wrench}>
        <div className="space-y-3">
          <Field label="Ciudad por defecto">
            <Input value={operation.defaultCity} onChange={(e) => set({ defaultCity: e.target.value })} placeholder="Iquitos" />
          </Field>
          <Field label="Marcas autorizadas (EG)" hint="Enter o coma para agregar.">
            <ChipsInput values={operation.brands} onChange={(brands) => set({ brands })} suggestions={['TCL', 'Philips', 'AOC', 'Imaco', 'ESAB', 'Samsung', 'LG']} />
          </Field>
          <Field label="Tiendas / proveedores" hint="Se sugieren al registrar garantías.">
            <ChipsInput values={operation.stores} onChange={(stores) => set({ stores })} suggestions={['Tottus', 'Promart', 'Falabella', 'La Curacao', 'Elektra']} />
          </Field>
          <Field label="Tipos de equipo">
            <ChipsInput values={operation.equipmentTypes} onChange={(equipmentTypes) => set({ equipmentTypes })} suggestions={['Televisor', 'Laptop', 'Impresora']} />
          </Field>
          <Field label="Accesorios recibidos">
            <ChipsInput values={operation.accessories} onChange={(accessories) => set({ accessories })} suggestions={['Cargador', 'Control remoto', 'Cable de poder']} />
          </Field>
        </div>

        <div className="mt-4">
          <p className="mb-1.5 text-[12.5px] font-semibold text-muted">Medios de pago</p>
          <div className="space-y-1.5">
            {operation.paymentMethods.map((method) => (
              <div key={method.id} className="flex items-center gap-2 rounded-xl border border-line px-3 py-2">
                <Switch checked={method.enabled} onCheckedChange={(checked) => setPayment(method.id, { enabled: checked })} />
                <Input
                  value={method.label}
                  onChange={(e) => setPayment(method.id, { label: e.target.value })}
                  className="h-9 flex-1 text-[12.5px]"
                />
                <span className="w-20 text-right font-mono text-[10px] text-faint">{method.id}</span>
              </div>
            ))}
            <Button
              variant="secondary"
              size="sm"
              onClick={() => {
                setOperation((prev) => ({
                  ...prev,
                  paymentMethods: [...prev.paymentMethods, { id: `metodo_${prev.paymentMethods.length + 1}`, label: 'Nuevo medio', enabled: true }],
                }))
                setOperationDirty(true)
              }}
            >
              + Agregar medio
            </Button>
          </div>
        </div>
      </SectionCard>

      <SectionCard title="Tarifas y plazos" description="Valores por defecto del flujo de servicios." icon={Wallet}>
        <div className="grid gap-3 sm:grid-cols-3">
          <Field label="Diagnóstico por defecto (FG)">
            <MoneyInput
              value={pricing.diagnosticFee}
              onValueChange={(value) => {
                setPricing((prev) => ({ ...prev, diagnosticFee: value }))
                setOperationDirty(true)
              }}
            />
          </Field>
          <Field label="Mano de obra por defecto">
            <MoneyInput
              value={pricing.defaultLabor}
              onValueChange={(value) => {
                setPricing((prev) => ({ ...prev, defaultLabor: value }))
                setOperationDirty(true)
              }}
            />
          </Field>
          <Field label="Garantía FG (días)">
            <Input
              type="number"
              min={0}
              value={operation.defaultWarrantyDays}
              onChange={(e) => set({ defaultWarrantyDays: Number(e.target.value) || 0 })}
            />
          </Field>
        </div>
      </SectionCard>

      <SectionCard
        title="Alertas de atención"
        description="Plazos en días hábiles. Sábados, domingos y feriados no cuentan."
        icon={CircleAlert}
      >
        <div className="grid gap-3 sm:grid-cols-3">
          <Field label="Días para diagnóstico" hint="Desde la recepción; EG y FG.">
            <Input
              type="number"
              min={1}
              value={operation.alerts.diagnosisBusinessDays}
              onChange={(e) => setAlert({ diagnosisBusinessDays: Math.max(1, Number(e.target.value) || 2) })}
            />
          </Field>
          <Field label="Días esperando aprobación">
            <Input
              type="number"
              min={1}
              value={operation.alerts.approvalBusinessDays}
              onChange={(e) => setAlert({ approvalBusinessDays: Math.max(1, Number(e.target.value) || 3) })}
            />
          </Field>
          <Field label="Días esperando repuesto">
            <Input
              type="number"
              min={1}
              value={operation.alerts.partBusinessDays}
              onChange={(e) => setAlert({ partBusinessDays: Math.max(1, Number(e.target.value) || 7) })}
            />
          </Field>
          <Field label="Días en reparación">
            <Input
              type="number"
              min={1}
              value={operation.alerts.repairBusinessDays}
              onChange={(e) => setAlert({ repairBusinessDays: Math.max(1, Number(e.target.value) || 3) })}
            />
          </Field>
          <Field label="Días listo sin recoger">
            <Input
              type="number"
              min={1}
              value={operation.alerts.readyBusinessDays}
              onChange={(e) => setAlert({ readyBusinessDays: Math.max(1, Number(e.target.value) || 3) })}
            />
          </Field>
          <Field label="Abandono (días calendario)" hint="No usa días hábiles.">
            <Input
              type="number"
              min={1}
              value={operation.abandonmentDays}
              onChange={(e) => set({ abandonmentDays: Math.max(1, Number(e.target.value) || 30) })}
            />
          </Field>
        </div>

        <div className="mt-4 rounded-xl border border-line p-3">
          <p className="text-[12px] font-bold text-ink">Feriados y días no laborables</p>
          <p className="mt-0.5 text-[11px] text-muted">
            Se excluyen del conteo hábil. Lista inicial de feriados nacionales del Perú editable.
          </p>
          <div className="mt-2 flex flex-wrap items-center gap-2">
            <Input
              type="date"
              value={holidayDraft}
              onChange={(e) => setHolidayDraft(e.target.value)}
              className="h-9 w-44"
            />
            <Button
              variant="secondary"
              size="sm"
              onClick={() => {
                if (!holidayDraft) return
                setAlert({ holidays: [...new Set([...operation.alerts.holidays, holidayDraft])].sort() })
                setHolidayDraft('')
              }}
            >
              Agregar fecha
            </Button>
          </div>
          <div className="mt-2 flex flex-wrap gap-1.5">
            {operation.alerts.holidays.length === 0 && <span className="text-[11px] text-faint">Sin feriados cargados.</span>}
            {operation.alerts.holidays.map((date) => (
              <button
                key={date}
                type="button"
                onClick={() => setAlert({ holidays: operation.alerts.holidays.filter((item) => item !== date) })}
                className="inline-flex items-center gap-1 rounded-lg border border-line bg-canvas px-2 py-1 font-mono text-[10.5px] text-muted transition-colors hover:border-danger/30 hover:text-danger"
                title="Quitar fecha"
              >
                {formatDateOnly(date)} · ×
              </button>
            ))}
          </div>
        </div>
        <SaveRow
          saving={saving}
          onSave={async () => {
            const ok = await save((draft) => {
              draft.operation = operation
              draft.pricing = pricing
              draft.counters = counters
            }, 'Operación guardada')
            if (ok) setOperationDirty(false)
          }}
        />
      </SectionCard>

      <SectionCard title="Correlativos" description="Prefijo, año y numeración editable." icon={Sparkles}>
        <div className="space-y-3">
          {(Object.keys(counters) as (keyof Settings['counters'])[]).map((kind) => {
            const label =
              kind === 'EG'
                ? 'En garantía (EG)'
                : kind === 'FG'
                  ? 'Fuera de garantía (FG)'
                  : kind === 'EQ'
                    ? 'Equipos (EQ)'
                    : kind === 'V'
                      ? 'Ventas (V)'
                      : 'Informes técnicos (INF)'
            return (
              <div key={kind} className="rounded-xl border border-line p-3">
                <div className="mb-2 flex items-center justify-between gap-2">
                  <p className="text-[12px] font-bold text-ink">{label}</p>
                  <span className="rounded-lg bg-brand-soft px-2 py-0.5 font-mono text-[11.5px] font-bold text-brand">
                    {formatFolio(kind, counters[kind])}
                  </span>
                </div>
                <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
                  <Field label="Prefijo">
                    <Input value={counters[kind].prefix} onChange={(e) => setCounter(kind, { prefix: e.target.value.toUpperCase() })} className="font-mono" />
                  </Field>
                  <Field label="Año">
                    <Input type="number" value={counters[kind].year} onChange={(e) => setCounter(kind, { year: Number(e.target.value) || new Date().getFullYear() })} />
                  </Field>
                  <Field label="Siguiente">
                    <Input type="number" min={1} value={counters[kind].next} onChange={(e) => setCounter(kind, { next: Math.max(1, Number(e.target.value) || 1) })} />
                  </Field>
                  <Field label="Dígitos">
                    <Input type="number" min={1} max={8} value={counters[kind].padding} onChange={(e) => setCounter(kind, { padding: Math.min(8, Math.max(1, Number(e.target.value) || 4)) })} />
                  </Field>
                </div>
              </div>
            )
          })}
        </div>
        <SaveRow
          saving={saving}
          onSave={async () => {
            const ok = await save((draft) => {
              draft.operation = operation
              draft.pricing = pricing
              draft.counters = counters
            }, 'Operación guardada')
            if (ok) setOperationDirty(false)
          }}
        />
      </SectionCard>

      <SectionCard
        title="QR de Yape para cobros"
        description="Se muestra en el modal de pago cuando el cliente elige Yape."
        icon={Wallet}
      >
        <div className="flex flex-col gap-4 sm:flex-row sm:items-start">
          <div className="flex h-44 w-44 shrink-0 items-center justify-center rounded-2xl border border-line bg-white p-3">
            {yapeQr.dataUrl ? (
              <img src={yapeQr.dataUrl} alt="QR de Yape" className="max-h-full max-w-full object-contain" />
            ) : (
              <div className="text-center text-[11px] text-faint">Sin QR cargado</div>
            )}
          </div>
          <div className="min-w-0 flex-1 space-y-3">
            <input
              ref={qrRef}
              type="file"
              accept="image/png,image/jpeg,image/webp"
              className="hidden"
              onChange={(e) => {
                void uploadYapeQr(e.target.files?.[0])
                e.target.value = ''
              }}
            />
            <div className="flex flex-wrap gap-2">
              <Button variant="secondary" leftIcon={Upload} onClick={() => qrRef.current?.click()}>
                {yapeQr.dataUrl ? 'Cambiar QR' : 'Subir QR'}
              </Button>
              {yapeQr.dataUrl && (
                <Button
                  variant="ghost"
                  leftIcon={Trash2}
                  className="text-danger hover:bg-danger-soft"
                  onClick={() => set({ yapeQr: { ...yapeQr, dataUrl: null } })}
                >
                  Quitar QR
                </Button>
              )}
            </div>
            <Field label="Titular o número de Yape" hint="Se muestra debajo del QR.">
              <Input
                value={yapeQr.holder}
                onChange={(e) => set({ yapeQr: { ...yapeQr, holder: e.target.value } })}
                placeholder="Ej. SERVITEC R&J · 923 835 011"
              />
            </Field>
            <Field label="Indicación para el cliente" hint="Texto breve que aparece junto al monto.">
              <Textarea
                rows={2}
                value={yapeQr.note}
                onChange={(e) => set({ yapeQr: { ...yapeQr, note: e.target.value } })}
              />
            </Field>
            <p className="rounded-xl bg-canvas px-3 py-2 text-[11px] leading-relaxed text-muted">
              El QR es una imagen estática: el monto no viene incluido en el código. La app muestra el monto a pagar para que el
              cliente lo escriba en Yape.
            </p>
          </div>
        </div>
        <SaveRow
          saving={saving}
          onSave={async () => {
            const ok = await save((draft) => {
              draft.operation = operation
              draft.pricing = pricing
              draft.counters = counters
            }, 'QR de Yape guardado')
            if (ok) setOperationDirty(false)
          }}
        />
      </SectionCard>
    </>
  )
}
// ==================================================================
function DocumentsSection() {
  const { settings } = useSettings()
  const { saving, save } = useSectionSave()
  const [documents, setDocuments] = useState(() => JSON.parse(JSON.stringify(settings.documents)) as Settings['documents'])
  const set = (patch: Partial<typeof documents>) => setDocuments((prev) => ({ ...prev, ...patch }))

  return (
    <>
      <SectionCard title="Impresión y formatos" description="Elige el formato inicial y qué información mostrar." icon={ShieldCheck}>
        <div className="grid gap-3 sm:grid-cols-2">
          <Field label="Formato inicial de impresión">
            <Select
              value={documents.printFormat}
              onValueChange={(value) => set({ printFormat: value as Settings['documents']['printFormat'] })}
              options={[
                { value: '80', label: 'Tiketera 80 mm' },
                { value: '58', label: 'Tiketera 58 mm' },
                { value: 'letter', label: 'Tamaño Carta' },
              ]}
            />
          </Field>
          <Field label="Garantía para servicios FG (días)">
            <Input type="number" min={0} value={documents.warrantyDaysFg} onChange={(e) => set({ warrantyDaysFg: Number(e.target.value) || 0 })} />
          </Field>
        </div>
        <div className="mt-3 space-y-2">
          <div className="flex items-center justify-between gap-3 rounded-xl bg-canvas px-3 py-2.5">
            <div>
              <p className="text-[12px] font-semibold text-ink">Mostrar horario de atención</p>
              <p className="text-[11px] text-muted">Se imprime en tickets y actas.</p>
            </div>
            <Switch checked={documents.showScheduleOnDocs} onCheckedChange={(checked) => set({ showScheduleOnDocs: checked })} />
          </div>
          <div className="flex items-center justify-between gap-3 rounded-xl bg-canvas px-3 py-2.5">
            <div>
              <p className="text-[12px] font-semibold text-ink">Incluir QR de seguimiento en el ticket</p>
              <p className="text-[11px] text-muted">El acta de entrega no lleva QR. La etiqueta del activo se imprime aparte.</p>
            </div>
            <Switch checked={documents.showQrOnTicket} onCheckedChange={(checked) => set({ showQrOnTicket: checked })} />
          </div>
        </div>
      </SectionCard>

      <SectionCard title="Textos legales" description="Se imprimen en tickets y actas. Usa un lenguaje claro y verificable." icon={ShieldCheck}>
        <div className="space-y-3">
          <Field label="Términos del ticket de ingreso">
            <Textarea rows={4} value={documents.ticketTerms} onChange={(e) => set({ ticketTerms: e.target.value })} />
          </Field>
          <Field label="Términos del acta de entrega">
            <Textarea rows={4} value={documents.deliveryTerms} onChange={(e) => set({ deliveryTerms: e.target.value })} />
          </Field>
          <Field label="Nota legal de protección" hint="Pérdida de información, daños ocultos, fluctuaciones eléctricas, manipulación externa.">
            <Textarea rows={4} value={documents.legalNote} onChange={(e) => set({ legalNote: e.target.value })} />
          </Field>
          <Field label="Texto de garantía FG">
            <Textarea rows={3} value={documents.warrantyTerms} onChange={(e) => set({ warrantyTerms: e.target.value })} />
          </Field>
          <Field label="Constancia de abandono" hint="Puedes usar {dias} para insertar el plazo configurado.">
            <Textarea rows={4} value={documents.abandonmentNote} onChange={(e) => set({ abandonmentNote: e.target.value })} />
          </Field>
          <Field label="Nota de firma">
            <Textarea rows={2} value={documents.signatureNote} onChange={(e) => set({ signatureNote: e.target.value })} />
          </Field>
          <Field label="Pie de página del ticket">
            <Textarea rows={2} value={documents.ticketFooter} onChange={(e) => set({ ticketFooter: e.target.value })} />
          </Field>
        </div>
        <SaveRow saving={saving} onSave={() => save((draft) => { draft.documents = documents }, 'Documentos actualizados')} />
      </SectionCard>
    </>
  )
}

// ==================================================================
// REPORTS
// ==================================================================
function defaultReportSettings(): ReportSettings {
  return createDefaultSettings().reports
}

function ReportsSection() {
  const { settings } = useSettings()
  const { saving, save } = useSectionSave()
  const [reports, setReports] = useState<ReportSettings>(() => JSON.parse(JSON.stringify(settings.reports || defaultReportSettings())) as ReportSettings)
  const [dirty, setDirty] = useState(false)
  const [brandId, setBrandId] = useState<string>(reports.brands[0]?.id || '')
  const [reasonId, setReasonId] = useState<string>(reports.reasons[0]?.id || '')

  useEffect(() => {
    if (!dirty) setReports(JSON.parse(JSON.stringify(settings.reports || defaultReportSettings())) as ReportSettings)
  }, [settings.updatedAt, dirty])

  const mutate = (fn: (draft: ReportSettings) => void) => {
    setReports((prev) => {
      const draft = JSON.parse(JSON.stringify(prev)) as ReportSettings
      fn(draft)
      return draft
    })
    setDirty(true)
  }

  const brand = reports.brands.find((item) => item.id === brandId) || reports.brands[0]
  const reason = reports.reasons.find((item) => item.id === reasonId) || reports.reasons[0]

  return (
    <>
      <SectionCard
        title="Plantillas de informes técnicos"
        description="Textos base editables por motivo y por marca. Los cambios se aplican a informes nuevos."
        icon={FileText}
      >
        <div className="grid gap-3 sm:grid-cols-3">
          <Field label="Referencia de garantía por defecto">
            <Input
              value={reports.defaultReference}
              onChange={(event) => mutate((draft) => { draft.defaultReference = event.target.value })}
            />
          </Field>
          <Field label="Cargo del responsable">
            <Input
              value={reports.defaultResponsibleRole}
              onChange={(event) => mutate((draft) => { draft.defaultResponsibleRole = event.target.value })}
            />
          </Field>
          <Field label="Pie general">
            <Input
              value={reports.defaultFooter}
              onChange={(event) => mutate((draft) => { draft.defaultFooter = event.target.value })}
            />
          </Field>
        </div>
        <p className="mt-3 rounded-xl bg-canvas px-3 py-2 text-[11px] leading-relaxed text-muted">
          El informe se sustenta en el manual de usuario y el certificado de garantía. El sistema no inventa una política: la
          referencia y la conclusión se pueden editar antes de finalizar.
        </p>
      </SectionCard>

      <SectionCard
        title="Marcas / destinatarios"
        description="Listado editable de marcas a las que se dirige el informe."
        icon={Building2}
      >
        <div className="mb-3 flex flex-wrap gap-2">
          {reports.brands.map((item) => (
            <button
              key={item.id}
              type="button"
              onClick={() => setBrandId(item.id)}
              className={cn(
                'rounded-lg border px-2.5 py-1.5 text-[11.5px] font-semibold transition-colors',
                item.id === brand?.id
                  ? 'border-brand bg-brand-soft text-brand'
                  : 'border-line bg-canvas text-muted hover:text-ink',
              )}
            >
              {item.name || 'Sin nombre'}
            </button>
          ))}
          <Button
            variant="secondary"
            size="sm"
            leftIcon={Upload}
            onClick={() => {
              const id = `marca_${uuid().slice(0, 8)}`
              mutate((draft) => {
                draft.brands.push({
                  id,
                  name: 'Nueva marca',
                  addressee: 'Nueva marca',
                  footer: 'Taller Autorizado',
                  objectives: draft.brands[0]?.objectives || '',
                })
              })
              setBrandId(id)
            }}
          >
            Agregar marca
          </Button>
        </div>

        {brand && (
          <div className="rounded-2xl border border-line p-3">
            <div className="grid gap-3 sm:grid-cols-2">
              <Field label="Nombre visible">
                <Input
                  value={brand.name}
                  onChange={(event) => mutate((draft) => {
                    const current = draft.brands.find((item) => item.id === brand.id)
                    if (current) current.name = event.target.value
                  })}
                />
              </Field>
              <Field label="Dirigido a">
                <Input
                  value={brand.addressee}
                  onChange={(event) => mutate((draft) => {
                    const current = draft.brands.find((item) => item.id === brand.id)
                    if (current) current.addressee = event.target.value
                  })}
                />
              </Field>
              <Field label="Pie de marca">
                <Input
                  value={brand.footer}
                  onChange={(event) => mutate((draft) => {
                    const current = draft.brands.find((item) => item.id === brand.id)
                    if (current) current.footer = event.target.value
                  })}
                />
              </Field>
              <Field label="ID interno">
                <Input value={brand.id} readOnly className="font-mono text-[11px]" />
              </Field>
            </div>
            <Field label="Objetivo base" className="mt-3">
              <Textarea
                rows={3}
                value={brand.objectives}
                onChange={(event) => mutate((draft) => {
                  const current = draft.brands.find((item) => item.id === brand.id)
                  if (current) current.objectives = event.target.value
                })}
              />
            </Field>
            <div className="mt-3 flex justify-end">
              <Button
                variant="ghost"
                size="sm"
                leftIcon={Trash2}
                className="text-danger hover:bg-danger-soft"
                disabled={reports.brands.length <= 1}
                onClick={() => {
                  mutate((draft) => {
                    draft.brands = draft.brands.filter((item) => item.id !== brand.id)
                  })
                  setBrandId(reports.brands.find((item) => item.id !== brand.id)?.id || '')
                }}
              >
                Quitar marca
              </Button>
            </div>
          </div>
        )}
      </SectionCard>

      <SectionCard
        title="Plantillas por motivo"
        description="Textos base de asunto, diagnóstico y conclusiones. Se reemplazan los campos conocidos del equipo."
        icon={Wrench}
      >
        <div className="mb-3 flex flex-wrap items-center gap-2">
          <div className="min-w-[240px] flex-1">
            <Select
              value={reason?.id || ''}
              onValueChange={setReasonId}
              options={reports.reasons.map((item) => ({ value: item.id, label: item.label }))}
            />
          </div>
          <Button
            variant="secondary"
            size="sm"
            leftIcon={Upload}
            onClick={() => {
              const id = `motivo_${uuid().slice(0, 8)}`
              mutate((draft) => {
                draft.reasons.push({
                  id,
                  label: 'Nuevo motivo',
                  subject: 'Diagnóstico de {{tipo_equipo}} – rechazo de garantía',
                  diagnosis: '',
                  conclusions: '',
                })
              })
              setReasonId(id)
            }}
          >
            Agregar motivo
          </Button>
        </div>

        {reason && (
          <div className="rounded-2xl border border-line p-3">
            <Field label="Nombre del motivo">
              <Input
                value={reason.label}
                onChange={(event) => mutate((draft) => {
                  const current = draft.reasons.find((item) => item.id === reason.id)
                  if (current) current.label = event.target.value
                })}
              />
            </Field>
            <Field label="Asunto base" className="mt-3">
              <Textarea
                rows={2}
                value={reason.subject}
                onChange={(event) => mutate((draft) => {
                  const current = draft.reasons.find((item) => item.id === reason.id)
                  if (current) current.subject = event.target.value
                })}
              />
            </Field>
            <Field label="Diagnóstico base" className="mt-3" hint="Puedes usar {{tipo_equipo}}, {{falla_reportada}}, {{zona_afectada}}, etc.">
              <Textarea
                rows={6}
                value={reason.diagnosis}
                onChange={(event) => mutate((draft) => {
                  const current = draft.reasons.find((item) => item.id === reason.id)
                  if (current) current.diagnosis = event.target.value
                })}
              />
            </Field>
            <Field label="Conclusiones base" className="mt-3">
              <Textarea
                rows={6}
                value={reason.conclusions}
                onChange={(event) => mutate((draft) => {
                  const current = draft.reasons.find((item) => item.id === reason.id)
                  if (current) current.conclusions = event.target.value
                })}
              />
            </Field>
            <div className="mt-3 flex justify-end">
              <Button
                variant="ghost"
                size="sm"
                leftIcon={Trash2}
                className="text-danger hover:bg-danger-soft"
                disabled={reports.reasons.length <= 1}
                onClick={() => {
                  mutate((draft) => {
                    draft.reasons = draft.reasons.filter((item) => item.id !== reason.id)
                  })
                  setReasonId(reports.reasons.find((item) => item.id !== reason.id)?.id || '')
                }}
              >
                Quitar motivo
              </Button>
            </div>
          </div>
        )}
        <SaveRow
          saving={saving}
          onSave={async () => {
            const ok = await save((draft) => {
              draft.reports = reports
            }, 'Plantillas de informes guardadas')
            if (ok) setDirty(false)
          }}
        />
      </SectionCard>
    </>
  )
}

// ==================================================================
// INTEGRATIONS
// ==================================================================
function IntegrationsSection() {
  const { settings, update } = useSettings()
  const sync = useSync()
  const toast = useToast()
  const { saving, save } = useSectionSave()
  const [dni, setDni] = useState<ApiConfig>(() => ({ ...settings.integrations.dni }))
  const [ruc, setRuc] = useState<ApiConfig>(() => ({ ...settings.integrations.ruc }))
  const [country, setCountry] = useState(settings.integrations.whatsappCountry)
  const [shortLinkBase, setShortLinkBase] = useState(settings.integrations.shortLinkBase || '')
  const [testDoc, setTestDoc] = useState('')
  const [testing, setTesting] = useState<'dni' | 'ruc' | null>(null)
  const [testResult, setTestResult] = useState<string | null>(null)

  const [supabase, setSupabase] = useState(() => ({ ...settings.integrations.supabase }))
  const [password, setPassword] = useState('')
  const [showKey, setShowKey] = useState(false)
  const [showPassword, setShowPassword] = useState(false)
  const [authBusy, setAuthBusy] = useState<string | null>(null)
  const [sessionEmail, setSessionEmail] = useState<string | null>(null)
  const [authError, setAuthError] = useState<string | null>(null)

  useEffect(() => {
    const url = settings.integrations.supabase.url
    const key = settings.integrations.supabase.anonKey
    if (!url || !key) {
      setSessionEmail(null)
      return
    }
    void getSessionUser(url, key).then((user) => setSessionEmail(user?.email ?? null))
  }, [settings.integrations.supabase.url, settings.integrations.supabase.anonKey])

  const saveApis = () =>
    save(
      (draft) => {
        draft.integrations.dni = dni
        draft.integrations.ruc = ruc
        draft.integrations.whatsappCountry = onlyDigits(country) || '51'
        draft.integrations.shortLinkBase = shortLinkBase.trim().replace(/\/+$/, '')
      },
      'Integraciones guardadas',
    )

  const testApi = async (kind: 'dni' | 'ruc') => {
    const config = kind === 'dni' ? dni : ruc
    setTesting(kind)
    setTestResult(null)
    try {
      const result = kind === 'dni' ? await lookupDni(testDoc, config) : await lookupRuc(testDoc, config)
      setTestResult(`${result.name}${result.address ? ` · ${result.address}` : ''}`)
      toast.success('Consulta exitosa')
    } catch (error) {
      setTestResult(error instanceof Error ? error.message : 'Error de consulta')
      toast.error('La consulta falló', error instanceof Error ? error.message : undefined)
    } finally {
      setTesting(null)
    }
  }

  const connect = async (mode: 'signin' | 'signup') => {
    setAuthError(null)
    if (!supabase.url.trim() || !supabase.anonKey.trim()) {
      setAuthError('Completa la URL del proyecto y la anon key.')
      return
    }
    if (!supabase.email.trim() || !password) {
      setAuthError('Ingresa correo y contraseña.')
      return
    }
    setAuthBusy(mode)
    try {
      if (mode === 'signup') {
        await signUp(supabase.url, supabase.anonKey, supabase.email, password)
      } else {
        await signIn(supabase.url, supabase.anonKey, supabase.email, password)
      }
      const client = getSupabaseClient(supabase.url, supabase.anonKey)
      if (!client) throw new Error('No se pudo crear el cliente de Supabase.')
      const user = await getSessionUser(supabase.url, supabase.anonKey)
      if (!user) {
        setAuthError('Revisa tu correo para confirmar la cuenta y luego inicia sesión.')
        setAuthBusy(null)
        return
      }
      const shopId = await ensureCloudShop(client, supabase.shopId || settings.integrations.supabase.shopId, settings.business.name)
      const configured = { ...supabase, enabled: true, shopId, email: supabase.email }
      await update((draft) => {
        draft.integrations.supabase = configured
      })
      setSupabase(configured)
      setSessionEmail(user.email ?? supabase.email)
      setPassword('')
      toast.success('Sincronización conectada', 'El taller quedó emparejado con la nube.')
    } catch (error) {
      const message = error instanceof Error ? translateAuthError(error.message) : 'No se pudo conectar'
      setAuthError(message)
      toast.error('No se pudo conectar', message)
    } finally {
      setAuthBusy(null)
    }
  }

  const doSync = async () => {
    setAuthBusy('sync')
    try {
      const nextSettings: Settings = {
        ...settings,
        integrations: {
          ...settings.integrations,
          supabase: { ...settings.integrations.supabase, ...supabase },
        },
      }
      await update((draft) => {
        draft.integrations.supabase = { ...draft.integrations.supabase, ...supabase }
      })
      const result = await runSync(nextSettings)
      toast.success('Sincronización completa', `${result.pushed} subidos · ${result.applied} aplicados`)
    } catch (error) {
      toast.error('No se pudo sincronizar', error instanceof Error ? error.message : undefined)
    } finally {
      setAuthBusy(null)
    }
  }

  const disconnect = async () => {
    setAuthBusy('signout')
    try {
      await signOut(settings.integrations.supabase.url, settings.integrations.supabase.anonKey)
      setSessionEmail(null)
      toast.success('Sesión cerrada')
    } finally {
      setAuthBusy(null)
    }
  }

  return (
    <>
      <SectionCard title="Consulta de DNI y RUC" description="Opcional. Sin API, el registro funciona igual en modo manual." icon={Plug}>
        <div className="grid gap-4 lg:grid-cols-2">
          <ApiCard
            title="DNI (8 dígitos)"
            kind="dni"
            config={dni}
            onChange={setDni}
            testValue={testDoc}
            onTestValue={setTestDoc}
            onTest={() => void testApi('dni')}
            testing={testing === 'dni'}
            testResult={testDoc && testDoc.length === 8 ? testResult : null}
          />
          <ApiCard
            title="RUC (11 dígitos)"
            kind="ruc"
            config={ruc}
            onChange={setRuc}
            testValue={testDoc}
            onTestValue={setTestDoc}
            onTest={() => void testApi('ruc')}
            testing={testing === 'ruc'}
            testResult={testDoc && testDoc.length === 11 ? testResult : null}
          />
        </div>
        <div className="mt-3 grid gap-3 sm:grid-cols-2">
          <Field label="Código de país para WhatsApp" hint="Perú: 51. Se usa al abrir enlaces de WhatsApp.">
            <Input value={country} onChange={(e) => setCountry(onlyDigits(e.target.value).slice(0, 4))} className="max-w-40 font-mono" />
          </Field>
          <Field
            label="URL base para enlaces cortos"
            hint="Ej. https://svt.pe. Requiere la función /s/:code de Netlify. Si está vacío, se usa el enlace largo."
          >
            <Input
              value={shortLinkBase}
              onChange={(e) => setShortLinkBase(e.target.value)}
              placeholder="https://svt.pe"
              className="font-mono text-[12px]"
            />
          </Field>
        </div>
        <SaveRow saving={saving} onSave={saveApis} />
      </SectionCard>

      <SectionCard
        title="Sincronización en la nube (Supabase)"
        description="Opcional. Sincroniza entre equipos y reserva correlativos en la nube para evitar duplicados."
        icon={sync.configured ? Cloud : CloudOff}
        action={
          <Badge tone={sync.configured ? 'success' : 'neutral'}>
            {sync.configured ? 'Configurada' : 'No configurada'}
          </Badge>
        }
      >
        <div className="space-y-3">
          <div className="rounded-xl border border-line bg-canvas p-3 text-[11.5px] leading-relaxed text-muted">
            <p className="font-semibold text-ink">Cómo activarla</p>
            <ol className="mt-1 list-decimal space-y-0.5 pl-4">
              <li>Crea un proyecto gratuito en supabase.com.</li>
              <li>En SQL Editor ejecuta el script del botón “Descargar SQL”.</li>
              <li>Activa el proveedor Email en Authentication → Providers.</li>
              <li>Activa Anonymous Sign-Ins para las vinculaciones QR.</li>
              <li>Declara VITE_SUPABASE_URL y VITE_SUPABASE_ANON_KEY en el hosting para el acceso desde dispositivos nuevos.</li>
              <li>Pega la URL del proyecto y la anon key, y pulsa Conectar.</li>
            </ol>
            <p className="mt-1.5 text-[10.5px] leading-relaxed text-warn">
              Si ya tenías Supabase, vuelve a ejecutar el SQL actualizado: agrega correlativos atómicos, Realtime,
              dispositivos QR y permisos por rol.
            </p>
            <div className="mt-2 flex flex-wrap gap-1.5">
              <Button
                size="xs"
                variant="secondary"
                leftIcon={Download}
                onClick={() => downloadFile('servitec-supabase.sql', schemaSql, 'text/plain')}
              >
                Descargar SQL
              </Button>
              <Button
                size="xs"
                variant="ghost"
                leftIcon={Copy}
                onClick={async () => {
                  const ok = await copyText(schemaSql)
                  if (ok) toast.success('Script SQL copiado')
                }}
              >
                Copiar SQL
              </Button>
            </div>
          </div>

          <div className="grid gap-3 sm:grid-cols-2">
            <Field label="URL del proyecto" className="sm:col-span-2">
              <Input
                value={supabase.url}
                onChange={(e) => setSupabase((prev) => ({ ...prev, url: e.target.value }))}
                placeholder="https://xxxx.supabase.co"
              />
            </Field>
            <Field label="Anon key (pública)" className="sm:col-span-2">
              <div className="relative">
                <Input
                  type={showKey ? 'text' : 'password'}
                  value={supabase.anonKey}
                  onChange={(e) => setSupabase((prev) => ({ ...prev, anonKey: e.target.value }))}
                  placeholder="eyJhbGciOi…"
                  className="pr-10 font-mono text-[11px]"
                />
                <button
                  type="button"
                  onClick={() => setShowKey((v) => !v)}
                  className="absolute right-2 top-1/2 -translate-y-1/2 rounded-lg p-1 text-faint hover:text-ink"
                  aria-label={showKey ? 'Ocultar' : 'Mostrar'}
                >
                  {showKey ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                </button>
              </div>
            </Field>
            <Field label="Correo de la cuenta">
              <Input
                type="email"
                value={supabase.email}
                onChange={(e) => setSupabase((prev) => ({ ...prev, email: e.target.value }))}
                placeholder="taller@correo.com"
              />
            </Field>
            <Field label="Contraseña">
              <div className="relative">
                <Input
                  type={showPassword ? 'text' : 'password'}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="••••••••"
                />
                <button
                  type="button"
                  onClick={() => setShowPassword((v) => !v)}
                  className="absolute right-2 top-1/2 -translate-y-1/2 rounded-lg p-1 text-faint hover:text-ink"
                  aria-label={showPassword ? 'Ocultar' : 'Mostrar'}
                >
                  {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                </button>
              </div>
            </Field>
            <Field label="ID del taller (se genera solo)" className="sm:col-span-2">
              <div className="flex items-center gap-2">
                <Input value={supabase.shopId || settings.integrations.supabase.shopId || 'Se asignará al conectar'} readOnly className="font-mono text-[11px]" />
                {supabase.shopId && (
                  <IconButton
                    icon={Copy}
                    label="Copiar ID"
                    onClick={async () => {
                      const ok = await copyText(supabase.shopId)
                      if (ok) toast.success('ID copiado')
                    }}
                  />
                )}
              </div>
            </Field>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <Button
              variant="secondary"
              loading={authBusy === 'signup'}
              onClick={() => void connect('signup')}
              leftIcon={KeyRound}
            >
              Crear cuenta
            </Button>
            <Button loading={authBusy === 'signin'} onClick={() => void connect('signin')} leftIcon={Cloud}>
              Conectar
            </Button>
            {sessionEmail && (
              <>
                <Button variant="success" leftIcon={RefreshCw} loading={authBusy === 'sync'} onClick={() => void doSync()}>
                  Sincronizar ahora
                </Button>
                <Button variant="ghost" leftIcon={Lock} loading={authBusy === 'signout'} onClick={() => void disconnect()}>
                  Cerrar sesión
                </Button>
              </>
            )}
            <Button
              variant="ghost"
              size="sm"
              leftIcon={RefreshCw}
              onClick={async () => {
                await resetSyncCursor()
                toast.success('Cursor reiniciado', 'La próxima sincronización reenviará todo.')
              }}
            >
              Reiniciar cursor
            </Button>
          </div>

          {authError && (
            <p className="rounded-xl border border-danger/25 bg-danger-soft px-3 py-2 text-[11.5px] font-medium text-danger">{authError}</p>
          )}
          {sessionEmail && (
            <div className="flex flex-wrap items-center gap-2 rounded-xl border border-eg/25 bg-eg-soft px-3 py-2 text-[11.5px] text-eg">
              <CircleCheck className="h-4 w-4" /> Sesión activa: <strong>{sessionEmail}</strong>
              <span className="text-muted">·</span>
              <span className="text-muted">
                {sync.lastSyncAt ? `Última sincronización ${formatDateTime(sync.lastSyncAt)}` : 'Aún sin sincronizar'}
              </span>
            </div>
          )}
          {sync.error && (
            <p className="rounded-xl bg-warn-soft px-3 py-2 text-[11.5px] text-warn">
              {sync.error}
            </p>
          )}

          <div className="flex items-center justify-between gap-3 rounded-xl bg-canvas px-3 py-2.5">
            <div>
              <p className="text-[12px] font-semibold text-ink">Activar sincronización</p>
              <p className="text-[11px] text-muted">Si está desactivada, la app funciona solo local.</p>
            </div>
            <Switch
              checked={supabase.enabled}
              onCheckedChange={(checked) => setSupabase((prev) => ({ ...prev, enabled: checked }))}
            />
          </div>
          <div className="flex items-center justify-between gap-3 rounded-xl bg-canvas px-3 py-2.5">
            <div>
              <p className="text-[12px] font-semibold text-ink">Sincronización automática</p>
              <p className="text-[11px] text-muted">Cada 5 segundos y por Realtime/Broadcast mientras la app esté abierta y con internet.</p>
            </div>
            <Switch
              checked={supabase.autoSync}
              onCheckedChange={(checked) => setSupabase((prev) => ({ ...prev, autoSync: checked }))}
            />
          </div>

          <div className="flex justify-end">
            <Button
              variant="secondary"
              leftIcon={Save}
              loading={saving}
              onClick={() =>
                save((draft) => {
                  draft.integrations.supabase = { ...draft.integrations.supabase, ...supabase }
                }, 'Configuración de nube guardada')
              }
            >
              Guardar configuración
            </Button>
          </div>

          <details className="rounded-xl border border-line px-3 py-2 text-[11.5px]">
            <summary className="cursor-pointer font-semibold text-ink">Ver script SQL</summary>
            <pre className="mt-2 max-h-56 overflow-auto rounded-lg bg-[#0b1220] p-3 text-[10px] leading-relaxed text-[#c9d5ee]">
              {schemaSql}
            </pre>
          </details>
        </div>
      </SectionCard>
    </>
  )
}

function ApiCard({
  title,
  kind,
  config,
  onChange,
  testValue,
  onTestValue,
  onTest,
  testing,
  testResult,
}: {
  title: string
  kind: 'dni' | 'ruc'
  config: ApiConfig
  onChange: (config: ApiConfig) => void
  testValue: string
  onTestValue: (value: string) => void
  onTest: () => void
  testing: boolean
  testResult: string | null
}) {
  const defaults: Record<ApiConfig['provider'], string> = {
    apiperu: `https://apiperu.dev/api/${kind}`,
    apisperu: `https://dniruc.apisperu.com/api/v1/${kind}/{${kind}}?token={token}`,
    decolecta:
      kind === 'dni'
        ? 'https://api.decolecta.com/v1/reniec/dni?numero={dni}'
        : 'https://api.decolecta.com/v1/sunat/ruc?numero={ruc}',
    custom: config.urlTemplate,
  }
  return (
    <div className="rounded-xl border border-line p-3">
      <div className="flex items-center justify-between gap-2">
        <p className="text-[12.5px] font-bold text-ink">{title}</p>
        <Switch checked={config.enabled} onCheckedChange={(enabled) => onChange({ ...config, enabled })} />
      </div>
      <div className="mt-2 space-y-2">
        <Field label="Proveedor">
          <Select
            value={config.provider}
            onValueChange={(value) => {
              const provider = value as ApiConfig['provider']
              onChange({ ...config, provider, urlTemplate: defaults[provider] })
            }}
            options={[
              { value: 'apiperu', label: 'apiperu.dev (POST + Bearer)' },
              { value: 'apisperu', label: 'apisperu.com (GET + token)' },
              { value: 'decolecta', label: 'Decolecta (GET + Bearer)' },
              { value: 'custom', label: 'Personalizado / proxy' },
            ]}
          />
        </Field>
        <Field label="URL de la API" hint="Usa {dni} o {ruc} para GET; sin placeholder se hace POST.">
          <Input value={config.urlTemplate} onChange={(e) => onChange({ ...config, urlTemplate: e.target.value })} className="font-mono text-[10.5px]" />
        </Field>
        {config.provider === 'decolecta' && (
          <p className="text-[10.5px] leading-relaxed text-faint">
            Si el navegador bloquea la consulta por CORS, usa el proxy incluido en Netlify con el proveedor
            <strong className="text-muted"> Personalizado / proxy</strong>.
          </p>
        )}
        {config.provider !== 'decolecta' && /api\.decolecta\.com/i.test(config.urlTemplate) && (
          <p className="flex items-start gap-1.5 text-[10.5px] leading-relaxed text-warn">
            <CircleAlert className="mt-0.5 h-3.5 w-3.5 shrink-0" />
            La URL es de Decolecta: selecciona el proveedor <strong>Decolecta (GET + Bearer)</strong> para que la
            configuración quede correcta.
          </p>
        )}
        <Field label="Token / API key">
          <Input value={config.token} onChange={(e) => onChange({ ...config, token: e.target.value })} type="password" className="font-mono text-[11px]" />
        </Field>
        <div className="flex items-end gap-1.5">
          <Field label="Probar con documento" className="flex-1">
            <Input
              value={testValue}
              onChange={(e) => onTestValue(onlyDigits(e.target.value).slice(0, 11))}
              className="font-mono"
              placeholder="Documento"
            />
          </Field>
          <Button variant="secondary" size="sm" loading={testing} onClick={onTest} disabled={!testValue || !config.enabled}>
            Probar
          </Button>
        </div>
        {testResult && <p className="rounded-lg bg-canvas px-2.5 py-2 text-[11px] text-muted">{testResult}</p>}
      </div>
    </div>
  )
}

// ==================================================================
// SECURITY
// ==================================================================
function SecuritySection() {
  const { settings, update } = useSettings()
  const { account, changePassword, changePin, lock, signOut } = useAuth()
  const toast = useToast()
  const navigate = useNavigate()
  const [minutes, setMinutes] = useState(settings.security?.autoLockMinutes ?? 15)
  const [minutesDirty, setMinutesDirty] = useState(false)
  const [savingLock, setSavingLock] = useState(false)
  const [current, setCurrent] = useState('')
  const [next, setNext] = useState('')
  const [confirm, setConfirm] = useState('')
  const [error, setError] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  const [newCode, setNewCode] = useState('')
  const [codeConfirmed, setCodeConfirmed] = useState(false)
  const cloudPin = account?.provider === 'cloud'

  useEffect(() => {
    if (!minutesDirty) setMinutes(settings.security?.autoLockMinutes ?? 15)
  }, [settings.security?.autoLockMinutes, minutesDirty])

  useEffect(() => {
    if (!newCode || codeConfirmed) return
    const warn = (event: BeforeUnloadEvent) => {
      event.preventDefault()
      event.returnValue = ''
    }
    window.addEventListener('beforeunload', warn)
    return () => window.removeEventListener('beforeunload', warn)
  }, [newCode, codeConfirmed])

  const saveLock = async () => {
    setSavingLock(true)
    try {
      await update((draft) => {
        draft.security.autoLockMinutes = minutes
      })
      setMinutesDirty(false)
      toast.success('Bloqueo actualizado', minutes === 0 ? 'La sesión no se bloqueará automáticamente.' : `Se bloqueará tras ${minutes} minutos de inactividad.`)
    } finally {
      setSavingLock(false)
    }
  }

  const submitPassword = async (event: React.FormEvent) => {
    event.preventDefault()
    setError(null)
    if (!current) {
      setError(cloudPin ? 'Ingresa tu PIN local actual.' : 'Ingresa tu contraseña actual.')
      return
    }
    if (cloudPin) {
      const issues = pinIssues(next)
      if (issues.length > 0) {
        setError(issues[0])
        return
      }
    } else {
      const issues = passwordIssues(next)
      if (issues.length > 0) {
        setError(issues[0])
        return
      }
    }
    if (next !== confirm) {
      setError(cloudPin ? 'Los PIN nuevos no coinciden.' : 'Las contraseñas nuevas no coinciden.')
      return
    }
    setBusy(true)
    try {
      if (cloudPin) {
        await changePin(current, next)
        setCurrent('')
        setNext('')
        setConfirm('')
        toast.success('PIN local actualizado')
      } else {
        const generated = await changePassword(current, next)
        setNewCode(generated)
        setCodeConfirmed(false)
        setCurrent('')
        setNext('')
        setConfirm('')
        toast.success('Contraseña actualizada', 'Guarda el nuevo código de recuperación que aparece abajo.')
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'No se pudo cambiar el acceso.')
    } finally {
      setBusy(false)
    }
  }

  const logout = () => {
    signOut()
    navigate('/login', { replace: true })
  }

  return (
    <div className="space-y-4">
      <SectionCard
        title={cloudPin ? 'Acceso al taller' : 'Cuenta de administrador'}
        description={cloudPin ? 'La identidad se valida en la nube; este dispositivo guarda solo el PIN local.' : 'La cuenta que protege el acceso a este dispositivo.'}
        icon={Lock}
      >
        <div className="flex flex-col gap-3 rounded-xl border border-line bg-canvas p-3 sm:flex-row sm:items-center">
          <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-brand-soft text-[13px] font-extrabold text-brand">
            {(account?.name || 'A')
              .split(/\s+/)
              .filter(Boolean)
              .slice(0, 2)
              .map((part) => part[0]?.toUpperCase())
              .join('')}
          </div>
          <div className="min-w-0 flex-1">
            <p className="truncate text-[13px] font-bold text-ink">{account?.name || 'Administrador'}</p>
            <p className="truncate text-[11.5px] text-muted">
              {account?.email?.endsWith('@taller.local') ? 'Dispositivo vinculado' : account?.email}
            </p>
          </div>
          <Badge tone="success">{cloudPin ? (account?.role === 'technician' ? 'Técnico vinculado' : 'Administrador vinculado') : 'Cuenta local protegida'}</Badge>
        </div>
        <p className="mt-2 text-[11px] leading-relaxed text-faint">
          {cloudPin
            ? 'Tu correo y contraseña se administran en la cuenta del taller. En este dispositivo solo se guarda el PIN para desbloquear sin internet. Puedes cambiar el PIN abajo.'
            : 'La cuenta es local a este dispositivo y no se sincroniza. En otro equipo debes crear o recuperar su propio acceso.'}
        </p>
      </SectionCard>

      <SectionCard
        title="Bloqueo por inactividad"
        description="Protege la sesión cuando dejas el mostrador desatendido."
        icon={ShieldCheck}
      >
        <Field label="Bloquear la sesión después de" hint={`Al bloquearse, se pedirá ${cloudPin ? 'el PIN local' : 'la contraseña'} para volver a entrar.`}>
          <Select
            value={String(minutes)}
            onValueChange={(value) => {
              setMinutes(Number(value))
              setMinutesDirty(true)
            }}
            options={[
              { value: '0', label: 'Nunca' },
              { value: '5', label: '5 minutos' },
              { value: '15', label: '15 minutos' },
              { value: '30', label: '30 minutos' },
              { value: '60', label: '60 minutos' },
            ]}
          />
        </Field>
        <SaveRow saving={savingLock} onSave={() => void saveLock()} />
      </SectionCard>

      <SectionCard
        title={cloudPin ? 'Cambiar PIN local' : 'Cambiar contraseña'}
        description={cloudPin ? 'Este PIN solo protege el desbloqueo de este dispositivo.' : 'Se generará un nuevo código de recuperación; el anterior deja de funcionar.'}
        icon={KeyRound}
      >
        <form onSubmit={submitPassword} className="space-y-3">
          <PasswordInput
            label={cloudPin ? 'PIN local actual' : 'Contraseña actual'}
            value={current}
            onChange={setCurrent}
            autoComplete="current-password"
            placeholder={cloudPin ? 'Tu PIN local actual' : 'Tu contraseña actual'}
            required
          />
          <div className="grid gap-3 sm:grid-cols-2">
            <PasswordInput
              label={cloudPin ? 'Nuevo PIN local' : 'Nueva contraseña'}
              value={next}
              onChange={setNext}
              autoComplete="new-password"
              placeholder={cloudPin ? '4 a 6 dígitos' : 'Mínimo 8 caracteres'}
              hint={cloudPin ? 'Solo números.' : 'Una letra y un número.'}
              required
            />
            <PasswordInput
              label={cloudPin ? 'Confirmar nuevo PIN' : 'Confirmar nueva contraseña'}
              value={confirm}
              onChange={setConfirm}
              autoComplete="new-password"
              placeholder={cloudPin ? 'Repite el PIN' : 'Repite la contraseña'}
              required
            />
          </div>
          {error && (
            <div className="flex items-start gap-2 rounded-xl border border-danger/25 bg-danger-soft px-3 py-2.5 text-danger">
              <CircleAlert className="mt-0.5 h-4 w-4 shrink-0" />
              <p className="text-[11.5px] leading-relaxed">{error}</p>
            </div>
          )}
          <Button type="submit" loading={busy} leftIcon={KeyRound}>
            {cloudPin ? 'Actualizar PIN local' : 'Actualizar contraseña'}
          </Button>
        </form>
      </SectionCard>

      <SectionCard title="Sesión actual" description="Puedes bloquearla sin cerrar sesión o salir por completo." icon={LogOut}>
        <div className="flex flex-wrap gap-2">
          <Button variant="secondary" leftIcon={Lock} onClick={lock}>
            Bloquear ahora
          </Button>
          <Button variant="danger" leftIcon={LogOut} onClick={logout}>
            Cerrar sesión
          </Button>
        </div>
      </SectionCard>

      <Modal
        open={Boolean(newCode)}
        onClose={() => {
          if (codeConfirmed) setNewCode('')
        }}
        dismissible={false}
        hideClose
        title="Guarda tu nuevo código"
        description="La contraseña ya cambió. Este código reemplaza al anterior y se muestra una sola vez."
        icon={KeyRound}
        footer={
          <Button
            disabled={!codeConfirmed}
            onClick={() => {
              setNewCode('')
              toast.success('Código guardado', 'Podrás usarlo si olvidas tu contraseña.')
            }}
          >
            Continuar
          </Button>
        }
      >
        <RecoveryCodeCard
          code={newCode}
          confirmed={codeConfirmed}
          onConfirmedChange={setCodeConfirmed}
          email={account?.email}
        />
      </Modal>
    </div>
  )
}

// ==================================================================
// DATA
// ==================================================================
function DataSection() {
  const { settings } = useSettings()
  const toast = useToast()
  const confirm = useConfirm()
  const [importing, setImporting] = useState(false)
  const [resetting, setResetting] = useState(false)
  const [confirmText, setConfirmText] = useState('')
  const [usage, setUsage] = useState<{ usage: number; quota: number } | null>(null)
  const fileRef = useRef<HTMLInputElement>(null)
  const [exporting, setExporting] = useState<string | null>(null)
  const [installPrompt, setInstallPrompt] = useState<{ prompt: () => Promise<void> } | null>(null)

  const counts = useLiveQuery(async () => {
    const [orders, clients, equipment, sales] = await Promise.all([
      db.orders.toArray(),
      db.clients.toArray(),
      db.equipment.toArray(),
      db.sales.toArray(),
    ])
    return {
      orders: orders.filter((o) => !o.deleted).length,
      clients: clients.filter((c) => !c.deleted).length,
      equipment: equipment.filter((e) => !e.deleted).length,
      sales: sales.filter((s) => !s.deleted).length,
    }
  }, []) ?? { orders: 0, clients: 0, equipment: 0, sales: 0 }

  useEffect(() => {
    if (navigator.storage?.estimate) {
      void navigator.storage.estimate().then((result) => setUsage({ usage: result.usage || 0, quota: result.quota || 0 }))
    }
    const handler = (event: Event) => {
      event.preventDefault()
      setInstallPrompt(event as unknown as { prompt: () => Promise<void> })
    }
    window.addEventListener('beforeinstallprompt', handler)
    return () => window.removeEventListener('beforeinstallprompt', handler)
  }, [])

  const exportBackup = async () => {
    setExporting('backup')
    try {
      const backup = await buildBackup()
      downloadFile(`respaldo-servitec-${todayKey()}.json`, JSON.stringify(backup, null, 2), 'application/json')
      toast.success('Respaldo descargado', `${backup.orders.length} órdenes · ${backup.clients.length} clientes`)
    } catch (error) {
      toast.error('No se pudo exportar', error instanceof Error ? error.message : undefined)
    } finally {
      setExporting(null)
    }
  }

  const importBackup = async (file: File | undefined) => {
    if (!file) return
    setImporting(true)
    try {
      const raw = JSON.parse(await file.text())
      const backup = validateBackup(raw)
      const ok = await confirm({
        title: '¿Reemplazar los datos actuales?',
        description: `Se importarán ${backup.orders.length} órdenes, ${backup.clients.length} clientes y ${backup.equipment.length} equipos. Los datos actuales se reemplazarán por completo.`,
        tone: 'danger',
        confirmText: 'Restaurar respaldo',
        icon: HardDriveUpload,
      })
      if (!ok) return
      await restoreBackup(backup)
      toast.success('Respaldo restaurado', 'La aplicación se recargará.')
      setTimeout(() => window.location.reload(), 800)
    } catch (error) {
      toast.error('No se pudo restaurar', error instanceof Error ? error.message : 'Archivo inválido')
    } finally {
      setImporting(false)
      if (fileRef.current) fileRef.current.value = ''
    }
  }

  const exportCsv = async (kind: 'orders' | 'clients' | 'products' | 'sales') => {
    setExporting(kind)
    try {
      if (kind === 'orders') {
        const rows = await db.orders.toArray()
        const data: (string | number)[][] = [
          ['Folio', 'Tipo', 'Estado', 'Cliente', 'Documento', 'Teléfono', 'Equipo', 'Código', 'Falla', 'Total', 'Pagado', 'Saldo', 'Ingreso', 'Entrega', 'Garantía'],
          ...rows
            .filter((o) => !o.deleted)
            .map((o) => [
              o.folio,
              o.type,
              o.status,
              o.client.name,
              o.client.docNumber,
              o.client.phone,
              `${o.equipment.brand} ${o.equipment.model}`,
              o.equipmentCode,
              o.issue,
              orderCharge(o),
              orderPaid(o),
              Math.max(0, orderBalance(o)),
              o.createdAt,
              o.deliveredAt || '',
              o.warrantyUntil || '',
            ]),
        ]
        downloadFile(`ordenes-${todayKey()}.csv`, `\uFEFF${toCsv(data)}`, 'text/csv')
      } else if (kind === 'clients') {
        const rows = await db.clients.toArray()
        const data = [
          ['Nombre', 'Documento', 'Tipo', 'Teléfono', 'Ciudad', 'Dirección', 'Correo', 'Alta'],
          ...rows.filter((c) => !c.deleted).map((c) => [c.name, c.docNumber, c.docType, c.phone, c.city, c.address, c.email, c.createdAt]),
        ]
        downloadFile(`clientes-${todayKey()}.csv`, `\uFEFF${toCsv(data)}`, 'text/csv')
      } else if (kind === 'products') {
        const rows = await db.products.toArray()
        const data = [
          ['SKU', 'Producto', 'Categoría', 'Marca', 'Costo', 'Precio', 'Stock', 'Mínimo', 'Activo'],
          ...rows.filter((p) => !p.deleted).map((p) => [p.sku, p.name, p.category, p.brand, p.cost, p.price, p.stock, p.minStock, p.active ? 'Sí' : 'No']),
        ]
        downloadFile(`inventario-${todayKey()}.csv`, `\uFEFF${toCsv(data)}`, 'text/csv')
      } else {
        const rows = await db.sales.toArray()
        const data = [
          ['Folio', 'Fecha', 'Cliente', 'Ítems', 'Total', 'Costo', 'Medio'],
          ...rows.filter((s) => !s.deleted).map((s) => [s.folio, s.date, s.clientName || '', s.items.length, s.total, s.cost, s.paymentMethod]),
        ]
        downloadFile(`ventas-${todayKey()}.csv`, `\uFEFF${toCsv(data)}`, 'text/csv')
      }
      toast.success('CSV descargado')
    } catch (error) {
      toast.error('No se pudo exportar', error instanceof Error ? error.message : undefined)
    } finally {
      setExporting(null)
    }
  }

  const reset = async () => {
    if (confirmText !== 'ELIMINAR') return
    setResetting(true)
    try {
      await clearAllData()
      toast.success('Datos eliminados', 'La aplicación se recargará con la configuración de fábrica.')
      setTimeout(() => window.location.reload(), 800)
    } catch (error) {
      toast.error('No se pudo borrar', error instanceof Error ? error.message : undefined)
    } finally {
      setResetting(false)
    }
  }

  return (
    <>
      <SectionCard title="Respaldo y restauración" description="Exporta todo en JSON y restaura en otro dispositivo." icon={Database}>
        <div className="grid gap-2 sm:grid-cols-2">
          <button
            type="button"
            onClick={() => void exportBackup()}
            className="flex items-start gap-3 rounded-xl border border-line p-3 text-left transition-colors hover:border-brand/40"
          >
            <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-brand-soft text-brand">
              {exporting === 'backup' ? <Loader2 className="h-4 w-4 animate-spin" /> : <HardDriveDownload className="h-4 w-4" />}
            </div>
            <div>
              <p className="text-[12.5px] font-bold text-ink">Descargar respaldo JSON</p>
              <p className="text-[11px] leading-relaxed text-muted">Configuración, clientes, equipos, órdenes, ventas, caja y movimientos.</p>
            </div>
          </button>
          <button
            type="button"
            onClick={() => fileRef.current?.click()}
            className="flex items-start gap-3 rounded-xl border border-line p-3 text-left transition-colors hover:border-brand/40"
          >
            <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-info-soft text-info">
              {importing ? <Loader2 className="h-4 w-4 animate-spin" /> : <HardDriveUpload className="h-4 w-4" />}
            </div>
            <div>
              <p className="text-[12.5px] font-bold text-ink">Restaurar desde JSON</p>
              <p className="text-[11px] leading-relaxed text-muted">Reemplaza los datos actuales por los del respaldo.</p>
            </div>
          </button>
        </div>
        <input ref={fileRef} type="file" accept="application/json,.json" className="hidden" onChange={(e) => void importBackup(e.target.files?.[0])} />

        <div className="mt-3 flex flex-wrap gap-1.5">
          <Button variant="secondary" size="sm" leftIcon={Download} loading={exporting === 'orders'} onClick={() => void exportCsv('orders')}>
            CSV órdenes
          </Button>
          <Button variant="secondary" size="sm" leftIcon={Download} loading={exporting === 'clients'} onClick={() => void exportCsv('clients')}>
            CSV clientes
          </Button>
          <Button variant="secondary" size="sm" leftIcon={Download} loading={exporting === 'products'} onClick={() => void exportCsv('products')}>
            CSV inventario
          </Button>
          <Button variant="secondary" size="sm" leftIcon={Download} loading={exporting === 'sales'} onClick={() => void exportCsv('sales')}>
            CSV ventas
          </Button>
        </div>
      </SectionCard>

      <SectionCard title="Almacenamiento local" description="IndexedDB en este dispositivo." icon={Database}>
        <div className="space-y-2 text-[12px]">
          <InfoRow label="Uso estimado" value={usage ? humanBytes(usage.usage) : '—'} />
          <InfoRow label="Cuota disponible" value={usage ? humanBytes(usage.quota) : '—'} />
          <InfoRow label="Registros locales" value={`${counts.orders} órdenes · ${counts.clients} clientes · ${counts.equipment} equipos · ${counts.sales} ventas`} />
          <p className="text-[11px] text-faint">
            Si borras los datos del navegador sin respaldo, la información se pierde. Descarga un respaldo periódicamente.
          </p>
          <div className="flex flex-wrap gap-1.5 pt-1">
            <Button
              variant="secondary"
              size="sm"
              leftIcon={Download}
              onClick={async () => {
                if (!installPrompt) {
                  toast.info('Instalación', 'Usa el menú del navegador → Instalar aplicación.')
                  return
                }
                await installPrompt.prompt()
                setInstallPrompt(null)
              }}
            >
              Instalar PWA
            </Button>
            <Badge tone="neutral">IndexedDB · servitec-rj</Badge>
          </div>
        </div>
      </SectionCard>

      <SectionCard title="Zona de riesgo" description="Borra todo el contenido local y vuelve a la configuración inicial." icon={Trash2}>
        <div className="rounded-xl border border-danger/25 bg-danger-soft p-3">
          <p className="text-[12px] font-bold text-danger">Eliminar todos los datos</p>
          <p className="mt-0.5 text-[11.5px] leading-relaxed text-muted">
            Se eliminarán clientes, equipos, órdenes, ventas, movimientos y ajustes. Descarga un respaldo antes de continuar. Escribe
            <strong className="mx-1 text-danger">ELIMINAR</strong>para confirmar.
          </p>
          <div className="mt-2 flex flex-wrap items-center gap-2">
            <Input
              value={confirmText}
              onChange={(e) => setConfirmText(e.target.value.toUpperCase())}
              placeholder="ELIMINAR"
              className="h-9 max-w-44 font-mono"
            />
            <Button variant="danger" size="sm" leftIcon={Trash2} loading={resetting} disabled={confirmText !== 'ELIMINAR'} onClick={() => void reset()}>
              Borrar todo
            </Button>
          </div>
        </div>
      </SectionCard>

      <div className="rounded-2xl border border-line bg-surface px-4 py-3 text-[11.5px] text-muted">
        <p className="flex items-center gap-1.5 font-semibold text-ink">
          <ShieldCheck className="h-4 w-4 text-eg" /> SERVITEC R&J · PWA offline-first
        </p>
        <p className="mt-1">
          Versión 1.0 · esquema de datos v{settings.schemaVersion} · {settings.business.name} · RUC {settings.business.ruc}. La nube es
          opcional; el dispositivo siempre conserva la copia principal.
        </p>
      </div>
    </>
  )
}
