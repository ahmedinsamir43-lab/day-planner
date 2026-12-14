/* Turning text (read from a pasted screenshot, or copied from another calendar) into entries to take over.
   Only pattern matching on the text; the user sees and can change everything before saving. */
import { addDays, fromISO, toISO } from './dates'
import type { ISODate } from './types'

export interface Suggestion {
  title: string
  /** A day found in the text ("morgen", "15.12.", "Friday"), else null. */
  date: ISODate | null
  /** A time of day found in the text, in minutes after midnight, else null. */
  startMin: number | null
}

const WEEKDAYS: Array<[RegExp, number]> = [
  [/\b(sonntag|sunday)\b/i, 0],
  [/\b(montag|monday)\b/i, 1],
  [/\b(dienstag|tuesday)\b/i, 2],
  [/\b(mittwoch|wednesday)\b/i, 3],
  [/\b(donnerstag|thursday)\b/i, 4],
  [/\b(freitag|friday)\b/i, 5],
  [/\b(samstag|sonnabend|saturday)\b/i, 6],
]

/** Month names and their usual short forms, German and English. Whole words only: "3 Mails" is no date. */
const MONTH = String.raw`(jan(?:uar|uary)?|feb(?:ruar|ruary)?|mär(?:z)?|mar(?:ch)?|apr(?:il)?|mai|may|jun[ie]?|jul[iy]?|aug(?:ust)?|sep(?:t|tember)?|okt(?:ober)?|oct(?:ober)?|nov(?:ember)?|dez(?:ember)?|dec(?:ember)?)\.?(?![\p{L}\d])`
const MONTH_INDEX: Record<string, number> = { jan: 0, feb: 1, mär: 2, mar: 2, apr: 3, mai: 4, may: 4, jun: 5, jul: 6, aug: 7, sep: 8, okt: 9, oct: 9, nov: 10, dez: 11, dec: 11 }
const DAY_MONTH = new RegExp(String.raw`(?<![\d.:])(\d{1,2})\.?\s+${MONTH}(?:,?\s+(\d{4}))?`, 'iu')
const MONTH_DAY = new RegExp(String.raw`(?<!\p{L})${MONTH}\s+(\d{1,2})(?:st|nd|rd|th)?(?![\d:.])(?:,?\s+(\d{4}))?`, 'iu')

/** "14.12.", "14.12.2026", "3. 2. 27"; the year must not be the hour of a time that follows. */
const DMY = /\b(\d{1,2})\.\s?(\d{1,2})\.(?:\s?(\d{4}|\d{2})(?![\d:.]))?(?!\d)/

function findDate(text: string, today: ISODate): ISODate | null {
  const iso = /\b(\d{4})-(\d{2})-(\d{2})\b/.exec(text)
  if (iso) return `${iso[1]}-${iso[2]}-${iso[3]}`
  const dmy = DMY.exec(text)
  if (dmy) {
    const day = Number(dmy[1])
    const month = Number(dmy[2])
    if (day >= 1 && day <= 31 && month >= 1 && month <= 12) {
      const now = fromISO(today)
      let year = dmy[3] ? Number(dmy[3].length === 2 ? `20${dmy[3]}` : dmy[3]) : now.getFullYear()
      // A date without a year that already passed this year means next year.
      if (!dmy[3] && toISO(new Date(year, month - 1, day)) < today) year++
      return toISO(new Date(year, month - 1, day))
    }
  }
  const dm = DAY_MONTH.exec(text)
  const md = dm ? null : MONTH_DAY.exec(text)
  const hit = dm ? { day: Number(dm[1]), month: dm[2], year: dm[3] } : md ? { day: Number(md[2]), month: md[1], year: md[3] } : null
  if (hit && hit.day >= 1 && hit.day <= 31) {
    const month = MONTH_INDEX[hit.month.toLowerCase().slice(0, 3)]
    let year = hit.year ? Number(hit.year) : fromISO(today).getFullYear()
    if (!hit.year && toISO(new Date(year, month, hit.day)) < today) year++
    return toISO(new Date(year, month, hit.day))
  }
  if (/\b(übermorgen|day after tomorrow)\b/i.test(text)) return addDays(today, 2)
  if (/\b(morgen|tomorrow)\b/i.test(text) && !/\b(guten morgen|good morning|am morgen|heute morgen)\b/i.test(text)) return addDays(today, 1)
  if (/\b(heute|today)\b/i.test(text)) return today
  for (const [pattern, weekday] of WEEKDAYS) {
    if (pattern.test(text)) return addDays(today, (weekday - fromISO(today).getDay() + 7) % 7 || 7)
  }
  return null
}

function findTime(text: string): number | null {
  const ampm = /\b(\d{1,2})(?::(\d{2}))?\s?(am|pm)\b/i.exec(text)
  if (ampm) {
    const h = (Number(ampm[1]) % 12) + (ampm[3].toLowerCase() === 'pm' ? 12 : 0)
    return h * 60 + Number(ampm[2] ?? 0)
  }
  const clock = /(?<![\d.:])([01]?\d|2[0-3])[:.]([0-5]\d)(?:\s?(uhr|h))?(?![\d.:])/i.exec(text)
  // "15.30" only counts as a time when "Uhr" follows; otherwise it is more likely a number or a date.
  if (clock && (clock[0].includes(':') || clock[3])) return Number(clock[1]) * 60 + Number(clock[2])
  const uhr = /\b([01]?\d|2[0-3])\s?uhr\b/i.exec(text)
  if (uhr) return Number(uhr[1]) * 60
  return null
}

/** The first line that reads like words rather than a timestamp, a number or interface debris. */
function findTitle(lines: string[]): string {
  const wordy = (l: string) => (l.match(/\p{L}/gu)?.length ?? 0) >= 3 && /\p{L}{3}/u.test(l)
  const line = lines.find(wordy) ?? lines[0] ?? ''
  return line.replace(/\s+/g, ' ').slice(0, 140).trim()
}

export function suggestFromText(text: string, today: ISODate): Suggestion {
  const lines = text
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter(Boolean)
  return { title: findTitle(lines), date: findDate(text, today), startMin: findTime(text) }
}

/* ---------- several entries at once: a calendar screenshot, copied text ---------- */

/** One thing found in a text: an appointment with a time, or just a line that reads like a task. */
export interface FoundEntry {
  title: string
  date: ISODate | null
  startMin: number | null
  endMin: number | null
}

const CLOCK = String.raw`(\d{1,2})(?:[:.](\d{2}))?\s?(am|pm|uhr)?`
/** "09:00 – 10:30", "9-10 Uhr", "2pm to 3:30pm", and what text recognition makes of it ("09:00 10:30"). */
const RANGE = new RegExp(String.raw`(?<![\d.:])${CLOCK}\s*(-|–|—|~|bis|to|until)?\s*${CLOCK}(?![\d:])`, 'giu')
const LEAD_TIME = /^\D{0,3}([01]?\d|2[0-3]):([0-5]\d)(?:\s?uhr)?(?!\d)/i

const toMin = (h: string, m: string | undefined, suffix: string | undefined): number | null => {
  let hour = Number(h)
  const min = Number(m ?? 0)
  const s = suffix?.toLowerCase()
  if (s === 'am' || s === 'pm') {
    if (hour < 1 || hour > 12) return null
    hour = (hour % 12) + (s === 'pm' ? 12 : 0)
  }
  return hour <= 24 && min < 60 ? hour * 60 + min : null
}

/** The first time span in a line, and the line without it. */
function findRange(line: string): { startMin: number; endMin: number; rest: string } | null {
  RANGE.lastIndex = 0
  for (let m = RANGE.exec(line); m; m = RANGE.exec(line)) {
    // A candidate that turns out to be none ("14.12. 10:00"): look again one character further on.
    RANGE.lastIndex = m.index + 1
    const [, h1, m1, s1, sep, h2, m2, s2] = m
    // Bare numbers are no times ("3-4 Personen"): with a dash one side has to look like a clock, without one both.
    const clockish = [m1 !== undefined || s1 !== undefined, m2 !== undefined || s2 !== undefined]
    if (sep ? !clockish[0] && !clockish[1] : !clockish[0] || !clockish[1]) continue
    const half = /^(am|pm)$/i.test(s2 ?? '') ? s2 : undefined
    // "2 – 3:30pm": the first time takes am/pm from the second.
    const startMin = toMin(h1, m1, s1 ?? half)
    let endMin = toMin(h2, m2, s2)
    if (startMin === null || endMin === null) continue
    // "11:30 – 1:00" on a twelve-hour clock without am/pm.
    if (endMin <= startMin && endMin + 720 > startMin && endMin + 720 <= 1440) endMin += 720
    if (endMin <= startMin || endMin > 1440) continue
    return { startMin, endMin, rest: line.slice(0, m.index) + ' ' + line.slice(m.index + m[0].length) }
  }
  return null
}

const tidy = (s: string) =>
  s
    .replace(/\s+/g, ' ')
    .replace(/^[\s·•|,;:–—-]+|[\s·•|,;:–—-]+$/g, '')
    .slice(0, 140)
const letters = (s: string) => s.match(/\p{L}/gu)?.length ?? 0
/** A line that is nothing but a date, like the header of a day in a calendar. */
const DATE_WORDS = new RegExp(
  String.raw`(?<!\p{L})(?:(?:sonn|mon|diens|donners|frei|sams)tag|mittwoch|sonnabend|(?:sun|mon|tues|wednes|thurs|fri|satur)day|(?:mo|di|mi|do|fr|sa|so|mon|tue|tues|wed|thu|thur|fri|sat|sun)\.?(?!\p{L})|heute|today|morgen|tomorrow|kw|week|${MONTH})`,
  'giu',
)
/** What is left of a line once its date is taken out; a title must not start with "14.12.". */
const withoutDate = (s: string) => s.replace(new RegExp(DMY.source, 'g'), ' ').replace(/\b\d{4}-\d{2}-\d{2}\b/g, ' ')

/** Reads every entry out of a text: lines with a time span become appointments, with the line
    above (or beside, or below) as their title. Without any time span the text counts as one task. */
export function entriesFromText(text: string, today: ISODate): FoundEntry[] {
  const lines = text
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter(Boolean)
  const info = lines.map((line) => {
    const range = findRange(line)
    const date = findDate(line, today)
    const header = !range && date !== null && letters(line.replace(DATE_WORDS, '')) < 3
    // The words beside a time span are its title; a span alone on its line takes a neighbouring line.
    const beside = range ? withoutDate(range.rest) : ''
    const title = letters(beside.replace(DATE_WORDS, '')) >= 2 ? tidy(beside) : ''
    return { line, range, date, header, title }
  })
  if (!info.some((i) => i.range)) {
    // No time spans. Lines that start with a time are appointments without an end; else it is one task.
    const timed = info.filter((i) => LEAD_TIME.test(i.line) && letters(i.line) >= 3)
    if (timed.length >= 2) {
      const day = findDate(text, today)
      return timed.map((i) => {
        const m = LEAD_TIME.exec(i.line) as RegExpExecArray
        return { title: tidy(i.line.slice(m[0].length)), date: i.date ?? day, startMin: Number(m[1]) * 60 + Number(m[2]), endMin: null }
      })
    }
    const one = suggestFromText(text, today)
    return one.title ? [{ title: one.title, date: one.date, startMin: one.startMin, endMin: null }] : []
  }

  const used = new Set<number>()
  const out: FoundEntry[] = []
  let day = info.find((i) => i.header)?.date ?? null
  const free = (k: number) => k >= 0 && k < info.length && !used.has(k) && !info[k].range && !info[k].header && letters(info[k].line) >= 2
  info.forEach((i, k) => {
    if (i.header) {
      day = i.date
      used.add(k)
      return
    }
    if (!i.range) return
    used.add(k)
    let title = i.title
    if (!title && free(k - 1)) {
      title = tidy(info[k - 1].line)
      used.add(k - 1)
      // The line taken as a title was added as a loose line before: take that back.
      const loose = out.findIndex((e) => e.startMin === null && e.title === title)
      if (loose !== -1) out.splice(loose, 1)
    } else if (!title && free(k + 1) && !(info[k + 2]?.range && !info[k + 2].title)) {
      title = tidy(info[k + 1].line)
      used.add(k + 1)
    }
    out.push({ title, date: i.date ?? day, startMin: i.range.startMin, endMin: i.range.endMin })
  })
  // What is left and reads like a sentence is offered too, without a time.
  info.forEach((i, k) => {
    if (used.has(k) || i.header || letters(i.line) < 8 || !/\p{L}{3,}\s+\p{L}{2,}/u.test(i.line)) return
    out.push({ title: tidy(i.line), date: i.date ?? day, startMin: null, endMin: null })
  })
  return out
}
