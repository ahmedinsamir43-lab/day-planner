/* Google Calendar, both ways: events of the user's primary calendar are shown as appointments,
   and dayplanner's own blocks are written to that calendar. The browser talks to Google directly
   with a short-lived token; there is no server in between. */
import type { CalendarBlock } from './types'

export const GOOGLE_SCOPE = 'https://www.googleapis.com/auth/calendar.events'

/** Marks an event in Google as written by dayplanner; its value is the id of the block. */
export const MARK = 'dayplannerId'

/** The part of a Google Calendar event the sync reads. */
export interface GoogleEvent {
  id: string
  status?: string
  summary?: string
  start?: { dateTime?: string; date?: string }
  end?: { dateTime?: string; date?: string }
  extendedProperties?: { private?: Record<string, string> }
}

/** The block id a dayplanner-written event carries, if it is one. */
export const markOf = (e: GoogleEvent): string | undefined => e.extendedProperties?.private?.[MARK]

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
  accounts: { oauth2: { initTokenClient: (config: { client_id: string; scope: string; callback: (r: { access_token?: string; expires_in?: number; error?: string }) => void; error_callback?: (e: { type: string }) => void }) => TokenClient } }
}

/** The last token, kept in memory only, so syncs within its hour need no new window from Google. */
let cached: { clientId: string; token: string; expiresAt: number } | undefined

/** A token that is still good for at least a minute, without asking the user. */
export function cachedToken(clientId: string, now = Date.now()): string | undefined {
  return cached && cached.clientId === clientId && cached.expiresAt - 60_000 > now ? cached.token : undefined
}

export function forgetToken(): void {
  cached = undefined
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

/** Asks the user, in Google's own window, for access to the events of their calendar. A token from
    earlier in the hour is used again without asking. */
export async function requestToken(clientId: string): Promise<string> {
  const reuse = cachedToken(clientId)
  if (reuse) return reuse
  const google = await loadIdentity()
  return new Promise((resolve, reject) => {
    google.accounts.oauth2
      .initTokenClient({
        client_id: clientId,
        scope: GOOGLE_SCOPE,
        callback: (r) => {
          if (!r.access_token) return reject(new Error(r.error ?? 'denied'))
          cached = { clientId, token: r.access_token, expiresAt: Date.now() + (r.expires_in ?? 3600) * 1000 }
          resolve(r.access_token)
        },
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

const EVENTS = 'https://www.googleapis.com/calendar/v3/calendars/primary/events'

/** What Google is told about a block: its title and time, and for dayplanner's own blocks the mark. */
export function eventBody(block: { id: string; title: string; start: number; end: number }, mark: boolean) {
  return {
    summary: block.title,
    start: { dateTime: new Date(block.start).toISOString() },
    end: { dateTime: new Date(block.end).toISOString() },
    ...(mark ? { extendedProperties: { private: { [MARK]: block.id } } } : null),
  }
}

async function send(fetcher: typeof fetch, token: string, url: string, method: string, body?: unknown): Promise<Response> {
  const res = await fetcher(url, {
    method,
    headers: { Authorization: `Bearer ${token}`, ...(body ? { 'Content-Type': 'application/json' } : null) },
    body: body ? JSON.stringify(body) : undefined,
  })
  // Gone already is as good as deleted.
  if (!res.ok && !(method === 'DELETE' && (res.status === 404 || res.status === 410))) throw new Error(`google ${res.status}`)
  return res
}

/** Writes a new event and returns its id at Google. */
export async function insertEvent(token: string, body: unknown, fetcher: typeof fetch = fetch): Promise<string> {
  const res = await send(fetcher, token, EVENTS, 'POST', body)
  return ((await res.json()) as { id: string }).id
}

/** Changes an event. Returns false when it no longer exists at Google. */
export async function patchEvent(token: string, id: string, body: unknown, fetcher: typeof fetch = fetch): Promise<boolean> {
  try {
    await send(fetcher, token, `${EVENTS}/${encodeURIComponent(id)}`, 'PATCH', body)
    return true
  } catch (e) {
    if (e instanceof Error && /google (404|410)/.test(e.message)) return false
    throw e
  }
}

export async function deleteEvent(token: string, id: string, fetcher: typeof fetch = fetch): Promise<void> {
  await send(fetcher, token, `${EVENTS}/${encodeURIComponent(id)}`, 'DELETE')
}
