import { clsx, type ClassValue } from 'clsx'

export const LIMA_TZ = 'America/Lima'

export function cn(...inputs: ClassValue[]) {
  return clsx(inputs)
}

export function uuid(): string {
  if (typeof crypto !== 'undefined' && 'randomUUID' in crypto) return crypto.randomUUID()
  return 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, (c) => {
    const r = (Math.random() * 16) | 0
    const v = c === 'x' ? r : (r & 0x3) | 0x8
    return v.toString(16)
  })
}

const PUBLIC_CODE_ALPHABET = '23456789ABCDEFGHJKLMNPQRSTUVWXYZ'

/** Código público corto, sin caracteres ambiguos (0/O, 1/I/L). */
export function randomPublicCode(length = 8): string {
  const bytes = new Uint8Array(length)
  if (typeof crypto !== 'undefined' && crypto.getRandomValues) crypto.getRandomValues(bytes)
  else for (let i = 0; i < length; i += 1) bytes[i] = Math.floor(Math.random() * 256)
  return Array.from(bytes, (byte) => PUBLIC_CODE_ALPHABET[byte % PUBLIC_CODE_ALPHABET.length]).join('')
}

export function nowIso(): string {
  return new Date().toISOString()
}

export function clamp(n: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, n))
}

export function round2(n: number): number {
  return Math.round((Number.isFinite(n) ? n : 0) * 100) / 100
}

// ---------------- Money ----------------
const numberFmt = new Intl.NumberFormat('en-US', {
  minimumFractionDigits: 2,
  maximumFractionDigits: 2,
})

export function money(value: number | null | undefined): string {
  const n = round2(Number(value) || 0)
  return `S/ ${numberFmt.format(n)}`
}

export function moneyPlain(value: number | null | undefined): string {
  return numberFmt.format(round2(Number(value) || 0))
}

export function signedMoney(value: number): string {
  const n = round2(value)
  return `${n < 0 ? '−' : ''}S/ ${numberFmt.format(Math.abs(n))}`
}

export function parseAmount(raw: string): number {
  if (raw == null) return 0
  let s = String(raw).trim().replace(/[^\d.,-]/g, '')
  if (!s) return 0
  if (s.includes(',') && s.includes('.')) {
    s = s.lastIndexOf(',') > s.lastIndexOf('.') ? s.replace(/\./g, '').replace(',', '.') : s.replace(/,/g, '')
  } else if (s.includes(',')) {
    s = s.replace(',', '.')
  }
  s = s.replace(/(?!^)-/g, '')
  const n = Number.parseFloat(s)
  return Number.isFinite(n) ? round2(n) : 0
}

export function formatQty(q: number): string {
  return Number.isInteger(q) ? String(q) : String(round2(q))
}

// ---------------- Dates (America/Lima) ----------------
const dateKeyFmt = new Intl.DateTimeFormat('en-CA', {
  timeZone: LIMA_TZ,
  year: 'numeric',
  month: '2-digit',
  day: '2-digit',
})

const timeFmt = new Intl.DateTimeFormat('es-PE', {
  timeZone: LIMA_TZ,
  hour: '2-digit',
  minute: '2-digit',
  hour12: false,
})

const dateShortFmt = new Intl.DateTimeFormat('es-PE', {
  timeZone: LIMA_TZ,
  day: '2-digit',
  month: '2-digit',
  year: 'numeric',
})

const dateLongFmt = new Intl.DateTimeFormat('es-PE', {
  timeZone: LIMA_TZ,
  day: '2-digit',
  month: 'short',
  year: 'numeric',
})

const monthLongFmt = new Intl.DateTimeFormat('es-PE', {
  timeZone: LIMA_TZ,
  month: 'long',
  year: 'numeric',
})

const weekdayFmt = new Intl.DateTimeFormat('es-PE', {
  timeZone: LIMA_TZ,
  weekday: 'long',
})

/** YYYY-MM-DD en hora de Lima */
export function dateKey(input: string | Date = new Date()): string {
  const d = typeof input === 'string' ? new Date(input) : input
  if (Number.isNaN(d.getTime())) return ''
  return dateKeyFmt.format(d)
}

export function todayKey(offsetDays = 0): string {
  const d = new Date()
  if (offsetDays) d.setDate(d.getDate() + offsetDays)
  return dateKey(d)
}

export function formatDate(input?: string | Date | null): string {
  if (!input) return '—'
  const d = typeof input === 'string' ? new Date(input) : input
  if (Number.isNaN(d.getTime())) return '—'
  return dateShortFmt.format(d)
}

export function formatDateLong(input?: string | Date | null): string {
  if (!input) return '—'
  const d = typeof input === 'string' ? new Date(input) : input
  if (Number.isNaN(d.getTime())) return '—'
  return dateLongFmt.format(d)
}

/** Para fechas sin hora (YYYY-MM-DD) evita el corrimiento por zona horaria. */
export function formatDateOnly(input?: string | null): string {
  if (!input) return '—'
  if (/^\d{4}-\d{2}-\d{2}$/.test(input)) return formatDate(dateFromKey(input))
  return formatDate(input)
}

export function formatTime(input?: string | Date | null): string {
  if (!input) return '—'
  const d = typeof input === 'string' ? new Date(input) : input
  if (Number.isNaN(d.getTime())) return '—'
  return timeFmt.format(d)
}

export function formatDateTime(input?: string | Date | null): string {
  if (!input) return '—'
  return `${formatDate(input)} · ${formatTime(input)}`
}

export function formatMonth(input?: string | Date | null): string {
  if (!input) return '—'
  const d = typeof input === 'string' ? new Date(input) : input
  if (Number.isNaN(d.getTime())) return '—'
  return monthLongFmt.format(d)
}

export function weekdayName(input?: string | Date | null): string {
  if (!input) return '—'
  const d = typeof input === 'string' ? new Date(input) : input
  return weekdayFmt.format(d)
}

/** Convierte "YYYY-MM-DD" a Date local interpretada a mediodía (evita saltos de zona). */
export function dateFromKey(key: string): Date {
  if (!key) return new Date()
  const [y, m, d] = key.split('-').map(Number)
  return new Date(y, (m || 1) - 1, d || 1, 12, 0, 0)
}

export function addDays(input: string | Date, days: number): Date {
  const d = typeof input === 'string' ? new Date(input) : new Date(input)
  d.setDate(d.getDate() + days)
  return d
}

export function daysBetween(fromIso: string | Date, to: Date = new Date()): number {
  const a = typeof fromIso === 'string' ? new Date(fromIso) : fromIso
  const ms = to.getTime() - a.getTime()
  return Math.max(0, Math.floor(ms / 86_400_000))
}

export function daysSince(fromIso: string | Date): number {
  return daysBetween(fromIso)
}

export function ageInDays(fromIso: string): number {
  return daysBetween(fromIso)
}

export function relativeTime(input?: string | null): string {
  if (!input) return '—'
  const d = new Date(input)
  const diff = Date.now() - d.getTime()
  const mins = Math.floor(diff / 60000)
  if (mins < 1) return 'hace un momento'
  if (mins < 60) return `hace ${mins} min`
  const hours = Math.floor(mins / 60)
  if (hours < 24) return `hace ${hours} h`
  const days = Math.floor(hours / 24)
  if (days < 30) return `hace ${days} d`
  return formatDate(input)
}

export function dateKeyAdd(key: string, days: number): string {
  const d = dateFromKey(key)
  d.setDate(d.getDate() + days)
  return dateKey(d)
}

export function startOfMonthKey(monthOffset = 0): string {
  const d = new Date()
  d.setDate(1)
  d.setMonth(d.getMonth() + monthOffset)
  return dateKey(d)
}

export function endOfMonthKey(monthOffset = 0): string {
  const d = new Date()
  d.setDate(1)
  d.setMonth(d.getMonth() + monthOffset + 1)
  d.setDate(0)
  return dateKey(d)
}

export function inDateRange(iso: string | null | undefined, fromKey: string, toKey: string): boolean {
  if (!iso) return false
  const k = dateKey(iso)
  return k >= fromKey && k <= toKey
}

// ---------------- Identity / validation ----------------
export function onlyDigits(value: string): string {
  return (value || '').replace(/\D/g, '')
}

export function normalizeDoc(value: string): string {
  return (value || '').replace(/[^0-9A-Za-z]/g, '').toUpperCase()
}

export function isValidDni(value: string): boolean {
  return /^\d{8}$/.test(onlyDigits(value))
}

export function isValidRuc(value: string): boolean {
  const ruc = onlyDigits(value)
  if (!/^\d{11}$/.test(ruc)) return false
  if (!ruc.startsWith('10') && !ruc.startsWith('20')) return false
  const weights = [5, 4, 3, 2, 7, 6, 5, 4, 3, 2]
  let sum = 0
  for (let i = 0; i < 10; i++) sum += Number(ruc[i]) * weights[i]
  const mod = sum % 11
  const check = 11 - mod
  const expected = check === 10 ? 0 : check === 11 ? 1 : check
  return expected === Number(ruc[10])
}

export function detectDocType(value: string): 'DNI' | 'RUC' | null {
  const digits = onlyDigits(value)
  if (digits.length === 8) return 'DNI'
  if (digits.length === 11) return 'RUC'
  return null
}

export function isValidPhone(value: string): boolean {
  return /^9\d{8}$/.test(onlyDigits(value))
}

export function formatPhone(value: string): string {
  const d = onlyDigits(value).slice(0, 9)
  if (d.length <= 3) return d
  if (d.length <= 6) return `${d.slice(0, 3)} ${d.slice(3)}`
  return `${d.slice(0, 3)} ${d.slice(3, 6)} ${d.slice(6)}`
}

const PARTICLES = new Set(['de', 'del', 'la', 'las', 'los', 'y', 'e', 'da', 'das', 'do', 'dos', 'van', 'von', 'san'])

export function smartTitle(value: string): string {
  if (!value) return ''
  return value
    .toLocaleLowerCase('es-PE')
    .split(/\s+/)
    .map((word, index) => {
      if (!word) return ''
      if (index > 0 && PARTICLES.has(word)) return word
      return word.charAt(0).toLocaleUpperCase('es-PE') + word.slice(1)
    })
    .join(' ')
    .trim()
}

export function initials(name: string): string {
  const parts = (name || '')
    .trim()
    .split(/\s+/)
    .filter(Boolean)
  if (!parts.length) return '?'
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase()
  return (parts[0][0] + parts[1][0]).toUpperCase()
}

export function normalizeSearch(value: string): string {
  return (value || '')
    .toLocaleLowerCase('es-PE')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .trim()
}

// ---------------- Files ----------------
export function readFileAsDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader()
    reader.onload = () => resolve(String(reader.result || ''))
    reader.onerror = () => reject(reader.error)
    reader.readAsDataURL(file)
  })
}

export async function compressImage(file: File, maxDim = 1600, quality = 0.82): Promise<string> {
  const dataUrl = await readFileAsDataUrl(file)
  if (!file.type.startsWith('image/') || file.type === 'image/svg+xml') return dataUrl
  return new Promise((resolve) => {
    const img = new Image()
    img.onload = () => {
      const scale = Math.min(1, maxDim / Math.max(img.width, img.height))
      const w = Math.round(img.width * scale)
      const h = Math.round(img.height * scale)
      const canvas = document.createElement('canvas')
      canvas.width = w
      canvas.height = h
      const ctx = canvas.getContext('2d')
      if (!ctx) return resolve(dataUrl)
      ctx.fillStyle = '#ffffff'
      ctx.fillRect(0, 0, w, h)
      ctx.drawImage(img, 0, 0, w, h)
      const isPng = file.type === 'image/png'
      resolve(canvas.toDataURL(isPng ? 'image/png' : 'image/jpeg', quality))
    }
    img.onerror = () => resolve(dataUrl)
    img.src = dataUrl
  })
}

export function downloadFile(filename: string, content: string | Blob, mime = 'text/plain'): void {
  const blob = content instanceof Blob ? content : new Blob([content], { type: `${mime};charset=utf-8` })
  const url = URL.createObjectURL(blob)
  const a = document.createElement('a')
  a.href = url
  a.download = filename
  document.body.appendChild(a)
  a.click()
  a.remove()
  setTimeout(() => URL.revokeObjectURL(url), 3000)
}

export async function downloadDataUrl(filename: string, dataUrl: string): Promise<void> {
  const res = await fetch(dataUrl)
  const blob = await res.blob()
  downloadFile(filename, blob, blob.type)
}

export async function copyText(text: string): Promise<boolean> {
  try {
    await navigator.clipboard.writeText(text)
    return true
  } catch {
    try {
      const ta = document.createElement('textarea')
      ta.value = text
      ta.style.position = 'fixed'
      ta.style.opacity = '0'
      document.body.appendChild(ta)
      ta.select()
      const ok = document.execCommand('copy')
      ta.remove()
      return ok
    } catch {
      return false
    }
  }
}

export function humanBytes(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes <= 0) return '0 B'
  const units = ['B', 'KB', 'MB', 'GB']
  const i = Math.min(units.length - 1, Math.floor(Math.log(bytes) / Math.log(1024)))
  return `${(bytes / Math.pow(1024, i)).toFixed(i === 0 ? 0 : 1)} ${units[i]}`
}

// ---------------- Misc ----------------
export function debounce<T extends (...args: never[]) => void>(fn: T, ms = 250) {
  let timer: ReturnType<typeof setTimeout> | undefined
  return (...args: Parameters<T>) => {
    if (timer) clearTimeout(timer)
    timer = setTimeout(() => fn(...args), ms)
  }
}

export function sum<T>(items: T[], getter: (item: T) => number): number {
  return round2(items.reduce((acc, item) => acc + (Number(getter(item)) || 0), 0))
}

export function groupBy<T>(items: T[], key: (item: T) => string): Record<string, T[]> {
  return items.reduce<Record<string, T[]>>((acc, item) => {
    const k = key(item)
    ;(acc[k] ||= []).push(item)
    return acc
  }, {})
}

export function unique<T>(items: T[]): T[] {
  return Array.from(new Set(items))
}

export function percent(part: number, total: number): number {
  if (!total) return 0
  return Math.round((part / total) * 1000) / 10
}

export function safeParse<T>(raw: string, fallback: T): T {
  try {
    return JSON.parse(raw) as T
  } catch {
    return fallback
  }
}

export function sortBy<T>(items: T[], key: (item: T) => number | string, dir: 'asc' | 'desc' = 'asc'): T[] {
  return [...items].sort((a, b) => {
    const ka = key(a)
    const kb = key(b)
    if (ka < kb) return dir === 'asc' ? -1 : 1
    if (ka > kb) return dir === 'asc' ? 1 : -1
    return 0
  })
}

export function truncate(text: string, max = 60): string {
  if (!text) return ''
  return text.length > max ? `${text.slice(0, max - 1).trimEnd()}…` : text
}

export function escapeCsvCell(value: unknown): string {
  const s = value == null ? '' : String(value)
  if (/[",\n;]/.test(s)) return `"${s.replace(/"/g, '""')}"`
  return s
}

export function toCsv(rows: (string | number | null | undefined)[][]): string {
  return rows.map((row) => row.map(escapeCsvCell).join(',')).join('\r\n')
}

export function parseColorToRgb(hex: string): [number, number, number] {
  const clean = (hex || '').replace('#', '')
  const full = clean.length === 3 ? clean.split('').map((c) => c + c).join('') : clean.padEnd(6, '0').slice(0, 6)
  const num = Number.parseInt(full, 16)
  if (!Number.isFinite(num)) return [79, 70, 229]
  return [(num >> 16) & 255, (num >> 8) & 255, num & 255]
}

export function contrastText(hex: string): '#ffffff' | '#0b1220' {
  const [r, g, b] = parseColorToRgb(hex)
  const luminance = (0.299 * r + 0.587 * g + 0.114 * b) / 255
  return luminance > 0.62 ? '#0b1220' : '#ffffff'
}

export function mixColor(hex: string, target: '#ffffff' | '#000000', amount: number): string {
  const [r, g, b] = parseColorToRgb(hex)
  const t = target === '#ffffff' ? 255 : 0
  const mix = (c: number) => Math.round(c + (t - c) * amount)
  return `#${[mix(r), mix(g), mix(b)].map((c) => c.toString(16).padStart(2, '0')).join('')}`
}

export function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms))
}

export function platformIsApple(): boolean {
  if (typeof navigator === 'undefined') return false
  return /iPad|iPhone|iPod|Macintosh/.test(navigator.userAgent)
}

export function isStandalone(): boolean {
  if (typeof window === 'undefined') return false
  return window.matchMedia('(display-mode: standalone)').matches || Boolean((navigator as unknown as { standalone?: boolean }).standalone)
}

/** Escritorio con mouse/trackpad: permite firma manual en papel. */
export function hasDesktopPointer(): boolean {
  if (typeof window === 'undefined' || !window.matchMedia) return true
  return window.matchMedia('(hover: hover) and (pointer: fine)').matches
}

/** Avisa al motor de sync que hubo un cambio local para subirlo cuanto antes. */
export function notifyDataChange(): void {
  if (typeof window === 'undefined') return
  window.dispatchEvent(new Event('svt:changed'))
}
