import { useEffect, useMemo, useState } from 'react'
import { useParams, useSearchParams } from 'react-router-dom'
import { useLiveQuery } from 'dexie-react-hooks'
import {
  ArrowLeft,
  CalendarClock,
  Check,
  CircleAlert,
  CircleCheck,
  Clock,
  MapPin,
  MessageCircle,
  Phone,
  Search,
  ShieldCheck,
  Wrench,
} from 'lucide-react'
import { db } from '../lib/db'
import type { Order, TrackedOrder } from '../lib/types'
import { ORDER_STATUS_FLOW, ORDER_STATUS_META, SERVICE_META } from '../lib/constants'
import { decodeCloudCredentials, openWhatsApp } from '../lib/links'
import { fetchPublicTracking, fetchShortTracking } from '../lib/supabase'
import { formatDate, formatDateTime, formatTime, money, round2 } from '../lib/utils'
import { useSettings } from '../providers/SettingsProvider'
import { Logo } from '../components/brand/Logo'
import { Button } from '../components/ui/Button'
import { StatusBadge } from '../components/ui/Misc'
import { cn } from '../lib/utils'

export default function SeguimientoPage() {
  const { token = '' } = useParams()
  const [params] = useSearchParams()
  const isShort = params.get('short') === '1'
  const { settings } = useSettings()
  const [remote, setRemote] = useState<TrackedOrder | null | undefined>(undefined)
  const [error, setError] = useState<string | null>(null)

  const localOrder = useLiveQuery(async () => {
    const rows = await db.orders.where('trackingToken').equals(token).toArray()
    return rows.find((o) => !o.deleted) ?? null
  }, [token])

  useEffect(() => {
    if (localOrder !== null) return
    let cancelled = false

    if (isShort) {
      setError(null)
      ;(async () => {
        try {
          const tracked = await fetchShortTracking(token, settings.business.name, settings.business.phone)
          if (!cancelled) setRemote(tracked)
        } catch (err) {
          if (!cancelled) setError(err instanceof Error ? err.message : 'No se pudo consultar el estado.')
        }
      })()
      return () => {
        cancelled = true
      }
    }

    const creds = decodeCloudCredentials(params.get('sb'))
    if (!creds) {
      setRemote(null)
      return
    }
    ;(async () => {
      try {
        const tracked = await fetchPublicTracking(creds.u, creds.k, token, settings.business.name, settings.business.phone)
        if (!cancelled) setRemote(tracked)
      } catch (err) {
        if (!cancelled) setError(err instanceof Error ? err.message : 'No se pudo consultar el estado.')
      }
    })()
    return () => {
      cancelled = true
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [localOrder, token, params, settings.business.name, settings.business.phone, isShort])

  const loading = localOrder === undefined || (localOrder === null && remote === undefined && !error)
  const view = useMemo(() => {
    if (localOrder) {
      return {
        folio: localOrder.folio,
        type: localOrder.type,
        status: localOrder.status,
        equipment: [localOrder.equipment.type, localOrder.equipment.brand, localOrder.equipment.model].filter(Boolean).join(' '),
        receivedAt: localOrder.createdAt,
        updatedAt: localOrder.updatedAt,
        deliveredAt: localOrder.deliveredAt,
        estimated: round2(localOrder.quote.agreedTotal),
        businessName: settings.business.name,
        businessPhone: settings.business.phone,
        businessSchedule: settings.business.schedule,
        statusHistory: localOrder.statusHistory,
        local: localOrder,
      }
    }
    if (remote) return { ...remote, local: null }
    return null
  }, [localOrder, remote, settings])

  const accent = view?.type === 'EG' ? 'var(--eg)' : 'var(--fg)'
  const accentSoft = view?.type === 'EG' ? 'var(--eg-soft)' : 'var(--fg-soft)'

  return (
    <div className="min-h-dvh bg-canvas">
      <div className="mx-auto max-w-xl px-4 py-6 pb-12 sm:py-10">
        <header className="mb-5 flex items-center gap-3">
          <Logo size="md" />
          <div className="min-w-0 flex-1">
            <p className="truncate font-display text-[15px] font-extrabold text-ink">
              {view?.businessName || settings.business.name}
            </p>
            <p className="truncate text-[11px] text-muted">Seguimiento de servicio técnico</p>
          </div>
          <a
            href={isShort ? '/' : '#/'}
            className="inline-flex items-center gap-1 rounded-lg border border-line bg-surface px-2.5 py-1.5 text-[11px] font-semibold text-muted hover:text-ink"
          >
            <ArrowLeft className="h-3.5 w-3.5" /> Inicio
          </a>
        </header>

        {loading && (
          <div className="card p-6">
            <div className="mx-auto h-12 w-12 animate-pulse rounded-2xl bg-brand-soft" />
            <p className="mt-3 text-center text-[13px] font-semibold text-ink">Consultando el estado…</p>
            <p className="text-center text-[11.5px] text-muted">Buscando tu orden de servicio.</p>
          </div>
        )}

        {!loading && !view && (
          <div className="card p-6 text-center">
            <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl bg-warn-soft text-warn">
              <Search className="h-6 w-6" />
            </div>
            <h1 className="mt-3 font-display text-[20px] font-extrabold text-ink">No encontramos esta orden</h1>
            <p className="mt-1 text-[12.5px] leading-relaxed text-muted">
              El enlace puede estar incompleto o la orden aún no se ha sincronizado. Si eres el cliente, comunícate con el taller
              indicando tu número de ticket.
            </p>
            {settings.business.phone && (
              <Button
                className="mt-4"
                variant="success"
                leftIcon={MessageCircle}
                onClick={() => openWhatsApp(settings.business.phone, `Hola, quiero consultar el estado de mi servicio.`, settings.integrations.whatsappCountry)}
              >
                Escribir al taller
              </Button>
            )}
            {error && <p className="mt-3 text-[11px] text-danger">{error}</p>}
          </div>
        )}

        {view && (
          <div className="space-y-3">
            <div className="card overflow-hidden">
              <div className="px-5 py-5" style={{ background: `linear-gradient(160deg, ${accentSoft}, transparent 70%)` }}>
                <div className="flex items-center justify-between gap-2">
                  <span
                    className="rounded-full px-2.5 py-1 text-[10.5px] font-bold uppercase tracking-wider text-white"
                    style={{ background: accent }}
                  >
                    {SERVICE_META[view.type].fullLabel}
                  </span>
                  <StatusBadge status={view.status} />
                </div>
                <p className="mt-3 font-mono text-[13px] font-extrabold tracking-wide" style={{ color: accent }}>
                  {view.folio}
                </p>
                <h1 className="mt-1 font-display text-[24px] font-extrabold leading-tight text-ink">
                  {view.status === 'listo'
                    ? '¡Tu equipo está listo!'
                    : view.status === 'entregado'
                      ? 'Servicio entregado'
                      : view.status === 'cancelado'
                        ? 'Servicio cancelado'
                        : view.status === 'garantia_rechazada'
                          ? 'Garantía rechazada'
                          : 'Tu equipo está en el taller'}
                </h1>
                <p className="mt-1 text-[12.5px] text-muted">{view.equipment}</p>
                <div className="mt-3 flex flex-wrap items-center gap-x-3 gap-y-1 text-[11px] text-muted">
                  <span className="flex items-center gap-1">
                    <CalendarClock className="h-3.5 w-3.5" /> Ingreso {formatDate(view.receivedAt)}
                  </span>
                  <span className="flex items-center gap-1">
                    <Clock className="h-3.5 w-3.5" /> Actualizado {formatDateTime(view.updatedAt)}
                  </span>
                </div>
              </div>

              <div className="border-t border-line px-5 py-4">
                <p className="text-[11px] font-bold uppercase tracking-wider text-faint">Progreso</p>
                <div className="mt-3 flex items-start">
                  {ORDER_STATUS_FLOW.map((status, index) => {
                    const terminal = view.status === 'cancelado' || view.status === 'garantia_rechazada'
                    const canceled = terminal
                    const currentIndex = canceled ? 0 : ORDER_STATUS_META[view.status].step
                    const done = !canceled && (index < currentIndex || view.status === 'entregado')
                    const active = !canceled && (status === view.status || (view.status === 'no_reparado' && index === 5))
                    return (
                      <div key={status} className={cn('flex items-center', index < ORDER_STATUS_FLOW.length - 1 && 'flex-1')}>
                        <div className="flex flex-col items-center gap-1">
                          <div
                            className={cn(
                              'flex h-7 w-7 items-center justify-center rounded-full text-[10px] font-bold',
                              active ? 'text-white ring-4 ring-brand-soft' : done ? 'text-white' : 'bg-canvas text-faint',
                            )}
                            style={active ? { background: accent } : done ? { background: accent } : undefined}
                          >
                            {done && !active ? <Check className="h-3.5 w-3.5" strokeWidth={3} /> : index + 1}
                          </div>
                          <span className="hidden text-center text-[9px] font-semibold text-muted sm:block">
                            {ORDER_STATUS_META[status].short}
                          </span>
                        </div>
                        {index < ORDER_STATUS_FLOW.length - 1 && (
                          <div className="mx-1 h-0.5 flex-1 rounded" style={{ background: index < currentIndex ? accent : 'var(--line)' }} />
                        )}
                      </div>
                    )
                  })}
                </div>
                <p className="mt-3 flex items-start gap-2 rounded-xl bg-canvas px-3 py-2 text-[11.5px] leading-relaxed text-muted">
                  {view.status === 'listo' ? (
                    <CircleCheck className="mt-0.5 h-4 w-4 shrink-0 text-eg" />
                  ) : view.status === 'no_reparado' || view.status === 'cancelado' || view.status === 'garantia_rechazada' ? (
                    <CircleAlert className="mt-0.5 h-4 w-4 shrink-0 text-danger" />
                  ) : (
                    <Wrench className="mt-0.5 h-4 w-4 shrink-0 text-fg" />
                  )}
                  <span>{ORDER_STATUS_META[view.status].description}</span>
                </p>
              </div>

              {(view.status === 'entregado' || view.status === 'cancelado') && view.deliveredAt && (
                <div className="border-t border-line bg-eg-soft px-5 py-3 text-[12px] font-semibold text-eg">
                  Entregado el {formatDateTime(view.deliveredAt)}
                </div>
              )}
            </div>

            <div className="card p-4">
              <p className="text-[11px] font-bold uppercase tracking-wider text-faint">Datos del servicio</p>
              <div className="mt-2 space-y-1.5 text-[12.5px]">
                <div className="flex justify-between gap-3">
                  <span className="text-muted">Ticket</span>
                  <span className="font-mono font-semibold text-ink">{view.folio}</span>
                </div>
                <div className="flex justify-between gap-3">
                  <span className="text-muted">Equipo</span>
                  <span className="text-right font-medium text-ink">{view.equipment}</span>
                </div>
                {view.estimated != null && view.estimated > 0 && (
                  <div className="flex justify-between gap-3">
                    <span className="text-muted">Monto referencial</span>
                    <span className="font-mono font-semibold text-ink">{money(view.estimated)}</span>
                  </div>
                )}
                <div className="flex justify-between gap-3">
                  <span className="text-muted">Última actualización</span>
                  <span className="text-right text-ink">{formatDateTime(view.updatedAt)}</span>
                </div>
              </div>
            </div>

            {(view.local?.statusHistory || view.statusHistory || []).length > 0 && (
              <div className="card p-4">
                <p className="text-[11px] font-bold uppercase tracking-wider text-faint">Historial</p>
                <div className="mt-2 space-y-2">
                  {[...(view.local?.statusHistory || view.statusHistory || [])].reverse().map((event, index) => (
                    <div key={`${event.at}-${index}`} className="flex items-start gap-2">
                      <span className="mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full" style={{ background: accent }} />
                      <div className="min-w-0">
                        <p className="text-[12px] font-medium text-ink">{ORDER_STATUS_META[event.status].label}</p>
                        <p className="text-[10.5px] text-faint">{formatDateTime(event.at)}</p>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            )}

            <div className="card p-4">
              <div className="flex items-center gap-2">
                <MapPin className="h-4 w-4 text-faint" />
                <p className="text-[12px] font-semibold text-ink">{view.businessName}</p>
              </div>
              {settings.documents.showScheduleOnDocs && (
                <p className="mt-1 text-[11.5px] leading-relaxed text-muted">
                  {view.businessSchedule || settings.business.schedule}
                </p>
              )}
              <div className="mt-3 flex flex-wrap gap-2">
                {view.businessPhone && (
                  <>
                    <Button
                      size="sm"
                      variant="success"
                      leftIcon={MessageCircle}
                      onClick={() =>
                        openWhatsApp(
                          view.businessPhone,
                          `Hola, consulto por mi servicio ${view.folio} (${view.equipment}).`,
                          settings.integrations.whatsappCountry,
                        )
                      }
                    >
                      WhatsApp
                    </Button>
                    <a
                      href={`tel:${view.businessPhone}`}
                      className="inline-flex h-9 items-center gap-1.5 rounded-xl border border-line bg-surface px-3 text-[12px] font-semibold text-muted hover:text-ink"
                    >
                      <Phone className="h-4 w-4" /> Llamar
                    </a>
                  </>
                )}
              </div>
            </div>

            <p className="px-1 text-center text-[10.5px] leading-relaxed text-faint">
              Este enlace muestra solo el estado del servicio. Por seguridad no incluye datos personales, diagnósticos ni
              información de pago.
            </p>
          </div>
        )}
      </div>
    </div>
  )
}
