import 'fake-indexeddb/auto'
import { beforeEach, describe, expect, it } from 'vitest'
import { PlannerDB, readSettings } from './db'
import { BACKLOG, openTasksOf } from './logic'
import { makeRepo } from './repo'

const MON = '2026-12-14'
const T0 = new Date(2026, 11, 14, 9, 0).getTime()
const MIN = 60_000

let db: PlannerDB
let repo: ReturnType<typeof makeRepo>
let count = 0

beforeEach(async () => {
  db = new PlannerDB(`test-${count++}`)
  repo = makeRepo(db)
})

const add = async (title: string, over: Partial<Parameters<typeof repo.addTask>[0]> = {}) => (await repo.addTask({ title, plannedFor: MON, space: 'work', ...over }))!
const titles = async (key: string) => openTasksOf(await db.tasks.toArray(), key).map((t) => t.title)

describe('projects', () => {
  it('creates projects with a colour each and ignores blank titles', async () => {
    const a = await repo.createProject({ title: ' Umzug ', space: 'private' }, T0)
    const b = await repo.createProject({ title: 'Relaunch', space: 'work' }, T0 + 1)
    expect(await repo.createProject({ title: '  ', space: 'work' })).toBeNull()
    const [m1, m2] = await db.projects.orderBy('createdAt').toArray()
    expect(m1).toMatchObject({ id: a, title: 'Umzug', status: 'active', space: 'private' })
    expect(m2).toMatchObject({ id: b, space: 'work' })
    expect(m1.color).not.toBe(m2.color)
  })

  it('records when a project is done and clears it when reopened', async () => {
    const id = (await repo.createProject({ title: 'M', space: 'work' }))!
    await repo.updateProject(id, { status: 'done' }, T0)
    expect((await db.projects.get(id))!.doneAt).toBe(T0)
    await repo.updateProject(id, { status: 'active' }, T0 + 1)
    expect((await db.projects.get(id))!.doneAt).toBeNull()
  })

  it('keeps tasks and their time when a project is deleted', async () => {
    const m = (await repo.createProject({ title: 'M', space: 'work' }))!
    const t = await add('a', { projectId: m })
    await repo.startTimer(t, T0)
    await repo.stopTimer(T0 + 10 * MIN)
    await repo.deleteProject(m)
    expect(await db.projects.count()).toBe(0)
    expect((await db.tasks.get(t))!.projectId).toBeNull()
    expect(await db.timeEntries.count()).toBe(1)
  })
})

describe('tasks', () => {
  it('adds tasks at the bottom or at the top', async () => {
    await add('a')
    await add('b')
    await add('first', { at: 'top' })
    expect(await titles(MON)).toEqual(['first', 'a', 'b'])
  })

  it('keeps a colour of its own, and gives it up again', async () => {
    const plain = await add('Plain')
    const red = await add('Red', { color: '#c9755f' })
    expect((await db.tasks.get(plain))?.color).toBeNull()
    expect((await db.tasks.get(red))?.color).toBe('#c9755f')
    await repo.updateTask(plain, { color: '#7b8fc0' })
    await repo.updateTask(red, { color: null })
    expect((await db.tasks.get(plain))?.color).toBe('#7b8fc0')
    expect((await db.tasks.get(red))?.color).toBeNull()
  })

  it('sets how long a task takes, and its time box follows', async () => {
    const a = await add('A', { estimateMin: 30 })
    const block = (await repo.addBlock({ taskId: a, title: 'A', start: T0, end: T0 + 30 * MIN, type: 'planned' }))!
    await repo.setDuration(a, 90)
    expect((await db.tasks.get(a))?.estimateMin).toBe(90)
    expect((await db.blocks.get(block))?.end).toBe(T0 + 90 * MIN)
    // Without a duration the box keeps the length it has.
    await repo.setDuration(a, null)
    expect((await db.tasks.get(a))?.estimateMin).toBeNull()
    expect((await db.blocks.get(block))?.end).toBe(T0 + 90 * MIN)
  })

  it('takes the length of its only time box as its duration', async () => {
    const a = await add('A', { estimateMin: 30 })
    const block = (await repo.addBlock({ taskId: a, title: 'A', start: T0, end: T0 + 30 * MIN, type: 'planned' }))!
    // Moved, same length: nothing to learn.
    await repo.updateBlock(block, { start: T0 + 60 * MIN, end: T0 + 90 * MIN })
    expect((await db.tasks.get(a))?.estimateMin).toBe(30)
    // Made longer: that is how long the task takes.
    await repo.updateBlock(block, { end: T0 + 150 * MIN })
    expect((await db.tasks.get(a))?.estimateMin).toBe(90)
    // With a second box the task is split, and one box says nothing about the whole.
    await repo.addBlock({ taskId: a, title: 'A', start: T0 + 300 * MIN, end: T0 + 330 * MIN, type: 'planned' })
    await repo.updateBlock(block, { end: T0 + 120 * MIN })
    expect((await db.tasks.get(a))?.estimateMin).toBe(90)
  })

  it('moves tasks between days and the backlog', async () => {
    const a = await add('a')
    await add('b')
    await repo.moveTask(a, '2026-12-15', 0)
    expect(await titles(MON)).toEqual(['b'])
    expect(await titles('2026-12-15')).toEqual(['a'])
    await repo.sendTask(a, BACKLOG)
    expect(await titles(BACKLOG)).toEqual(['a'])
  })

  it('reopens a ticked task at the end of its day', async () => {
    const a = await add('a')
    await add('b')
    await repo.toggleTask(a, T0)
    expect((await db.tasks.get(a))!).toMatchObject({ status: 'done', doneAt: T0 })
    await repo.toggleTask(a, T0 + 1)
    expect(await titles(MON)).toEqual(['b', 'a'])
  })

  it('carries old open tasks over to today', async () => {
    await add('today')
    await add('old', { plannedFor: '2026-12-10' })
    await repo.rollover(MON)
    expect(await titles(MON)).toEqual(['old', 'today'])
  })

  it('takes the tasks along when a project moves to the other space', async () => {
    const m = (await repo.createProject({ title: 'M', space: 'work' }))!
    const t = await add('a', { projectId: m })
    await repo.updateProject(m, { space: 'private' })
    expect((await db.tasks.get(t))!.space).toBe('private')
  })

  it('drops a task onto another one, counting positions on the whole list', async () => {
    const a = await add('a')
    await add('hidden', { space: 'private' })
    const c = await add('c')
    await repo.moveTaskOver(a, MON, c)
    expect(await titles(MON)).toEqual(['hidden', 'c', 'a'])
    await repo.moveTaskOver(c, '2026-12-15', null)
    expect(await titles('2026-12-15')).toEqual(['c'])
  })

  it('deletes a task with its time, its images and the blocks planned for it', async () => {
    const a = await add('a')
    await repo.startTimer(a, T0)
    await repo.stopTimer(T0 + 5 * MIN)
    const block = (await repo.addBlock({ taskId: a, title: 'a', start: T0, end: T0 + 30 * MIN, type: 'planned' }))!
    await repo.addAttachment(a, new Blob(['x']))
    await repo.deleteTask(a)
    expect(await db.tasks.count()).toBe(0)
    expect(await db.timeEntries.count()).toBe(0)
    expect(await db.attachments.count()).toBe(0)
    expect(await db.blocks.get(block)).toBeUndefined()
  })
})

describe('timer', () => {
  it('stores the start so a running timer survives a reload', async () => {
    const a = await add('a')
    await repo.startTimer(a, T0)
    const reopened = new PlannerDB(db.name)
    const [entry] = await reopened.timeEntries.toArray()
    expect(entry).toMatchObject({ taskId: a, start: T0, end: null })
    reopened.close()
  })

  it('runs one timer at a time: starting another task stops the first', async () => {
    const a = await add('a')
    const b = await add('b')
    await repo.startTimer(a, T0)
    await repo.startTimer(b, T0 + 30 * MIN)
    const entries = await db.timeEntries.orderBy('start').toArray()
    expect(entries).toHaveLength(2)
    expect(entries[0]).toMatchObject({ taskId: a, end: T0 + 30 * MIN })
    expect(entries[1]).toMatchObject({ taskId: b, end: null })
  })

  it('does not restart a timer that is already running on the task', async () => {
    const a = await add('a')
    await repo.startTimer(a, T0)
    await repo.startTimer(a, T0 + 10 * MIN)
    expect(await db.timeEntries.toArray()).toMatchObject([{ start: T0, end: null }])
  })

  it('toggles: starts, then stops the same task', async () => {
    const a = await add('a')
    await repo.toggleTimer(a, T0)
    await repo.toggleTimer(a, T0 + 25 * MIN)
    expect(await db.timeEntries.toArray()).toMatchObject([{ start: T0, end: T0 + 25 * MIN }])
  })

  it('stops the timer of a task when the task is ticked, and leaves other timers alone', async () => {
    const a = await add('a')
    const b = await add('b')
    await repo.startTimer(a, T0)
    await repo.toggleTask(b, T0 + 5 * MIN)
    expect((await db.timeEntries.toArray())[0].end).toBeNull()
    await repo.toggleTask(a, T0 + 20 * MIN)
    expect((await db.timeEntries.toArray())[0].end).toBe(T0 + 20 * MIN)
  })

  it('does not start a timer on a finished task and drops accidental runs', async () => {
    const a = await add('a')
    await repo.startTimer(a, T0)
    await repo.stopTimer(T0 + 300)
    expect(await db.timeEntries.count()).toBe(0)
    await repo.toggleTask(a, T0)
    await repo.startTimer(a, T0 + MIN)
    expect(await db.timeEntries.count()).toBe(0)
  })
})

describe('Google Calendar', () => {
  const span = [T0 - 60 * MIN, T0 + 24 * 60 * MIN] as const
  const ev = (externalId: string, start: number, title = externalId) => ({ externalId, title, start, end: start + 30 * MIN })

  it('adds, updates and removes blocks so they match what Google returned', async () => {
    const first = await repo.applyGoogleEvents([ev('a', T0), ev('b', T0 + 60 * MIN)], ...span, T0)
    expect(first).toEqual({ added: 2, updated: 0, removed: 0 })
    const second = await repo.applyGoogleEvents([ev('a', T0 + 15 * MIN, 'a moved'), ev('c', T0 + 120 * MIN)], ...span, T0 + 1)
    expect(second).toEqual({ added: 1, updated: 1, removed: 1 })
    const blocks = await db.blocks.orderBy('start').toArray()
    expect(blocks.map((b) => [b.title, b.type, b.source, b.space])).toEqual([
      ['a moved', 'external', 'google', null],
      ['c', 'external', 'google', null],
    ])
    expect((await readSettings(db)).googleSyncedAt).toBe(T0 + 1)
  })

  it('keeps a colour given here through every sync, and gives it to later events of the same title', async () => {
    await repo.applyGoogleEvents([ev('a', T0, 'Standup'), ev('b', T0 + 60 * MIN, 'Standup'), ev('c', T0 + 120 * MIN, 'Lunch')], ...span, T0)
    const [a, , c] = await db.blocks.orderBy('start').toArray()
    await repo.colorGoogleEvent(a.id, '#c9755f', true)
    await repo.colorGoogleEvent(c.id, '#6f9a6a', false)
    // Moved at Google, one more of the series, and a second lunch: only the title rule travels.
    await repo.applyGoogleEvents([ev('a', T0 + 15 * MIN, 'Standup'), ev('b', T0 + 60 * MIN, 'Standup'), ev('c', T0 + 120 * MIN, 'Lunch'), ev('d', T0 + 180 * MIN, 'Standup'), ev('e', T0 + 240 * MIN, 'Lunch')], ...span, T0 + 1)
    expect((await db.blocks.orderBy('start').toArray()).map((b) => [b.externalId, b.color ?? null])).toEqual([
      ['a', '#c9755f'],
      ['b', '#c9755f'],
      ['c', '#6f9a6a'],
      ['d', '#c9755f'],
      ['e', null],
    ])
    // Taking the colour away for the title forgets the rule as well.
    await repo.colorGoogleEvent(a.id, null, true)
    await repo.applyGoogleEvents([ev('a', T0 + 15 * MIN, 'Standup'), ev('b', T0 + 60 * MIN, 'Standup'), ev('c', T0 + 120 * MIN, 'Lunch'), ev('d', T0 + 180 * MIN, 'Standup'), ev('e', T0 + 240 * MIN, 'Lunch'), ev('f', T0 + 300 * MIN, 'Standup')], ...span, T0 + 2)
    expect((await db.blocks.toArray()).filter((b) => b.title === 'Standup').map((b) => b.color ?? null)).toEqual([null, null, null, null])
    expect((await readSettings(db)).googleColors).toEqual({})
  })

  it('does not colour local blocks through the Google door', async () => {
    const id = await repo.addBlock({ title: 'own', start: T0, end: T0 + 30 * MIN, type: 'planned' })
    await repo.colorGoogleEvent(id as string, '#c9755f', true)
    expect((await db.blocks.get(id as string))?.color ?? null).toBeNull()
  })

  it('leaves local blocks and Google blocks outside the synced span alone', async () => {
    await repo.addBlock({ title: 'own', start: T0, end: T0 + 30 * MIN, type: 'planned' })
    await repo.applyGoogleEvents([ev('far', T0 + 10 * 24 * 60 * MIN)], T0, T0 + 20 * 24 * 60 * MIN)
    await repo.applyGoogleEvents([], ...span)
    expect((await db.blocks.toArray()).map((b) => b.title).sort()).toEqual(['far', 'own'])
    await repo.disconnectGoogle()
    expect((await db.blocks.toArray()).map((b) => b.title)).toEqual(['own'])
  })

  it('lists for Google the new blocks ahead, the blocks changed since their last write, and deletions', async () => {
    const past = (await repo.addBlock({ title: 'yesterday', start: T0 - 24 * 60 * MIN, end: T0 - 23 * 60 * MIN, type: 'planned' })) as string
    const fresh = (await repo.addBlock({ title: 'new', start: T0, end: T0 + 30 * MIN, type: 'planned' })) as string
    const synced = (await repo.addBlock({ title: 'synced', start: T0 + 60 * MIN, end: T0 + 90 * MIN, type: 'external' })) as string
    await repo.markPushed(synced, 'g-synced', T0)
    let pending = await repo.googlePending(T0 - 60 * MIN)
    expect(pending.insert.map((b) => b.id)).toEqual([fresh])
    expect(pending.patch).toEqual([])
    expect(pending.insert.some((b) => b.id === past)).toBe(false)

    // Moved here: Google has to hear of it. A colour alone is dayplanner's own and stays here.
    await repo.updateBlock(synced, { color: '#c9755f' }, T0 + 1)
    expect((await repo.googlePending(T0 - 60 * MIN)).patch).toEqual([])
    await repo.updateBlock(synced, { start: T0 + 75 * MIN, end: T0 + 105 * MIN }, T0 + 2)
    pending = await repo.googlePending(T0 - 60 * MIN)
    expect(pending.patch.map((b) => b.id)).toEqual([synced])
    await repo.markPushed(synced, 'g-synced', T0 + 3)
    expect((await repo.googlePending(T0 - 60 * MIN)).patch).toEqual([])

    // Deleted here: its event is remembered until Google has been told.
    await repo.deleteBlock(synced)
    pending = await repo.googlePending(T0 - 60 * MIN)
    expect(pending.deleted).toEqual(['g-synced'])
    await repo.clearGoogleDeleted(['g-synced'])
    expect((await repo.googlePending(T0 - 60 * MIN)).deleted).toEqual([])
  })

  it('passes a duration picked on the task on to Google instead of letting the sync undo it', async () => {
    const task = await add('Konzept')
    const id = (await repo.addBlock({ taskId: task, title: 'Konzept', start: T0, end: T0 + 30 * MIN, type: 'planned' })) as string
    await repo.markPushed(id, 'g-1', T0)
    await repo.setDuration(task, 60, T0 + 5)
    expect((await repo.googlePending(T0 - MIN)).patch.map((b) => [b.id, b.end])).toEqual([[id, T0 + 60 * MIN]])
    // Google still has the old half hour: the block keeps its new length until it has been written.
    await repo.applyOwnEvents([{ blockId: id, externalId: 'g-1', title: 'Konzept', start: T0, end: T0 + 30 * MIN }], T0 - MIN, T0 + 24 * 60 * MIN, T0 + 1)
    expect((await db.blocks.get(id))?.end).toBe(T0 + 60 * MIN)
  })

  it("remembers the events of a deleted task's time boxes for Google", async () => {
    const task = await add('Bericht')
    const box = (await repo.addBlock({ title: 'Bericht', taskId: task, start: T0, end: T0 + 30 * MIN, type: 'planned' })) as string
    await repo.markPushed(box, 'g-box', T0)
    await repo.deleteTask(task)
    expect((await readSettings(db)).googleDeleted).toEqual(['g-box'])
  })

  it('lets dayplanner blocks follow their events at Google, and removes those deleted there', async () => {
    const moved = (await repo.addBlock({ title: 'moved', start: T0, end: T0 + 30 * MIN, type: 'planned' })) as string
    const gone = (await repo.addBlock({ title: 'gone', start: T0 + 60 * MIN, end: T0 + 90 * MIN, type: 'planned' })) as string
    const busy = (await repo.addBlock({ title: 'busy', start: T0 + 120 * MIN, end: T0 + 150 * MIN, type: 'planned' })) as string
    for (const [id, ext] of [[moved, 'g1'], [gone, 'g2'], [busy, 'g3']]) await repo.markPushed(id, ext, T0)
    // Changed here during the sync: that change wins until the next one.
    await repo.updateBlock(busy, { title: 'busy, renamed' }, T0 + 10)
    const result = await repo.applyOwnEvents(
      [
        { blockId: moved, externalId: 'g1', title: 'moved at Google', start: T0 + 15 * MIN, end: T0 + 45 * MIN },
        { blockId: busy, externalId: 'g3', title: 'busy', start: T0 + 120 * MIN, end: T0 + 150 * MIN },
      ],
      ...span,
      T0 + 5,
    )
    expect(result).toEqual({ updated: 1, removed: 1 })
    expect(await db.blocks.get(gone)).toBeUndefined()
    expect(await db.blocks.get(moved)).toMatchObject({ title: 'moved at Google', start: T0 + 15 * MIN })
    expect(await db.blocks.get(busy)).toMatchObject({ title: 'busy, renamed' })
  })

  it('does not undo a change made here to a Google event before Google has heard of it', async () => {
    await repo.applyGoogleEvents([ev('a', T0)], ...span, T0)
    const [a] = await db.blocks.toArray()
    await repo.updateBlock(a.id, { start: T0 + 60 * MIN, end: T0 + 90 * MIN }, T0 + 1)
    await repo.applyGoogleEvents([ev('a', T0)], ...span, T0 + 2)
    expect((await db.blocks.get(a.id))?.start).toBe(T0 + 60 * MIN)
  })
})

describe('settings and backup', () => {
  it('falls back to defaults and stores changes', async () => {
    expect(await readSettings(db)).toMatchObject({ language: null, theme: 'dark', weekStart: 1, insertAt: 'bottom', space: 'work', dayMode: 'list' })
    await repo.updateSettings({ theme: 'light' })
    await repo.updateSettings({ language: 'en', space: 'private' })
    expect(await readSettings(db)).toMatchObject({ language: 'en', theme: 'light', space: 'private' })
  })

  it('restores a backup into an empty database and rejects other files', async () => {
    const m = (await repo.createProject({ title: 'M', space: 'work' }))!
    const t = await add('a', { projectId: m })
    await repo.startTimer(t, T0)
    await repo.stopTimer(T0 + 10 * MIN)
    const backup = JSON.parse(JSON.stringify(await repo.exportBackup(T0)))
    const other = new PlannerDB(`restore-${count++}`)
    const restored = makeRepo(other)
    expect(await restored.importBackup({ foo: 1 })).toBe(false)
    expect(await restored.importBackup(backup)).toBe(true)
    expect(await other.tasks.toArray()).toMatchObject([{ id: t, title: 'a', projectId: m }])
    expect(await other.timeEntries.count()).toBe(1)
    expect(await other.projects.count()).toBe(1)
  })
})

describe('collections', () => {
  const make = async () => {
    const id = (await repo.createCollection({ name: ' Rezepte ', space: 'private', fields: [{ name: 'Art', type: 'select' }, { name: 'Gekocht', type: 'checkbox' }, { name: ' ', type: 'text' }] }, T0))!
    const c = (await db.collections.get(id))!
    return { id, art: c.fields[0].id, cooked: c.fields[1].id, c }
  }

  it('creates a collection with its columns and ignores blank names', async () => {
    const { c } = await make()
    expect(c).toMatchObject({ name: 'Rezepte', space: 'private', view: 'table', sortIndex: 1 })
    expect(c.fields.map((f) => [f.name, f.type])).toEqual([['Art', 'select'], ['Gekocht', 'checkbox']])
    expect(await repo.createCollection({ name: '  ', space: null })).toBeNull()
    await repo.updateCollection(c.id, { name: '  ' })
    await repo.updateCollection(c.id, { view: 'cards', space: null })
    expect(await db.collections.get(c.id)).toMatchObject({ name: 'Rezepte', view: 'cards', space: null })
  })

  it('adds entries in order, with a safe link, and stores values by column type', async () => {
    const { id, art, cooked } = await make()
    const a = (await repo.addItem(id, ' Pasta ', { link: 'chefkoch.de/pasta' }, T0))!
    const b = (await repo.addItem(id, 'Dal', { link: 'javascript:alert(1)' }, T0 + 1))!
    expect(await repo.addItem(id, '   ')).toBeNull()
    expect(await repo.addItem('nope', 'Verloren')).toBeNull()
    expect(await db.items.get(a)).toMatchObject({ title: 'Pasta', link: 'https://chefkoch.de/pasta', sortIndex: 1 })
    expect(await db.items.get(b)).toMatchObject({ link: '', sortIndex: 2 })

    await repo.setItemValue(a, art, ' Vegan ')
    await repo.setItemValue(a, cooked, true)
    await repo.setItemValue(a, 'unknown', 'x')
    expect((await db.items.get(a))!.values).toEqual({ [art]: 'Vegan', [cooked]: true })
    await repo.setItemValue(a, cooked, false)
    await repo.setItemValue(a, art, '')
    expect((await db.items.get(a))!.values).toEqual({})

    await repo.updateItem(a, { title: '  ', note: 'Mehr Knoblauch', link: 'https://example.com/x y' })
    expect(await db.items.get(a)).toMatchObject({ title: 'Pasta', note: 'Mehr Knoblauch', link: '' })
  })

  it('renames, retypes and removes columns, dropping values that no longer fit', async () => {
    const { id, art, cooked } = await make()
    const item = (await repo.addItem(id, 'Pasta'))!
    await repo.setItemValue(item, art, 'Vegan')
    await repo.setItemValue(item, cooked, true)
    const rating = (await repo.addField(id, 'Bewertung', 'rating'))!
    await repo.setItemValue(item, rating, 9)
    await repo.setItemValue(item, rating, 4)
    expect((await db.items.get(item))!.values[rating]).toBe(4)

    await repo.updateField(id, art, { name: 'Küche' })
    expect((await db.items.get(item))!.values[art]).toBe('Vegan')
    await repo.updateField(id, art, { type: 'number' })
    expect((await db.items.get(item))!.values[art]).toBeUndefined()
    await repo.removeField(id, cooked)
    expect((await db.collections.get(id))!.fields.map((f) => f.name)).toEqual(['Küche', 'Bewertung'])
    expect((await db.items.get(item))!.values).toEqual({ [rating]: 4 })
  })

  it('keeps files with an entry and removes them with it or with the collection', async () => {
    const { id } = await make()
    const a = (await repo.addItem(id, 'Pasta'))!
    const b = (await repo.addItem(id, 'Dal'))!
    const file = await repo.addFile(a, new Blob(['%PDF']), 'pasta.pdf', T0)
    await repo.addFile(a, new Blob(['x']), ' ', T0)
    await repo.addFile(b, new Blob(['y']), 'dal.pdf', T0)
    expect((await db.files.where('itemId').equals(a).toArray()).map((f) => f.name).sort()).toEqual(['Datei', 'pasta.pdf'])
    await repo.deleteFile(file)
    await repo.deleteItem(a)
    expect(await db.files.count()).toBe(1)
    await repo.deleteCollection(id)
    expect([await db.collections.count(), await db.items.count(), await db.files.count()]).toEqual([0, 0, 0])
  })

  it('travels in a backup, and old backups without collections still load', async () => {
    const { id } = await make()
    await repo.addItem(id, 'Pasta')
    const backup = await repo.exportBackup(T0)
    const other = new PlannerDB(`test-restore-${count++}`)
    const restored = makeRepo(other)
    expect(await restored.importBackup(JSON.parse(JSON.stringify(backup)))).toBe(true)
    expect((await other.collections.toArray()).map((c) => c.name)).toEqual(['Rezepte'])
    expect((await other.items.toArray()).map((i) => i.title)).toEqual(['Pasta'])
    const { collections: _c, items: _i, ...old } = backup
    expect(await restored.importBackup(JSON.parse(JSON.stringify(old)))).toBe(true)
    expect(await other.collections.count()).toBe(0)
  })
})

describe('example data', () => {
  it('fills an empty app once, with consistent references, and can be cleared again', async () => {
    const { demoData } = await import('./seed')
    const data = demoData(MON, 'de')
    expect(await repo.loadDemo(data)).toBe(true)
    expect(await repo.loadDemo(data)).toBe(false)
    const tasks = await db.tasks.toArray()
    const projectIds = new Set((await db.projects.toArray()).map((p) => p.id))
    const taskIds = new Set(tasks.map((t) => t.id))
    expect(tasks.length).toBe(data.tasks.length)
    expect(tasks.every((t) => t.projectId === null || projectIds.has(t.projectId))).toBe(true)
    expect((await db.timeEntries.toArray()).every((e) => taskIds.has(e.taskId) && e.end !== null && e.end > e.start)).toBe(true)
    expect((await db.blocks.toArray()).every((b) => b.taskId === null || taskIds.has(b.taskId))).toBe(true)
    // Nothing open lies in the past, so opening the app does not move the examples around.
    expect(tasks.some((t) => t.status === 'open' && t.plannedFor !== null && t.plannedFor < MON)).toBe(false)
    expect(await titles(MON)).toContain('Reisekosten einreichen')
    expect(demoData(MON, 'en').tasks.map((t) => t.title)).toContain('File travel expenses')

    await repo.updateSettings({ theme: 'light' })
    await repo.clearAll()
    expect(await db.tasks.count()).toBe(0)

    // Next to the user's own things: the examples come in, and go again without touching them.
    const own = await add('Eigene Aufgabe')
    const ownBlock = (await repo.addBlock({ title: 'Eigener Termin', start: T0, end: T0 + 30 * MIN, type: 'external' })) as string
    expect(await repo.loadDemo(data)).toBe(true)
    expect(await db.tasks.count()).toBe(data.tasks.length + 1)
    // A task of the user's in an example project, and a time box of theirs for an example task.
    await repo.updateTask(own, { projectId: data.projects[0].id })
    await repo.addBlock({ taskId: data.tasks[0].id, title: 'x', start: T0, end: T0 + 30 * MIN, type: 'planned' })
    // Examples are not written to a real calendar.
    expect((await repo.googlePending(0)).insert.some((b) => b.id.startsWith('demo-'))).toBe(false)
    await repo.removeDemo()
    expect((await db.tasks.toArray()).map((t) => [t.id, t.projectId])).toEqual([[own, null]])
    expect((await db.blocks.toArray()).map((b) => b.id)).toEqual([ownBlock])
    expect(await db.projects.count()).toBe(0)
    expect(await db.timeEntries.count()).toBe(0)
    expect(await db.collections.count()).toBe(0)
    expect(await db.items.count()).toBe(0)
    await repo.clearAll()
    expect(await db.tasks.count()).toBe(0)
    expect(await db.projects.count()).toBe(0)
    expect((await readSettings(db)).theme).toBe('light')
  })
})
