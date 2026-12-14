/* Every write to the database goes through here, so the rules that span tables
   (one timer at a time, ticking a task stops its timer) hold wherever they are triggered. */
import { dayEnd, toISO } from './dates'
import { db as defaultDb, type PlannerDB } from './db'
import { reconcileEvents, type IncomingEvent } from './google'
import { BACKLOG, movePatches, openTasksOf, rolloverPatches, sortIndexFor, type ListKey } from './logic'
import type { DemoData } from './seed'
import { cleanValue, normalizeLink } from './collections'
import { DEFAULT_SETTINGS, PROJECT_COLORS, type CalendarBlock, type Collection, type CollectionField, type FieldType, type FieldValue, type ISODate, type Item, type Project, type Settings, type Space, type Task, type TimeEntry } from './types'

export const uid = (): string => crypto.randomUUID()

/** The examples carry this prefix in their ids, so they can be told from the user's own things and taken out again. */
export const isDemo = (x: { id: string }): boolean => x.id.startsWith('demo-')

/** Changed here after it was last written to Google. */
export const isDirty = (b: CalendarBlock): boolean => (b.modifiedAt ?? 0) > (b.pushedAt ?? 0)

/** Timer runs shorter than this are a slip of the finger and are not kept. */
export const MIN_ENTRY_MS = 1000

export interface NewTask {
  title: string
  plannedFor: ISODate | null
  space: Space
  projectId?: string | null
  estimateMin?: number | null
  color?: string | null
  note?: string
  at?: 'top' | 'bottom'
}

export type NewBlock = Pick<CalendarBlock, 'title' | 'start' | 'end' | 'type'> & Partial<Pick<CalendarBlock, 'taskId' | 'space' | 'color'>>

/** Everything except pasted images and attached files, as written to and read from a backup file. */
export interface Backup {
  app: 'dayplanner'
  version: 1
  exportedAt: number
  projects: Project[]
  tasks: Task[]
  timeEntries: TimeEntry[]
  blocks: CalendarBlock[]
  settings: Settings
  /** Missing in backups written before collections existed. */
  collections?: Collection[]
  items?: Item[]
}

export function makeRepo(db: PlannerDB) {
  /** Ends the running entry, if any. Call inside a transaction on timeEntries. */
  /** Notes the Google events of blocks about to be deleted, so the next sync deletes them there too. */
  async function forgetAtGoogle(blocks: CalendarBlock[]): Promise<void> {
    const ids = blocks.map((b) => b.externalId).filter((x): x is string => !!x)
    if (ids.length === 0) return
    const row = await db.settings.get('settings')
    const googleDeleted = [...new Set([...(row?.googleDeleted ?? []), ...ids])]
    if (row) await db.settings.update('settings', { googleDeleted })
    else await db.settings.add({ id: 'settings', ...DEFAULT_SETTINGS, googleDeleted })
  }

  async function stopRunning(now: number, onlyTaskId?: string): Promise<void> {
    const running = await db.timeEntries.filter((e) => e.end === null).toArray()
    for (const e of running) {
      if (onlyTaskId && e.taskId !== onlyTaskId) continue
      if (now - e.start < MIN_ENTRY_MS) await db.timeEntries.delete(e.id)
      else await db.timeEntries.update(e.id, { end: now })
    }
  }

  async function moveTask(id: string, key: ListKey, index: number): Promise<void> {
    await db.transaction('rw', db.tasks, async () => {
      for (const { id: taskId, ...patch } of movePatches(await db.tasks.toArray(), id, key, index)) {
        await db.tasks.update(taskId, patch)
      }
    })
  }

  return {
    /* ----- projects ----- */

    async createProject(input: { title: string; space: Space; description?: string; color?: string }, now = Date.now()): Promise<string | null> {
      const title = input.title.trim()
      if (!title) return null
      const count = await db.projects.count()
      const project: Project = {
        id: uid(),
        title,
        description: input.description?.trim() ?? '',
        color: input.color ?? PROJECT_COLORS[count % PROJECT_COLORS.length],
        status: 'active',
        space: input.space,
        createdAt: now,
        doneAt: null,
      }
      await db.projects.add(project)
      return project.id
    },

    /** Changes a project. Moving it to the other space takes its tasks along. */
    async updateProject(id: string, patch: Partial<Omit<Project, 'id' | 'createdAt' | 'doneAt'>>, now = Date.now()): Promise<void> {
      await db.transaction('rw', db.projects, db.tasks, async () => {
        const project = await db.projects.get(id)
        if (!project) return
        const next: Partial<Project> = { ...patch }
        if (patch.status && patch.status !== project.status) next.doneAt = patch.status === 'done' ? now : null
        await db.projects.update(id, next)
        if (patch.space && patch.space !== project.space) await db.tasks.where('projectId').equals(id).modify({ space: patch.space })
      })
    },

    /** Deletes a project. Its tasks and their tracked time stay, without a project. */
    async deleteProject(id: string): Promise<void> {
      await db.transaction('rw', db.projects, db.tasks, async () => {
        await db.tasks.where('projectId').equals(id).modify({ projectId: null })
        await db.projects.delete(id)
      })
    },

    /* ----- tasks ----- */

    async addTask(input: NewTask, now = Date.now()): Promise<string | null> {
      const title = input.title.trim()
      if (!title) return null
      const id = uid()
      await db.transaction('rw', db.tasks, async () => {
        const key: ListKey = input.plannedFor ?? BACKLOG
        const task: Task = {
          id,
          projectId: input.projectId ?? null,
          space: input.space,
          title,
          note: input.note ?? '',
          estimateMin: input.estimateMin ?? null,
          color: input.color ?? null,
          status: 'open',
          sortIndex: sortIndexFor(await db.tasks.toArray(), key, input.at ?? 'bottom'),
          plannedFor: input.plannedFor,
          doneAt: null,
          createdAt: now,
        }
        await db.tasks.add(task)
      })
      return id
    },

    async updateTask(id: string, patch: Partial<Pick<Task, 'title' | 'projectId' | 'estimateMin' | 'note' | 'space' | 'color'>>): Promise<void> {
      await db.tasks.update(id, patch)
    },

    /** Says how long a task takes (null: not said). Its time boxes take that length, each from where it starts. */
    async setDuration(id: string, minutes: number | null, now = Date.now()): Promise<void> {
      const estimateMin = minutes !== null && Number.isFinite(minutes) && minutes > 0 ? Math.round(minutes) : null
      await db.transaction('rw', db.tasks, db.blocks, async () => {
        await db.tasks.update(id, { estimateMin })
        if (estimateMin === null) return
        const boxes = await db.blocks.filter((b) => b.taskId === id && b.source === 'local' && b.type === 'planned').toArray()
        // A box never runs past the end of the day it starts on.
        // A box that lives at Google too remembers the change, so the next sync passes the new length on instead of undoing it.
        for (const b of boxes) await db.blocks.update(b.id, { end: Math.min(b.start + estimateMin * 60_000, dayEnd(toISO(new Date(b.start)))), ...(b.externalId ? { modifiedAt: now } : null) })
      })
    },

    /** Ticks or reopens a task. Ticking stops its running timer. */
    async toggleTask(id: string, now = Date.now()): Promise<void> {
      await db.transaction('rw', db.tasks, db.timeEntries, async () => {
        const task = await db.tasks.get(id)
        if (!task) return
        if (task.status === 'done') {
          const all = await db.tasks.toArray()
          await db.tasks.update(id, { status: 'open', doneAt: null, sortIndex: sortIndexFor(all, task.plannedFor ?? BACKLOG, 'bottom') })
          return
        }
        await stopRunning(now, id)
        await db.tasks.update(id, { status: 'done', doneAt: now })
      })
    },

    /** Deletes a task with its tracked time and images. Blocks planned for it go too. */
    async deleteTask(id: string): Promise<void> {
      await db.transaction('rw', [db.tasks, db.timeEntries, db.blocks, db.attachments, db.settings], async () => {
        await db.timeEntries.where('taskId').equals(id).delete()
        await forgetAtGoogle(await db.blocks.where('taskId').equals(id).toArray())
        await db.blocks.where('taskId').equals(id).delete()
        await db.attachments.where('taskId').equals(id).delete()
        await db.tasks.delete(id)
      })
    },

    /** Puts an open task at a position of a day or of the inbox. */
    moveTask,

    /** Drops an open task onto another task of a list, or at the end of the list (`overId: null`).
        Positions are worked out on the whole list, so it is safe to call from a filtered view. */
    async moveTaskOver(id: string, key: ListKey, overId: string | null): Promise<void> {
      const list = openTasksOf(await db.tasks.toArray(), key)
      const index = overId ? list.findIndex((t) => t.id === overId) : -1
      await moveTask(id, key, index === -1 ? list.length : index)
    },

    /** Moves a task to the end of a day or of the inbox. */
    async sendTask(id: string, key: ListKey): Promise<void> {
      await moveTask(id, key, Number.MAX_SAFE_INTEGER)
    },

    /** Carries unfinished tasks of past days over to today. */
    async rollover(today: ISODate): Promise<void> {
      await db.transaction('rw', db.tasks, async () => {
        for (const { id, ...patch } of rolloverPatches(await db.tasks.toArray(), today)) {
          await db.tasks.update(id, patch)
        }
      })
    },

    /* ----- timer ----- */

    /** Starts the timer on a task. Only one runs at a time: any other is stopped first.
        The start timestamp is stored, so the timer survives a reload or a closed tab. */
    async startTimer(taskId: string, now = Date.now()): Promise<void> {
      await db.transaction('rw', db.tasks, db.timeEntries, async () => {
        const task = await db.tasks.get(taskId)
        if (!task || task.status === 'done') return
        const running = await db.timeEntries.filter((e) => e.end === null).first()
        if (running?.taskId === taskId) return
        await stopRunning(now)
        await db.timeEntries.add({ id: uid(), taskId, start: now, end: null })
      })
    },

    async stopTimer(now = Date.now()): Promise<void> {
      await db.transaction('rw', db.timeEntries, () => stopRunning(now))
    },

    /** Starts the task's timer, or stops it if it is the one running. */
    async toggleTimer(taskId: string, now = Date.now()): Promise<void> {
      const running = await db.timeEntries.filter((e) => e.end === null).first()
      if (running?.taskId === taskId) await this.stopTimer(now)
      else await this.startTimer(taskId, now)
    },

    async deleteEntry(id: string): Promise<void> {
      await db.timeEntries.delete(id)
    },

    /* ----- calendar blocks ----- */

    async addBlock(block: NewBlock): Promise<string | null> {
      if (block.end <= block.start) return null
      const id = uid()
      await db.blocks.add({ taskId: null, space: null, ...block, id, source: 'local', externalId: null })
      return id
    },

    /** Changes a block. When the only time box of a task gets a new length, that is the task's duration from then on. */
    async updateBlock(id: string, patch: Partial<Pick<CalendarBlock, 'title' | 'start' | 'end' | 'type' | 'taskId' | 'space' | 'color'>>, now = Date.now()): Promise<void> {
      await db.transaction('rw', db.blocks, db.tasks, async () => {
        const old = await db.blocks.get(id)
        if (!old) return
        // A block that lives at Google too remembers the change, so the next sync passes it on.
        const atGoogle = old.externalId && (patch.title !== undefined || patch.start !== undefined || patch.end !== undefined)
        await db.blocks.update(id, atGoogle ? { ...patch, modifiedAt: now } : patch)
        const block = { ...old, ...patch }
        if (!block.taskId || block.type !== 'planned' || block.source !== 'local') return
        const length = Math.round((block.end - block.start) / 60_000)
        if (length <= 0 || length === Math.round((old.end - old.start) / 60_000)) return
        const boxes = await db.blocks.filter((b) => b.taskId === block.taskId && b.source === 'local').count()
        if (boxes === 1) await db.tasks.update(block.taskId, { estimateMin: length })
      })
    },

    async deleteBlock(id: string): Promise<void> {
      await db.transaction('rw', db.blocks, db.settings, async () => {
        const block = await db.blocks.get(id)
        if (block) await forgetAtGoogle([block])
        await db.blocks.delete(id)
      })
    },

    /* ----- images ----- */

    async addAttachment(taskId: string, blob: Blob, now = Date.now()): Promise<void> {
      await db.attachments.add({ id: uid(), taskId, blob, createdAt: now })
    },

    /* ----- collections ----- */

    async createCollection(input: { name: string; space: Space | null; color?: string; fields?: Array<Pick<CollectionField, 'name' | 'type'>> }, now = Date.now()): Promise<string | null> {
      const name = input.name.trim()
      if (!name) return null
      const id = uid()
      await db.transaction('rw', db.collections, async () => {
        const all = await db.collections.toArray()
        await db.collections.add({
          id,
          name,
          color: input.color ?? PROJECT_COLORS[(all.length + 3) % PROJECT_COLORS.length],
          space: input.space,
          fields: (input.fields ?? []).filter((f) => f.name.trim()).map((f) => ({ id: uid(), name: f.name.trim(), type: f.type })),
          view: 'table',
          sortIndex: all.reduce((max, c) => Math.max(max, c.sortIndex), 0) + 1,
          createdAt: now,
        })
      })
      return id
    },

    async updateCollection(id: string, patch: Partial<Pick<Collection, 'name' | 'color' | 'space' | 'view'>>): Promise<void> {
      if (patch.name !== undefined && !patch.name.trim()) return
      await db.collections.update(id, patch.name === undefined ? patch : { ...patch, name: patch.name.trim() })
    },

    /** Removes a collection with its entries and their files. */
    async deleteCollection(id: string): Promise<void> {
      await db.transaction('rw', db.collections, db.items, db.files, async () => {
        const itemIds = await db.items.where('collectionId').equals(id).primaryKeys()
        await db.files.where('itemId').anyOf(itemIds).delete()
        await db.items.bulkDelete(itemIds)
        await db.collections.delete(id)
      })
    },

    async addField(collectionId: string, name: string, type: FieldType): Promise<string | null> {
      const title = name.trim()
      if (!title) return null
      const id = uid()
      await db.transaction('rw', db.collections, async () => {
        const c = await db.collections.get(collectionId)
        if (c) await db.collections.update(collectionId, { fields: [...c.fields, { id, name: title, type }] })
      })
      return id
    },

    /** Renames a column or changes its type. Values that do not fit the new type are dropped. */
    async updateField(collectionId: string, fieldId: string, patch: Partial<Pick<CollectionField, 'name' | 'type'>>): Promise<void> {
      await db.transaction('rw', db.collections, db.items, async () => {
        const c = await db.collections.get(collectionId)
        const field = c?.fields.find((f) => f.id === fieldId)
        if (!c || !field) return
        const name = patch.name?.trim() || field.name
        const type = patch.type ?? field.type
        await db.collections.update(collectionId, { fields: c.fields.map((f) => (f.id === fieldId ? { ...f, name, type } : f)) })
        if (type === field.type) return
        await db.items
          .where('collectionId')
          .equals(collectionId)
          .modify((item) => {
            const value = cleanValue(type, item.values[fieldId])
            if (value === null) delete item.values[fieldId]
            else item.values[fieldId] = value
          })
      })
    },

    async removeField(collectionId: string, fieldId: string): Promise<void> {
      await db.transaction('rw', db.collections, db.items, async () => {
        const c = await db.collections.get(collectionId)
        if (!c) return
        await db.collections.update(collectionId, { fields: c.fields.filter((f) => f.id !== fieldId) })
        await db.items
          .where('collectionId')
          .equals(collectionId)
          .modify((item) => {
            delete item.values[fieldId]
          })
      })
    },

    async addItem(collectionId: string, title: string, extra: Partial<Pick<Item, 'note' | 'link' | 'values'>> = {}, now = Date.now()): Promise<string | null> {
      const name = title.trim()
      if (!name) return null
      const id = uid()
      await db.transaction('rw', db.collections, db.items, async () => {
        if (!(await db.collections.get(collectionId))) return
        const siblings = await db.items.where('collectionId').equals(collectionId).toArray()
        await db.items.add({
          id,
          collectionId,
          title: name,
          note: extra.note ?? '',
          link: normalizeLink(extra.link ?? ''),
          values: extra.values ?? {},
          sortIndex: siblings.reduce((max, i) => Math.max(max, i.sortIndex), 0) + 1,
          createdAt: now,
        })
      })
      return (await db.items.get(id)) ? id : null
    },

    async updateItem(id: string, patch: Partial<Pick<Item, 'title' | 'note' | 'link'>>): Promise<void> {
      const next = { ...patch }
      if (next.title !== undefined) {
        next.title = next.title.trim()
        if (!next.title) delete next.title
      }
      if (next.link !== undefined) next.link = normalizeLink(next.link)
      await db.items.update(id, next)
    },

    /** Sets one value of an entry; an empty value removes it. */
    async setItemValue(id: string, fieldId: string, raw: FieldValue | null): Promise<void> {
      await db.transaction('rw', db.collections, db.items, async () => {
        const item = await db.items.get(id)
        const field = item && (await db.collections.get(item.collectionId))?.fields.find((f) => f.id === fieldId)
        if (!item || !field) return
        const values = { ...item.values }
        const value = cleanValue(field.type, raw)
        if (value === null) delete values[fieldId]
        else values[fieldId] = value
        await db.items.update(id, { values })
      })
    },

    async deleteItem(id: string): Promise<void> {
      await db.transaction('rw', db.items, db.files, async () => {
        await db.files.where('itemId').equals(id).delete()
        await db.items.delete(id)
      })
    },

    async addFile(itemId: string, blob: Blob, name: string, now = Date.now()): Promise<string> {
      const id = uid()
      await db.files.add({ id, itemId, name: name.trim() || 'Datei', blob, createdAt: now })
      return id
    },

    async deleteFile(id: string): Promise<void> {
      await db.files.delete(id)
    },

    /* ----- Google Calendar ----- */

    /** Makes the Google blocks between two instants equal to what Google returned for that span:
        new events are added, changed ones updated, vanished ones removed. Local blocks are untouched. */
    async applyGoogleEvents(incoming: IncomingEvent[], from: number, to: number, now = Date.now()): Promise<{ added: number; updated: number; removed: number }> {
      return db.transaction('rw', db.blocks, db.settings, async () => {
        const existing = await db.blocks.where('source').equals('google').toArray()
        const row = await db.settings.get('settings')
        const colors = row?.googleColors ?? {}
        const result = reconcileEvents(existing, incoming, from, to)
        // A change made here that Google has not heard of yet is not overwritten; the next sync passes it on.
        const dirty = new Set(existing.filter(isDirty).map((b) => b.id))
        const add = result.add
        const update = result.update.filter((u) => !dirty.has(u.id))
        const remove = result.remove.filter((id) => !dirty.has(id))
        // A colour picked here is not Google's to change: updates touch title and time only, new events take the colour of their title.
        for (const e of add) await db.blocks.add({ id: uid(), taskId: null, title: e.title, start: e.start, end: e.end, type: 'external', space: null, source: 'google', externalId: e.externalId, color: colors[e.title] ?? null })
        for (const { id, ...patch } of update) await db.blocks.update(id, patch)
        await db.blocks.bulkDelete(remove)
        if (row) await db.settings.update('settings', { googleSyncedAt: now })
        else await db.settings.add({ id: 'settings', ...DEFAULT_SETTINGS, googleSyncedAt: now })
        return { added: add.length, updated: update.length, removed: remove.length }
      })
    },

    /** What the next sync has to tell Google: events deleted here, dayplanner blocks from `from` on
        that Google has never seen, and blocks changed here since they were last written. */
    async googlePending(from: number): Promise<{ deleted: string[]; insert: CalendarBlock[]; patch: CalendarBlock[] }> {
      const row = await db.settings.get('settings')
      const blocks = await db.blocks.toArray()
      return {
        deleted: row?.googleDeleted ?? [],
        // The examples are for looking around; they do not belong in a real calendar.
        insert: blocks.filter((b) => b.source === 'local' && !b.externalId && !isDemo(b) && b.end > from && b.end > b.start),
        patch: blocks.filter((b) => b.externalId && isDirty(b)),
      }
    },

    /** Records that a block was written to Google as the event `externalId`. */
    async markPushed(id: string, externalId: string, at: number): Promise<void> {
      await db.blocks.update(id, { externalId, pushedAt: at })
    },

    /** Forgets deletions that Google has now been told of. */
    async clearGoogleDeleted(ids: string[]): Promise<void> {
      if (ids.length === 0) return
      await db.transaction('rw', db.settings, async () => {
        const row = await db.settings.get('settings')
        if (row) await db.settings.update('settings', { googleDeleted: (row.googleDeleted ?? []).filter((x) => !ids.includes(x)) })
      })
    },

    /** Brings dayplanner's own blocks in line with their events at Google, between two instants:
        a block moved or renamed in Google follows, one deleted in Google goes here too.
        Blocks changed here since `since` keep their change for the next sync. */
    async applyOwnEvents(own: Array<{ blockId: string; externalId: string; title: string; start: number; end: number }>, from: number, to: number, since: number): Promise<{ updated: number; removed: number }> {
      return db.transaction('rw', db.blocks, async () => {
        const seen = new Set<string>()
        let updated = 0
        for (const e of own) {
          seen.add(e.blockId)
          const b = await db.blocks.get(e.blockId)
          if (!b || (b.modifiedAt ?? 0) > since) continue
          if (b.externalId !== e.externalId || b.title !== e.title || b.start !== e.start || b.end !== e.end) {
            await db.blocks.update(b.id, { externalId: e.externalId, title: e.title, start: e.start, end: e.end, pushedAt: since })
            updated++
          }
        }
        const gone = await db.blocks
          .filter((b) => b.source === 'local' && !!b.externalId && !seen.has(b.id) && b.end > from && b.start < to && (b.modifiedAt ?? 0) <= since)
          .primaryKeys()
        await db.blocks.bulkDelete(gone)
        return { updated, removed: gone.length }
      })
    },

    /** Gives a Google event a colour of its own; null takes it away. With sameTitle every Google event
        of that title gets it, and so do the ones a later sync brings. */
    async colorGoogleEvent(id: string, color: string | null, sameTitle: boolean): Promise<void> {
      await db.transaction('rw', db.blocks, db.settings, async () => {
        const block = await db.blocks.get(id)
        if (!block || block.source !== 'google') return
        if (!sameTitle) {
          await db.blocks.update(id, { color })
          return
        }
        await db.blocks
          .where('source')
          .equals('google')
          .filter((b) => b.title === block.title)
          .modify({ color })
        const row = await db.settings.get('settings')
        const googleColors = { ...(row?.googleColors ?? {}) }
        if (color) googleColors[block.title] = color
        else delete googleColors[block.title]
        if (row) await db.settings.update('settings', { googleColors })
        else await db.settings.add({ id: 'settings', ...DEFAULT_SETTINGS, googleColors })
      })
    },

    /** Removes everything that came from Google and forgets the last sync. The colours by title stay for a later reconnect. */
    async disconnectGoogle(): Promise<void> {
      await db.transaction('rw', db.blocks, db.settings, async () => {
        await db.blocks.where('source').equals('google').delete()
        await db.settings.update('settings', { googleSyncedAt: null, googleDeleted: [] })
      })
    },

    /* ----- settings and backup ----- */

    async updateSettings(patch: Partial<Settings>): Promise<void> {
      await db.transaction('rw', db.settings, async () => {
        const row = await db.settings.get('settings')
        if (row) await db.settings.update('settings', patch)
        else await db.settings.add({ id: 'settings', ...DEFAULT_SETTINGS, ...patch })
      })
    },

    async exportBackup(now = Date.now()): Promise<Backup> {
      const row = await db.settings.get('settings')
      const { id: _id, ...settings } = row ?? { id: 'settings', ...DEFAULT_SETTINGS }
      return {
        app: 'dayplanner',
        version: 1,
        exportedAt: now,
        projects: await db.projects.toArray(),
        tasks: await db.tasks.toArray(),
        timeEntries: await db.timeEntries.toArray(),
        blocks: await db.blocks.toArray(),
        settings: { ...DEFAULT_SETTINGS, ...settings },
        collections: await db.collections.toArray(),
        items: await db.items.toArray(),
      }
    },

    /** Replaces all data with a backup. Returns false, changing nothing, if the file is not one. */
    async importBackup(raw: unknown): Promise<boolean> {
      const b = raw as Partial<Backup> | null
      if (!b || b.app !== 'dayplanner' || b.version !== 1 || !Array.isArray(b.tasks) || !Array.isArray(b.projects)) return false
      await db.transaction('rw', db.tables, async () => {
        await Promise.all(db.tables.map((table) => table.clear()))
        await db.collections.bulkAdd(b.collections ?? [])
        await db.items.bulkAdd(b.items ?? [])
        await db.projects.bulkAdd(b.projects as Project[])
        await db.tasks.bulkAdd(b.tasks as Task[])
        await db.timeEntries.bulkAdd(b.timeEntries ?? [])
        await db.blocks.bulkAdd(b.blocks ?? [])
        await db.settings.add({ id: 'settings', ...DEFAULT_SETTINGS, ...b.settings })
      })
      return true
    },

    /** Adds the example data next to whatever is there; nothing of the user's own is touched.
        Does nothing, and returns false, while examples are already loaded. */
    async loadDemo(data: DemoData): Promise<boolean> {
      return db.transaction('rw', [db.projects, db.tasks, db.timeEntries, db.blocks, db.collections, db.items], async () => {
        if ((await db.tasks.filter(isDemo).count()) > 0 || (await db.projects.filter(isDemo).count()) > 0) return false
        // Collections the user already made stay; the examples come only into an empty shelf.
        if ((await db.collections.count()) === 0) {
          await db.collections.bulkPut(data.collections)
          await db.items.bulkPut(data.items)
        }
        // Put, not add: a leftover of earlier examples, such as an appointment, is simply renewed.
        await db.projects.bulkPut(data.projects)
        await db.tasks.bulkPut(data.tasks)
        await db.timeEntries.bulkPut(data.timeEntries)
        await db.blocks.bulkPut(data.blocks)
        return true
      })
    },

    /** Takes the example data out again and leaves the user's own things: a task of their own in an
        example project stays, without the project. What hangs on an example goes with it. */
    async removeDemo(): Promise<void> {
      await db.transaction('rw', db.tables, async () => {
        const taskIds = await db.tasks.filter(isDemo).primaryKeys()
        const projectIds = await db.projects.filter(isDemo).primaryKeys()
        const collectionIds = await db.collections.filter(isDemo).primaryKeys()
        const blocks = await db.blocks.filter((b) => isDemo(b) || (!!b.taskId && taskIds.includes(b.taskId))).toArray()
        await forgetAtGoogle(blocks)
        await db.blocks.bulkDelete(blocks.map((b) => b.id))
        await db.timeEntries.filter((e) => isDemo(e) || taskIds.includes(e.taskId)).delete()
        await db.attachments.where('taskId').anyOf(taskIds).delete()
        await db.tasks.bulkDelete(taskIds)
        await db.tasks.where('projectId').anyOf(projectIds).modify({ projectId: null })
        await db.projects.bulkDelete(projectIds)
        const itemIds = await db.items.filter((i) => isDemo(i) || collectionIds.includes(i.collectionId)).primaryKeys()
        await db.files.where('itemId').anyOf(itemIds).delete()
        await db.items.bulkDelete(itemIds)
        await db.collections.bulkDelete(collectionIds)
      })
    },

    /** Removes every project, task, time entry, block, image, collection and file. The settings stay. */
    async clearAll(): Promise<void> {
      await db.transaction('rw', db.tables, async () => {
        await Promise.all(db.tables.filter((table) => table.name !== 'settings').map((table) => table.clear()))
        await db.settings.update('settings', { googleSyncedAt: null })
      })
    },
  }
}

export const repo = makeRepo(defaultDb)
