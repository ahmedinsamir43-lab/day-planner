import type { ISODate } from './types'

const pad = (n: number) => String(n).padStart(2, '0')

export function toISO(d: Date): ISODate {
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`
}

export function fromISO(s: ISODate): Date {
  const [y, m, d] = s.split('-').map(Number)
  return new Date(y, m - 1, d)
}

export const todayISO = (now: number = Date.now()): ISODate => toISO(new Date(now))

export function addDays(s: ISODate, n: number): ISODate {
  const d = fromISO(s)
  d.setDate(d.getDate() + n)
  return toISO(d)
}

/** First day of the week that contains the day. weekStart: 1 = Monday, 0 = Sunday. */
export function startOfWeek(s: ISODate, weekStart: 0 | 1 = 1): ISODate {
  return addDays(s, -((fromISO(s).getDay() - weekStart + 7) % 7))
}

export function rangeDays(start: ISODate, count: number): ISODate[] {
  return Array.from({ length: count }, (_, i) => addDays(start, i))
}

export function isoWeek(s: ISODate): number {
  const d = fromISO(s)
  const thursday = new Date(d.getFullYear(), d.getMonth(), d.getDate() + 3 - ((d.getDay() + 6) % 7))
  const jan4 = new Date(thursday.getFullYear(), 0, 4)
  const diff = (thursday.getTime() - jan4.getTime()) / 86_400_000
  return 1 + Math.round((diff - 3 + ((jan4.getDay() + 6) % 7)) / 7)
}

/** Local midnight at the start of the day, in ms. */
export const dayStart = (s: ISODate): number => fromISO(s).getTime()

/** Local midnight at the end of the day, in ms. */
export const dayEnd = (s: ISODate): number => dayStart(addDays(s, 1))

export function minutesOfDay(ms: number): number {
  const d = new Date(ms)
  return d.getHours() * 60 + d.getMinutes()
}

/** Timestamp for a time of day on a calendar day. Goes through Date so DST days stay right. */
export function atMinutes(s: ISODate, min: number): number {
  const d = fromISO(s)
  d.setHours(Math.floor(min / 60), min % 60, 0, 0)
  return d.getTime()
}

/** Stopwatch reading: "07:42" below an hour, "1:07:42" from an hour on. */
export function fmtClock(ms: number): string {
  const s = Math.max(0, Math.floor(ms / 1000))
  const h = Math.floor(s / 3600)
  const mm = pad(Math.floor((s % 3600) / 60))
  return h > 0 ? `${h}:${mm}:${pad(s % 60)}` : `${mm}:${pad(s % 60)}`
}

/** Hours with one decimal in the locale's notation: "1,5" (de) or "1.5" (en). */
export function fmtHours(ms: number, locale: string): string {
  return new Intl.NumberFormat(locale, { minimumFractionDigits: 1, maximumFractionDigits: 1 }).format(ms / 3_600_000)
}

/** 75 -> "1 h 15 min", 40 -> "40 min", 120 -> "2 h". */
export function fmtMinutes(total: number): string {
  const min = Math.max(0, Math.round(total))
  const h = Math.floor(min / 60)
  const m = min % 60
  if (h === 0) return `${m} min`
  return m === 0 ? `${h} h` : `${h} h ${m} min`
}

/** Minutes after midnight as "09:30". 1440 reads "24:00". */
export function fmtTime(min: number): string {
  return `${pad(Math.floor(min / 60))}:${pad(min % 60)}`
}

/** "9:30" -> 570. Returns null for anything that is not a time of day. */
export function parseTime(s: string): number | null {
  const m = /^(\d{1,2}):(\d{2})$/.exec(s.trim())
  if (!m) return null
  const h = Number(m[1])
  const min = Number(m[2])
  if (h > 24 || min > 59 || (h === 24 && min > 0)) return null
  return h * 60 + min
}

const cache = new Map<string, Intl.DateTimeFormat>()
function fmt(locale: string, opts: Intl.DateTimeFormatOptions): Intl.DateTimeFormat {
  const key = locale + JSON.stringify(opts)
  let f = cache.get(key)
  if (!f) cache.set(key, (f = new Intl.DateTimeFormat(locale, opts)))
  return f
}

export const fmtDate = (s: ISODate, locale: string, opts: Intl.DateTimeFormatOptions): string => fmt(locale, opts).format(fromISO(s))
export const weekdayLong = (s: ISODate, locale: string) => fmtDate(s, locale, { weekday: 'long' })
export const weekdayShort = (s: ISODate, locale: string) => fmtDate(s, locale, { weekday: 'short' }).replace('.', '')
export const dayMonthLong = (s: ISODate, locale: string) => fmtDate(s, locale, { day: 'numeric', month: 'long' })
export const dayMonthShort = (s: ISODate, locale: string) => fmtDate(s, locale, { day: 'numeric', month: 'short' })
export const dayOfMonth = (s: ISODate) => fromISO(s).getDate()
