/* Reading calendar files (.ics), as Outlook, Apple Calendar and Google Calendar export them.
   Only what a day planner needs: timed events with a title; daily and weekly repeats. */
import { addDays, fromISO, toISO } from './dates'
import type { FoundEntry } from './capture'
import type { ISODate } from './types'

interface Prop {
  params: string
  value: string
}

/** Lines longer than 75 bytes are folded onto following lines that start with a space. */
const unfold = (text: string): string[] => text.replace(/\r?\n[ \t]/g, '').split(/\r?\n/)

const unescape = (v: string) => v.replace(/\\n/gi, ' ').replace(/\\([,;\\])/g, '$1').replace(/\s+/g, ' ').trim()

interface Stamp {
  date: ISODate
  /** Minutes after midnight; null for an all-day date. */
  min: number | null
}

/** '20261214T090000Z', '20261214T090000' (taken as local time, also with a TZID) or '20261214'. */
function stamp(p: Prop | undefined): Stamp | null {
  const m = /^(\d{4})(\d{2})(\d{2})(?:T(\d{2})(\d{2})(\d{2})?(Z)?)?$/.exec(p?.value.trim() ?? '')
  if (!m) return null
  const [, y, mo, d, h, mi, , z] = m
  if (h === undefined) return { date: `${y}-${mo}-${d}`, min: null }
  if (!z) return { date: `${y}-${mo}-${d}`, min: Number(h) * 60 + Number(mi) }
  const local = new Date(Date.UTC(Number(y), Number(mo) - 1, Number(d), Number(h), Number(mi)))
  return { date: toISO(local), min: local.getHours() * 60 + local.getMinutes() }
}

const BYDAY = ['SU', 'MO', 'TU', 'WE', 'TH', 'FR', 'SA']
const daysBetween = (a: ISODate, b: ISODate) => Math.round((fromISO(b).getTime() - fromISO(a).getTime()) / 86_400_000)

/** The days a daily or weekly repeat falls on between `from` and `to`. Other rules give no extra days. */
function repeats(rule: string, first: ISODate, from: ISODate, to: ISODate): ISODate[] {
  const part = Object.fromEntries(rule.split(';').map((kv) => kv.split('=') as [string, string]))
  if (part.FREQ !== 'DAILY' && part.FREQ !== 'WEEKLY') return []
  const interval = Math.max(1, Number(part.INTERVAL ?? 1))
  const until = /^(\d{4})(\d{2})(\d{2})/.exec(part.UNTIL ?? '')
  const last = until && `${until[1]}-${until[2]}-${until[3]}` < to ? `${until[1]}-${until[2]}-${until[3]}` : to
  const count = part.COUNT ? Number(part.COUNT) : Infinity
  const weekdays = part.FREQ === 'WEEKLY' ? (part.BYDAY ? part.BYDAY.split(',').map((d) => BYDAY.indexOf(d.slice(-2))) : [fromISO(first).getDay()]) : null
  // Weeks are counted from the Monday of the first event, as calendars do by default.
  const weekStart = addDays(first, -((fromISO(first).getDay() + 6) % 7))
  const out: ISODate[] = []
  let seen = 0
  for (let day = first; day <= last && seen < count && daysBetween(first, day) < 3660; day = addDays(day, 1)) {
    const hit = weekdays ? weekdays.includes(fromISO(day).getDay()) && Math.floor(daysBetween(weekStart, day) / 7) % interval === 0 : daysBetween(first, day) % interval === 0
    if (!hit) continue
    seen++
    if (day > first && day >= from) out.push(day)
  }
  return out
}

/** Every timed event of a calendar file; repeats are spread over the eight weeks from today.
    All-day events and cancelled ones are left out. Sorted by day and time. */
export function entriesFromIcs(text: string, today: ISODate): FoundEntry[] {
  const out: FoundEntry[] = []
  let event: Map<string, Prop[]> | null = null
  let nested = 0
  for (const line of unfold(text)) {
    if (/^BEGIN:VEVENT$/i.test(line)) {
      event = new Map()
      continue
    }
    if (!event) continue
    // Alarms inside an event have their own properties.
    if (/^BEGIN:/i.test(line)) nested++
    else if (/^END:VEVENT$/i.test(line)) {
      add(event)
      event = null
      nested = 0
    } else if (/^END:/i.test(line)) nested--
    else if (nested === 0) {
      const m = /^([A-Za-z-]+)((?:;[^:]*)?):(.*)$/.exec(line)
      if (m) event.set(m[1].toUpperCase(), [...(event.get(m[1].toUpperCase()) ?? []), { params: m[2], value: m[3] }])
    }
  }

  function add(e: Map<string, Prop[]>) {
    const start = stamp(e.get('DTSTART')?.[0])
    if (!start || start.min === null || /CANCELLED/i.test(e.get('STATUS')?.[0].value ?? '')) return
    const end = stamp(e.get('DTEND')?.[0])
    const endMin = !end || end.min === null ? null : end.date > start.date ? 1440 : end.min > start.min ? end.min : null
    const title = unescape(e.get('SUMMARY')?.[0].value ?? '')
    const days = [start.date]
    // A changed single date of a series comes as its own event; the series itself is spread out here.
    const rule = e.get('RRULE')?.[0].value
    if (rule && !e.has('RECURRENCE-ID')) {
      const skipped = new Set((e.get('EXDATE') ?? []).flatMap((p) => p.value.split(',').map((v) => stamp({ params: p.params, value: v })?.date)))
      days.push(...repeats(rule, start.date, today, addDays(today, 56)).filter((d) => !skipped.has(d)))
    }
    for (const date of days) out.push({ title, date, startMin: start.min, endMin })
  }

  out.sort((a, b) => (a.date ?? '').localeCompare(b.date ?? '') || (a.startMin ?? 0) - (b.startMin ?? 0))
  // A whole exported calendar: what lies behind is of no use for planning.
  const ahead = out.length > 40 ? out.filter((e) => (e.date ?? '') >= today) : out
  return ahead.slice(0, 200)
}
