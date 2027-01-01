import type { Order, Settings } from './types'
import { businessDaysElapsed, calendarDaysBetween } from './business-days'

export type AlertKind = 'diagnosis' | 'approval' | 'part' | 'repair' | 'ready' | 'abandonment'

export const ALERT_LABELS: Record<AlertKind, string> = {
  diagnosis: 'Falta diagnóstico / revisión',
  approval: 'Esperando aprobación',
  part: 'Esperando repuesto',
  repair: 'Reparación estancada',
  ready: 'Listo sin recoger',
  abandonment: 'Abandono',
}

export interface OrderAlert {
  kind: AlertKind
  label: string
  days: number
  limit: number
  severity: 'warn' | 'danger'
  since: string
  message: string
}

const FALLBACK = {
  diagnosisBusinessDays: 2,
  approvalBusinessDays: 3,
  partBusinessDays: 7,
  repairBusinessDays: 3,
  readyBusinessDays: 3,
  holidays: [] as string[],
}

export function statusSinceFor(order: Order): string {
  if (order.statusSince) return order.statusSince
  const events = order.statusHistory.filter((event) => event.status === order.status)
  return events[events.length - 1]?.at || order.createdAt
}

export function waitReasonFor(order: Order): 'approval' | 'part' {
  if (order.waitReason) return order.waitReason
  // Compatibilidad con órdenes anteriores al campo waitReason.
  return order.type === 'FG' && order.diagnosis.decision === 'pending' ? 'approval' : 'part'
}

export function isDiagnosisComplete(order: Order): boolean {
  if (order.type === 'FG') {
    return (
      Boolean(order.diagnosedAt) ||
      order.diagnosis.decision !== 'pending' ||
      order.quote.items.length > 0
    )
  }
  return Boolean(order.reviewedAt)
}

function makeAlert(
  kind: AlertKind,
  label: string,
  days: number,
  limit: number,
  since: string,
  message: string,
): OrderAlert {
  return {
    kind,
    label,
    days,
    limit,
    severity: days > limit ? 'danger' : 'warn',
    since,
    message,
  }
}

/**
 * Alertas operativas de una orden. Se calculan al vuelo (no se guardan), así
 * respetan cambios de configuración y feriados sin migraciones.
 */
export function orderAlerts(order: Order, settings: Settings, now = new Date()): OrderAlert[] {
  if (order.status === 'entregado' || order.status === 'cancelado' || order.status === 'garantia_rechazada') return []

  const config = settings.operation.alerts ?? FALLBACK
  const holidays = config.holidays ?? []
  const diagnosisLimit = Math.max(1, config.diagnosisBusinessDays || FALLBACK.diagnosisBusinessDays)
  const approvalLimit = Math.max(1, config.approvalBusinessDays || FALLBACK.approvalBusinessDays)
  const partLimit = Math.max(1, config.partBusinessDays || FALLBACK.partBusinessDays)
  const repairLimit = Math.max(1, config.repairBusinessDays || FALLBACK.repairBusinessDays)
  const readyLimit = Math.max(1, config.readyBusinessDays || FALLBACK.readyBusinessDays)
  const alerts: OrderAlert[] = []

  // 1. Atención inicial: recepción o diagnóstico sin terminar.
  if (order.status === 'recibido' || order.status === 'diagnostico') {
    if (!isDiagnosisComplete(order)) {
      const days = businessDaysElapsed(order.createdAt, holidays, now)
      if (days > diagnosisLimit) {
        alerts.push(
          makeAlert(
            'diagnosis',
            order.type === 'EG' ? 'Falta revisión' : 'Falta diagnóstico',
            days,
            diagnosisLimit,
            order.createdAt,
            order.type === 'EG'
              ? 'El equipo en garantía aún no tiene revisión registrada.'
              : 'El equipo aún no tiene diagnóstico o cotización registrada.',
          ),
        )
      }
    }
  }

  // 2. Espera: aprobación del cliente o repuesto.
  if (order.status === 'espera') {
    const reason = waitReasonFor(order)
    const limit = reason === 'approval' ? approvalLimit : partLimit
    const days = businessDaysElapsed(statusSinceFor(order), holidays, now)
    if (days > limit) {
      alerts.push(
        makeAlert(
          reason,
          reason === 'approval' ? 'Esperando aprobación' : 'Esperando repuesto',
          days,
          limit,
          statusSinceFor(order),
          reason === 'approval'
            ? 'El cliente aún no responde la aprobación.'
            : 'El repuesto aún no llega.',
        ),
      )
    }
  }

  // 3. Reparación estancada.
  if (order.status === 'reparacion') {
    const since = statusSinceFor(order)
    const days = businessDaysElapsed(since, holidays, now)
    if (days > repairLimit) {
      alerts.push(
        makeAlert('repair', 'Reparación sin movimiento', days, repairLimit, since, 'La reparación no cambia de estado.'),
      )
    }
  }

  // 4. Listo para entregar sin recoger.
  if (order.status === 'listo') {
    const since = statusSinceFor(order)
    const days = businessDaysElapsed(since, holidays, now)
    if (days > readyLimit) {
      alerts.push(makeAlert('ready', 'Listo sin recoger', days, readyLimit, since, 'El cliente aún no recoge el equipo.'))
    }
  }

  // 5. Abandono: días calendario.
  const abandonmentLimit = Math.max(1, settings.operation.abandonmentDays || 30)
  const abandonmentDays = calendarDaysBetween(order.createdAt, now)
  if (abandonmentDays >= abandonmentLimit - 7 && abandonmentDays < abandonmentLimit) {
    alerts.push(
      makeAlert(
        'abandonment',
        'Aviso de abandono',
        abandonmentDays,
        abandonmentLimit,
        order.createdAt,
        `Faltan ${abandonmentLimit - abandonmentDays} día(s) para declarar el equipo en abandono.`,
      ),
    )
  }
  if (abandonmentDays >= abandonmentLimit) {
    alerts.push(
      makeAlert(
        'abandonment',
        'Abandono declarado',
        abandonmentDays,
        abandonmentLimit,
        order.createdAt,
        'El equipo supera el plazo de permanencia configurado.',
      ),
    )
  }

  return alerts
}

export function alertPriority(alert: OrderAlert): number {
  const order: Record<AlertKind, number> = {
    abandonment: 0,
    diagnosis: 1,
    part: 2,
    approval: 3,
    repair: 4,
    ready: 5,
  }
  return order[alert.kind]
}

/** La alerta principal de una orden (la más crítica). */
export function primaryAlert(order: Order, settings: Settings, now = new Date()): OrderAlert | null {
  const alerts = orderAlerts(order, settings, now)
  if (!alerts.length) return null
  return alerts.sort((a, b) => alertPriority(a) - alertPriority(b) || b.days - a.days)[0]
}
