import 'fake-indexeddb/auto'
import { beforeEach, describe, expect, it } from 'vitest'
import { KompassDB, readSettings } from './db'
import { BACKLOG, openTasksOf } from './logic'
import { makeRepo } from './repo'

const MON = '2026-12-14'
const T0 = new Date(2026, 11, 14, 9, 0).getTime()
const MIN = 60_000

let db: KompassDB
let repo: ReturnType<typeof makeRepo>
let count = 0

beforeEach(async () => {
  db = new KompassDB(`test-${count++}`)
  repo = makeRepo(db)
})

const add = async (title: string, over: Partial<Parameters<typeof repo.addTask>[0]> = {}) => (await repo.addTask({ title, plannedFor: MON, ...over }))!
const titles = async (key: string) => openTasksOf(await db.tasks.toArray(), key).map((t) => t.title)

describe('missions', () => {
  it('creates missions with a colour each and ignores blank titles', async () => {
    const a = await repo.createMission({ title: ' Halbmarathon ' })
    const b = await repo.createMission({ title: 'Kunden gewinnen', targetHours: 40 })
    expect(await repo.createMission({ title: '  ' })).toBeNull()
    const [m1, m2] = await db.missions.orderBy('createdAt').toArray()
    expect(m1).toMatchObject({ id: a, title: 'Halbmarathon', status: 'active', targetHours: null })
    expect(m2).toMatchObject({ id: b, targetHours: 40 })
    expect(m1.color).not.toBe(m2.color)
  })

  it('records when a mission is achieved and clears it when reopened', async () => {
    const id = (await repo.createMission({ title: 'M' }))!
    await repo.updateMission(id, { status: 'achieved' }, T0)
    expect((await db.missions.get(id))!.achievedAt).toBe(T0)
    await repo.updateMission(id, { status: 'active' }, T0 + 1)
    expect((await db.missions.get(id))!.achievedAt).toBeNull()
  })

  it('keeps tasks and their time when a mission is deleted', async () => {
    const m = (await repo.createMission({ title: 'M' }))!
    const t = await add('a', { missionId: m })
    await repo.startTimer(t, T0)
    await repo.stopTimer(T0 + 10 * MIN)
    await repo.deleteMission(m)
    expect(await db.missions.count()).toBe(0)
    expect((await db.tasks.get(t))!.missionId).toBeNull()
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

  it('deletes a task with its time and keeps its calendar blocks without a task', async () => {
    const a = await add('a')
    await repo.startTimer(a, T0)
    await repo.stopTimer(T0 + 5 * MIN)
    const block = (await repo.addBlock({ taskId: a, title: 'a', start: T0, end: T0 + 30 * MIN, type: 'planned' }))!
    await repo.deleteTask(a)
    expect(await db.tasks.count()).toBe(0)
    expect(await db.timeEntries.count()).toBe(0)
    expect((await db.blocks.get(block))!.taskId).toBeNull()
  })
})

describe('timer', () => {
  it('stores the start so a running timer survives a reload', async () => {
    const a = await add('a')
    await repo.startTimer(a, T0)
    const reopened = new KompassDB(db.name)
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

describe('settings', () => {
  it('falls back to defaults and stores changes', async () => {
    expect(await readSettings(db)).toEqual({ language: null, theme: 'system', weekStart: 1, insertAt: 'bottom', weeklyGoalHours: 20 })
    await repo.updateSettings({ theme: 'dark' })
    await repo.updateSettings({ language: 'en' })
    expect(await readSettings(db)).toEqual({ language: 'en', theme: 'dark', weekStart: 1, insertAt: 'bottom', weeklyGoalHours: 20 })
  })
})
