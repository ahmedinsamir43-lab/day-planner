import { addDays, dayStart, todayISO } from './dates'
import { eventsToIncoming, fetchEvents, requestToken } from './google'
import { repo } from './repo'

/** How far the sync looks back and ahead, in days. */
const BACK = 14
const AHEAD = 60

/** Asks Google for access, reads the events around today and brings the stored appointments in line. */
export async function syncGoogle(clientId: string, untitled: string): Promise<{ added: number; updated: number; removed: number }> {
  const token = await requestToken(clientId)
  const today = todayISO()
  const from = dayStart(addDays(today, -BACK))
  const to = dayStart(addDays(today, AHEAD))
  const events = await fetchEvents(token, from, to)
  return repo.applyGoogleEvents(eventsToIncoming(events, untitled), from, to)
}
