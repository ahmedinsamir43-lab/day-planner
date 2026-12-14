/* Google Calendar, one way: events are read from the user's primary calendar and shown as
   appointments. The browser talks to Google directly with a short-lived token; there is no
   server in between, and nothing of dayplanner's data is sent to Google. */
import type { CalendarBlock } from './types'

export const GOOGLE_SCOPE = 'https://www.googleapis.com/auth/calendar.readonly'

/** The part of a Google Calendar event the sync reads. */
export interface GoogleEvent {
  id: string
  status?: string
  summary?: string
  start?: { dateTime?: string; date?: string }
  end?: { dateTime?: string; date?: string }
}

export interface IncomingEvent {
  externalId: string
  title: string
  start: number
  end: number
}

/** Timed, not cancelled events as plain spans. All-day events have no time of day and are left out. */
export function eventsToIncoming(events: GoogleEvent[], untitled: string): IncomingEvent[] {
  const out: IncomingEvent[] = []
  for (const e of events) {
    if (e.status === 'cancelled' || !e.start?.dateTime || !e.end?.dateTime) continue
    const start = Date.parse(e.start.dateTime)
    const end = Date.parse(e.end.dateTime)
    if (!Number.isFinite(start) || !Number.isFinite(end) || end <= start) continue
    out.push({ externalId: e.id, title: e.summary?.trim() || untitled, start, end })
  }
  return out
}

/** What to change so the stored Google blocks of a time span match what Google returned for it.
    Blocks outside the span were not asked about and stay as they are. */
export function reconcileEvents(existing: CalendarBlock[], incoming: IncomingEvent[], from: number, to: number) {
  const byExternal = new Map(existing.filter((b) => b.source === 'google' && b.externalId).map((b) => [b.externalId as string, b]))
  const seen = new Set<string>()
  const add: IncomingEvent[] = []
  const update: Array<{ id: string; title: string; start: number; end: number }> = []
  for (const e of incoming) {
    seen.add(e.externalId)
    const old = byExternal.get(e.externalId)
    if (!old) add.push(e)
    else if (old.title !== e.title || old.start !== e.start || old.end !== e.end) update.push({ id: old.id, title: e.title, start: e.start, end: e.end })
  }
  const remove = [...byExternal.values()].filter((b) => !seen.has(b.externalId as string) && b.end > from && b.start < to).map((b) => b.id)
  return { add, update, remove }
}

interface TokenClient {
  requestAccessToken: (options?: { prompt?: string }) => void
}
interface GoogleIdentity {
  accounts: { oauth2: { initTokenClient: (config: { client_id: string; scope: string; callback: (r: { access_token?: string; error?: string }) => void; error_callback?: (e: { type: string }) => void }) => TokenClient } }
}

let gis: Promise<GoogleIdentity> | undefined

/** Loads Google's sign-in script on first use; it is not part of the app bundle. */
function loadIdentity(): Promise<GoogleIdentity> {
  gis ??= new Promise((resolve, reject) => {
    const script = document.createElement('script')
    script.src = 'https://accounts.google.com/gsi/client'
    script.async = true
    script.onload = () => resolve((window as unknown as { google: GoogleIdentity }).google)
    script.onerror = () => {
      gis = undefined
      reject(new Error('offline'))
    }
    document.head.append(script)
  })
  return gis
}

/** Asks the user, in Google's own window, for read access to their calendar. */
export async function requestToken(clientId: string): Promise<string> {
  const google = await loadIdentity()
  return new Promise((resolve, reject) => {
    google.accounts.oauth2
      .initTokenClient({
        client_id: clientId,
        scope: GOOGLE_SCOPE,
        callback: (r) => (r.access_token ? resolve(r.access_token) : reject(new Error(r.error ?? 'denied'))),
        error_callback: (e) => reject(new Error(e.type)),
      })
      .requestAccessToken()
  })
}

/** Reads the events of the primary calendar between two instants, following all result pages. */
export async function fetchEvents(token: string, from: number, to: number, fetcher: typeof fetch = fetch): Promise<GoogleEvent[]> {
  const events: GoogleEvent[] = []
  let pageToken: string | undefined
  do {
    const url = new URL('https://www.googleapis.com/calendar/v3/calendars/primary/events')
    url.searchParams.set('singleEvents', 'true')
    url.searchParams.set('orderBy', 'startTime')
    url.searchParams.set('maxResults', '250')
    url.searchParams.set('timeMin', new Date(from).toISOString())
    url.searchParams.set('timeMax', new Date(to).toISOString())
    if (pageToken) url.searchParams.set('pageToken', pageToken)
    const res = await fetcher(url, { headers: { Authorization: `Bearer ${token}` } })
    if (!res.ok) throw new Error(`google ${res.status}`)
    const page = (await res.json()) as { items?: GoogleEvent[]; nextPageToken?: string }
    events.push(...(page.items ?? []))
    pageToken = page.nextPageToken
  } while (pageToken)
  return events
}
