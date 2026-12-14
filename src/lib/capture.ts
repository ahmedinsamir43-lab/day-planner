/* Turning the text read from a pasted screenshot into a task suggestion.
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

function findDate(text: string, today: ISODate): ISODate | null {
  const iso = /\b(\d{4})-(\d{2})-(\d{2})\b/.exec(text)
  if (iso) return `${iso[1]}-${iso[2]}-${iso[3]}`
  const dmy = /\b(\d{1,2})\.\s?(\d{1,2})\.(?:\s?(\d{4}|\d{2}))?(?!\d)/.exec(text)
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
