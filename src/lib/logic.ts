/* Pure rules and derived values over plain arrays. Nothing here touches the database or
   the clock: callers pass the rows and `now`, so every rule can be tested directly. */
import { addDays, dayEnd, dayStart, minutesOfDay, toISO } from './dates'
import type { CalendarBlock, ISODate, Project, Space, Task, TimeEntry } from './types'

export const BACKLOG = 'backlog'
/** A list a task lives in: a day, or the inbox of tasks without a day. */
export type ListKey = ISODate | typeof BACKLOG
export const listKey = (t: Task): ListKey => t.plannedFor ?? BACKLOG
export const dateOfKey = (k: ListKey): ISODate | null => (k === BACKLOG ? null : k)

/** Keeps what belongs to the space on screen. Things without a space show in both. */
export const inSpace =
  (space: Space | 'all') =>
  (x: { space: Space | null }): boolean =>
    space === 'all' || x.space === null || x.space === space

/* ---------- task lists ---------- */

export function openTasksOf(tasks: Task[], key: ListKey): Task[] {
  return tasks.filter((t) => t.status === 'open' && listKey(t) === key).sort((a, b) => a.sortIndex - b.sortIndex)
}

/** Finished tasks of a list, in the order they were finished. */
export function doneTasksOf(tasks: Task[], key: ListKey): Task[] {
  return tasks.filter((t) => t.status === 'done' && listKey(t) === key).sort((a, b) => (a.doneAt ?? 0) - (b.doneAt ?? 0))
}

/** Sort index that puts a new task above or below everything open in a list. */
export function sortIndexFor(tasks: Task[], key: ListKey, at: 'top' | 'bottom'): number {
  const open = openTasksOf(tasks, key)
  if (open.length === 0) return 0
  return at === 'top' ? open[0].sortIndex - 1 : open[open.length - 1].sortIndex + 1
}

export type TaskPatch = { id: string } & Partial<Omit<Task, 'id'>>

/** Rows to change so an open task sits at `index` of a list (a day or the backlog). */
export function movePatches(tasks: Task[], id: string, key: ListKey, index: number): TaskPatch[] {
  const task = tasks.find((t) => t.id === id)
  if (!task) return []
  const list = openTasksOf(tasks, key).filter((t) => t.id !== id)
  list.splice(Math.max(0, Math.min(index, list.length)), 0, task)
  const patches: TaskPatch[] = []
  list.forEach((t, i) => {
    if (t.id === id) {
      const plannedFor = dateOfKey(key)
      if (t.sortIndex !== i || t.plannedFor !== plannedFor) patches.push({ id, sortIndex: i, plannedFor })
    } else if (t.sortIndex !== i) {
      patches.push({ id: t.id, sortIndex: i })
    }
  })
  return patches
}

/** Unfinished tasks from past days move to the top of today, oldest day first. */
export function rolloverPatches(tasks: Task[], today: ISODate): TaskPatch[] {
  const stale = tasks
    .filter((t) => t.status === 'open' && t.plannedFor !== null && t.plannedFor < today)
    .sort((a, b) => (a.plannedFor as string).localeCompare(b.plannedFor as string) || a.sortIndex - b.sortIndex)
  if (stale.length === 0) return []
  const patches: TaskPatch[] = []
  ;[...stale, ...openTasksOf(tasks, today)].forEach((t, i) => {
    if (t.plannedFor !== today) patches.push({ id: t.id, sortIndex: i, plannedFor: today })
    else if (t.sortIndex !== i) patches.push({ id: t.id, sortIndex: i })
  })
  return patches
}

/** Reads a trailing duration ("45m", "1,5h", "90 min"), "#project" and "@privat" / "@arbeit" out of a quick-add line. */
export function parseQuickAdd(text: string, projects: Project[]): { title: string; estimateMin: number | null; projectId: string | null; space: Space | null } {
  let rest = text.trim()
  let estimateMin: number | null = null
  let projectId: string | null = null
  let space: Space | null = null
  for (let i = 0; i < 3; i++) {
    const at = /(?:^|\s)@(privat|private|arbeit|work)$/i.exec(rest)
    if (at && space === null) {
      space = at[1].toLowerCase().startsWith('p') ? 'private' : 'work'
      rest = rest.slice(0, at.index).trim()
      continue
    }
    const dur = /(?:^|\s)(\d+(?:[.,]\d+)?)\s?(h|std|m|min)$/i.exec(rest)
    if (dur && estimateMin === null) {
      const n = Number(dur[1].replace(',', '.'))
      const unit = dur[2].toLowerCase()
      estimateMin = Math.round(unit === 'h' || unit === 'std' ? n * 60 : n)
      rest = rest.slice(0, dur.index).trim()
      continue
    }
    const tag = /(?:^|\s)#(\S+)$/.exec(rest)
    if (tag && projectId === null) {
      const q = tag[1].toLowerCase()
      const project = projects.find((m) => m.title.toLowerCase().replace(/\s+/g, '').startsWith(q))
      if (project) {
        projectId = project.id
        rest = rest.slice(0, tag.index).trim()
        continue
      }
    }
    break
  }
  return { title: rest, estimateMin, projectId, space }
}

/** The one task the focus screen shows: the task with the running timer, else the task the
    keyboard cursor is on, else the first open task of today. */
export function pickFocusTask(tasks: Task[], entries: TimeEntry[], today: ISODate, selectedId: string | null): Task | undefined {
  const running = entries.find((e) => e.end === null)
  const byId = (id: string | null | undefined) => (id ? tasks.find((t) => t.id === id && t.status === 'open') : undefined)
  return byId(running?.taskId) ?? byId(selectedId) ?? openTasksOf(tasks, today)[0]
}

/* ---------- tracked time ---------- */

export const runningEntry = (entries: TimeEntry[]): TimeEntry | undefined => entries.find((e) => e.end === null)

export const entryMs = (e: TimeEntry, now: number): number => Math.max(0, (e.end ?? now) - e.start)

/** Tracked time per task id, including the entry that is running. */
export function trackedByTask(entries: TimeEntry[], now: number): Map<string, number> {
  const out = new Map<string, number>()
  for (const e of entries) out.set(e.taskId, (out.get(e.taskId) ?? 0) + entryMs(e, now))
  return out
}

/** The part of an entry that falls between two instants. */
export function overlapMs(e: TimeEntry, from: number, to: number, now: number): number {
  return Math.max(0, Math.min(e.end ?? now, to) - Math.max(e.start, from))
}

export interface TimeSplit {
  /** All tracked time in the range. */
  total: number
  /** The part tracked on tasks that belong to a project. */
  project: number
  byProject: Map<string, number>
}

/** Tracked time between two instants, in total and per project. */
export function timeSplit(entries: TimeEntry[], tasks: Task[], from: number, to: number, now: number): TimeSplit {
  const projectOf = new Map(tasks.map((t) => [t.id, t.projectId]))
  const split: TimeSplit = { total: 0, project: 0, byProject: new Map() }
  for (const e of entries) {
    const ms = overlapMs(e, from, to, now)
    if (ms <= 0) continue
    split.total += ms
    const projectId = projectOf.get(e.taskId)
    if (!projectId) continue
    split.project += ms
    split.byProject.set(projectId, (split.byProject.get(projectId) ?? 0) + ms)
  }
  return split
}

/** Tracked time per calendar day. An entry that crosses midnight counts on both days. */
export function msByDay(entries: TimeEntry[], now: number): Map<ISODate, number> {
  const out = new Map<ISODate, number>()
  for (const e of entries) {
    const end = e.end ?? now
    if (end <= e.start) continue
    for (let day = toISO(new Date(e.start)); dayStart(day) < end; day = addDays(day, 1)) {
      const ms = overlapMs(e, dayStart(day), dayEnd(day), now)
      if (ms > 0) out.set(day, (out.get(day) ?? 0) + ms)
    }
  }
  return out
}

export const daySplit = (entries: TimeEntry[], tasks: Task[], day: ISODate, now: number): TimeSplit =>
  timeSplit(entries, tasks, dayStart(day), dayEnd(day), now)

/* ---------- timeline ---------- */

export interface Placed<T> {
  item: T
  startMin: number
  endMin: number
  col: number
  cols: number
}

/** The part of a time span that lies on a day, in minutes after midnight; null if none. */
export function clipToDay(start: number, end: number, day: ISODate): { startMin: number; endMin: number } | null {
  const from = dayStart(day)
  const to = dayEnd(day)
  if (end <= from || start >= to) return null
  const startMin = start <= from ? 0 : minutesOfDay(start)
  const endMin = end >= to ? 1440 : minutesOfDay(end)
  return endMin > startMin ? { startMin, endMin } : null
}

/** Side-by-side columns for spans that overlap in time. */
export function layoutSpans<T>(items: Array<{ item: T; startMin: number; endMin: number }>): Placed<T>[] {
  const sorted = [...items].sort((a, b) => a.startMin - b.startMin || b.endMin - a.endMin)
  const out: Placed<T>[] = []
  let cluster: Placed<T>[] = []
  let colEnds: number[] = []
  let clusterEnd = -1
  const flush = () => {
    for (const p of cluster) p.cols = colEnds.length
    cluster = []
    colEnds = []
    clusterEnd = -1
  }
  for (const it of sorted) {
    if (cluster.length > 0 && it.startMin >= clusterEnd) flush()
    let col = colEnds.findIndex((end) => end <= it.startMin)
    if (col === -1) {
      col = colEnds.length
      colEnds.push(it.endMin)
    } else {
      colEnds[col] = it.endMin
    }
    const placed: Placed<T> = { ...it, col, cols: 1 }
    cluster.push(placed)
    out.push(placed)
    clusterEnd = Math.max(clusterEnd, it.endMin)
  }
  flush()
  return out
}

export function blocksOfDay(blocks: CalendarBlock[], day: ISODate): Placed<CalendarBlock>[] {
  const spans = []
  for (const b of blocks) {
    const c = clipToDay(b.start, b.end, day)
    if (c) spans.push({ item: b, ...c })
  }
  return layoutSpans(spans)
}

/* ---------- timeboxing ---------- */

export interface Slot {
  taskId: string
  startMin: number
  endMin: number
}

const DEFAULT_BOX_MIN = 30

/** Gives the open tasks of a day a time, in list order, in the gaps the day still has.
    A task that already has a block that day keeps it; one that fits nowhere before `toMin` is left out. */
export function autoPlan(tasks: Task[], blocks: CalendarBlock[], day: ISODate, fromMin: number, toMin: number): Slot[] {
  const busy: Array<{ startMin: number; endMin: number }> = []
  const boxed = new Set<string>()
  for (const b of blocks) {
    const c = clipToDay(b.start, b.end, day)
    if (!c) continue
    busy.push(c)
    if (b.taskId) boxed.add(b.taskId)
  }
  busy.sort((a, b) => a.startMin - b.startMin)
  const out: Slot[] = []
  for (const t of openTasksOf(tasks, day)) {
    if (boxed.has(t.id)) continue
    const length = t.estimateMin ?? DEFAULT_BOX_MIN
    let start = Math.ceil(fromMin / 15) * 15
    for (const b of busy) {
      if (b.endMin <= start) continue
      if (b.startMin >= start + length) break
      start = Math.ceil(b.endMin / 15) * 15
    }
    if (start + length > toMin) continue
    const slot = { taskId: t.id, startMin: start, endMin: start + length }
    out.push(slot)
    busy.push(slot)
    busy.sort((a, b) => a.startMin - b.startMin)
  }
  return out
}

/* ---------- colours ---------- */

/** The colour a task shows: its own, otherwise the one of its project. */
export function taskColor(task: Pick<Task, 'color' | 'projectId'> | undefined, projectById: Map<string, Project>): string | undefined {
  if (!task) return undefined
  return task.color || (task.projectId ? projectById.get(task.projectId)?.color : undefined)
}

/** The colour a block shows: the one of its task, and without a task its own. Undefined: the default look. */
export function blockColor(block: Pick<CalendarBlock, 'color'>, task: Pick<Task, 'color' | 'projectId'> | undefined, projectById: Map<string, Project>): string | undefined {
  return task ? taskColor(task, projectById) : block.color || undefined
}

/* ---------- placing one task on the timeline ---------- */

type Span = { startMin: number; endMin: number }

const busyOn = (blocks: CalendarBlock[], day: ISODate, ignoreId?: string): Span[] => {
  const busy: Span[] = []
  for (const b of blocks) {
    if (b.id === ignoreId) continue
    const c = clipToDay(b.start, b.end, day)
    if (c) busy.push(c)
  }
  return busy.sort((a, b) => a.startMin - b.startMin)
}

/** The first start at or after `from` where `length` minutes are free, or null when the day is over before that. */
const gapAfter = (busy: Span[], from: number, length: number, until: number): number | null => {
  let start = Math.ceil(from / 15) * 15
  for (const b of busy) {
    if (b.endMin <= start) continue
    if (b.startMin >= start + length) break
    start = Math.ceil(b.endMin / 15) * 15
  }
  return start + length <= until ? start : null
}

/** The last start at or before `from` where `length` minutes are free, or null when there is none. */
const gapBefore = (busy: Span[], from: number, length: number): number | null => {
  let start = Math.floor(from / 15) * 15
  for (const b of [...busy].reverse()) {
    if (b.startMin >= start + length) continue
    if (b.endMin <= start) break
    start = Math.floor((b.startMin - length) / 15) * 15
  }
  return start >= 0 ? start : null
}

/** Where a task of `length` minutes lands when it is let go at `wantMin`: right there if that time is free,
    otherwise in the nearest gap before or after. On a day without such a gap it stays where it was dropped. */
export function freeSlot(blocks: CalendarBlock[], day: ISODate, wantMin: number, length: number, ignoreId?: string): Span {
  const want = Math.max(0, Math.min(Math.round(wantMin / 15) * 15, 1440 - length))
  const busy = busyOn(blocks, day, ignoreId)
  const after = gapAfter(busy, want, length, 1440)
  const before = gapBefore(busy, want, length)
  const start = after === null ? (before ?? want) : before === null || after - want <= want - before ? after : before
  return { startMin: start, endMin: start + length }
}

/** The next free time for a task: on the first of `days` that still has `length` minutes free between
    `from(day)` and `toMin`. Null when none of the days has room. */
export function nextFreeSlot(blocks: CalendarBlock[], days: ISODate[], length: number, from: (day: ISODate) => number, toMin: number, ignoreId?: string): (Span & { day: ISODate }) | null {
  for (const day of days) {
    const start = gapAfter(busyOn(blocks, day, ignoreId), from(day), length, toMin)
    if (start !== null) return { day, startMin: start, endMin: start + length }
  }
  return null
}

/* ---------- review ---------- */

export interface DayReview {
  day: ISODate
  /** Tracked time on tasks of each space, in ms. */
  work: number
  private: number
  /** Tasks ticked off on that day. */
  done: Task[]
}

/** What happened on each of the given days: tracked time per space and the tasks finished. */
export function reviewDays(tasks: Task[], entries: TimeEntry[], days: ISODate[], now: number): DayReview[] {
  const spaceOf = new Map(tasks.map((t) => [t.id, t.space]))
  return days.map((day) => {
    const from = dayStart(day)
    const to = dayEnd(day)
    const out: DayReview = { day, work: 0, private: 0, done: [] }
    for (const e of entries) {
      const space = spaceOf.get(e.taskId)
      if (space) out[space] += overlapMs(e, from, to, now)
    }
    out.done = tasks.filter((t) => t.status === 'done' && t.doneAt !== null && t.doneAt >= from && t.doneAt < to).sort((a, b) => (a.doneAt ?? 0) - (b.doneAt ?? 0))
    return out
  })
}

/** Round axis steps for a value in hours: at most four steps above zero, ending at or above `max`. */
export function hourTicks(maxHours: number): number[] {
  const step = [0.25, 0.5, 1, 2, 3, 4, 6, 8, 12].find((s) => s * 4 >= maxHours) ?? 24
  const count = Math.max(1, Math.ceil(maxHours / step))
  return Array.from({ length: count + 1 }, (_, i) => i * step)
}
