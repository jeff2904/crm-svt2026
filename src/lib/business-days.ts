import { dateKey } from './utils'

function keyToUtcNoon(key: string): Date | null {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(key)) return null
  const [year, month, day] = key.split('-').map(Number)
  return new Date(Date.UTC(year, month - 1, day, 12, 0, 0))
}

export function isBusinessDay(key: string, holidays: Iterable<string>): boolean {
  const date = keyToUtcNoon(key)
  if (!date) return false
  const day = date.getUTCDay()
  if (day === 0 || day === 6) return false
  return !new Set(holidays).has(key)
}

/**
 * Días hábiles transcurridos después de `from`, contando hasta `to` inclusive.
 * No cuenta el día de inicio. Sábado, domingo y feriados se excluyen.
 */
export function businessDaysBetween(from: string | Date, to: string | Date, holidays: string[]): number {
  const startKey = dateKey(from)
  const endKey = dateKey(to)
  const start = keyToUtcNoon(startKey)
  const end = keyToUtcNoon(endKey)
  if (!start || !end || start >= end) return 0

  const holidaySet = new Set(holidays)
  let count = 0
  const cursor = new Date(start)
  while (cursor < end) {
    cursor.setUTCDate(cursor.getUTCDate() + 1)
    const key = cursor.toISOString().slice(0, 10)
    const day = cursor.getUTCDay()
    if (day !== 0 && day !== 6 && !holidaySet.has(key)) count += 1
  }
  return count
}

export function businessDaysElapsed(from: string | Date, holidays: string[], now = new Date()): number {
  return businessDaysBetween(from, now, holidays)
}

/** Días calendario completos, útil para abandono. */
export function calendarDaysBetween(from: string | Date, to: string | Date): number {
  const startKey = dateKey(from)
  const endKey = dateKey(to)
  const start = keyToUtcNoon(startKey)
  const end = keyToUtcNoon(endKey)
  if (!start || !end) return 0
  return Math.max(0, Math.round((end.getTime() - start.getTime()) / 86_400_000))
}
