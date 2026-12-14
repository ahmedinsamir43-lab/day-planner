import { addDays, dayStart, todayISO } from './dates'
import { cachedToken, type GoogleEvent, deleteEvent, eventBody, eventsToIncoming, fetchEvents, insertEvent, markOf, patchEvent, requestToken } from './google'
import { db } from './db'
import { repo } from './repo'

/** How far the sync looks back and ahead, in days. */
const BACK = 14
const AHEAD = 60

export interface SyncResult {
  added: number
  updated: number
  removed: number
  pushed: number
}

let running: Promise<SyncResult> | undefined

/** Both ways in one go: first Google hears what changed here (new blocks, moved or renamed ones,
    deleted ones), then the events around today are read and the stored blocks brought in line.
    With `silent` it only runs on a token from earlier in the hour and never opens Google's window. */
export function syncGoogle(clientId: string, untitled: string, { silent = false } = {}): Promise<SyncResult> {
  // One sync at a time: a second one would write the same new blocks twice.
  running ??= run(clientId, untitled, silent).finally(() => {
    running = undefined
  })
  return running
}

async function run(clientId: string, untitled: string, silent: boolean): Promise<SyncResult> {
  const token = silent ? cachedToken(clientId) : await requestToken(clientId)
  if (!token) throw new Error('no token')
  const since = Date.now()
  const today = todayISO()
  const from = dayStart(addDays(today, -BACK))
  const to = dayStart(addDays(today, AHEAD))

  // Only what lies ahead is written to Google: past time boxes would just fill the calendar with history.
  const pending = await repo.googlePending(dayStart(today))
  let pushed = 0
  for (const id of pending.deleted) await deleteEvent(token, id)
  await repo.clearGoogleDeleted(pending.deleted)
  pushed += pending.deleted.length
  for (const b of pending.insert) {
    await repo.markPushed(b.id, await insertEvent(token, eventBody(b, true)), since)
    pushed++
  }
  for (const b of pending.patch) {
    // An event deleted at Google meanwhile is left alone here; reading the calendar below removes the block.
    await patchEvent(token, b.externalId as string, eventBody(b, false))
    await repo.markPushed(b.id, b.externalId as string, since)
    pushed++
  }

  const events = await fetchEvents(token, from, to)
  const known = new Set(await db.blocks.where('source').equals('local').primaryKeys())
  const own: Array<{ event: GoogleEvent; blockId: string }> = []
  const others: GoogleEvent[] = []
  for (const e of events) {
    const mark = markOf(e)
    if (mark && known.has(mark)) own.push({ event: e, blockId: mark })
    else others.push(e)
  }
  const ownSpans = eventsToIncoming(
    own.map((o) => o.event),
    untitled,
  ).map((x) => ({ ...x, blockId: own.find((o) => o.event.id === x.externalId)?.blockId as string }))
  const mine = await repo.applyOwnEvents(ownSpans, from, to, since)
  const theirs = await repo.applyGoogleEvents(eventsToIncoming(others, untitled), from, to)
  return { added: theirs.added, updated: theirs.updated + mine.updated, removed: theirs.removed + mine.removed, pushed }
}
