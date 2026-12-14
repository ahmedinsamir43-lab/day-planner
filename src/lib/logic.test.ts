import { describe, expect, it } from 'vitest'
import { addDays, atMinutes, fmtClock, fmtHours, fmtMinutes, isoWeek, parseTime, startOfWeek } from './dates'
import { autoPlan, BACKLOG, blockColor, freeSlot, nextFreeSlot, taskColor, hourTicks, inSpace, reviewDays, msByDay, pickFocusTask, blocksOfDay, clipToDay, daySplit, layoutSpans, movePatches, openTasksOf, parseQuickAdd, rolloverPatches, sortIndexFor, timeSplit, trackedByTask } from './logic'
import type { CalendarBlock, Project, Task, TimeEntry } from './types'

const MON = '2026-12-14'
const T0 = atMinutes(MON, 9 * 60)
const MIN = 60_000

let n = 0
function task(title: string, over: Partial<Task> = {}): Task {
  n++
  return { id: title, projectId: null, space: 'work', title, note: '', estimateMin: null, status: 'open', sortIndex: n, plannedFor: MON, doneAt: null, createdAt: n, ...over }
}
const project = (title: string): Project => ({ id: title, title, description: '', color: '#000', status: 'active', space: 'work', createdAt: 0, doneAt: null })
const entry = (taskId: string, start: number, end: number | null): TimeEntry => ({ id: `${taskId}-${start}`, taskId, start, end })
const apply = (tasks: Task[], patches: Array<{ id: string } & Partial<Task>>) => tasks.map((t) => ({ ...t, ...patches.find((p) => p.id === t.id) }))
const titles = (tasks: Task[], key: string) => openTasksOf(tasks, key).map((t) => t.title)

describe('dates', () => {
  it('finds the start of a week for Monday and Sunday weeks', () => {
    expect(startOfWeek('2026-12-20', 1)).toBe('2026-12-14')
    expect(startOfWeek('2026-12-20', 0)).toBe('2026-12-20')
    expect(startOfWeek('2026-12-16', 0)).toBe('2026-12-13')
    expect(startOfWeek('2027-01-01', 1)).toBe('2026-12-28')
  })

  it('numbers ISO weeks across the year edge', () => {
    expect(isoWeek('2026-12-14')).toBe(51)
    expect(isoWeek('2027-01-03')).toBe(53)
    expect(isoWeek('2027-01-04')).toBe(1)
  })

  it('adds days across a daylight-saving change', () => {
    expect(addDays('2026-03-28', 1)).toBe('2026-03-29')
    expect(addDays('2026-03-29', 1)).toBe('2026-03-30')
  })

  it('formats the stopwatch as mm:ss, then h:mm:ss', () => {
    expect(fmtClock(0)).toBe('00:00')
    expect(fmtClock(462_000)).toBe('07:42')
    expect(fmtClock(3_723_000)).toBe('1:02:03')
  })

  it('formats hours per locale and parses times', () => {
    expect(fmtHours(90 * MIN, 'de')).toBe('1,5')
    expect(fmtHours(90 * MIN, 'en')).toBe('1.5')
    expect(fmtMinutes(75)).toBe('1 h 15 min')
    expect(parseTime('9:30')).toBe(570)
    expect(parseTime('24:01')).toBeNull()
  })
})

describe('task lists', () => {
  it('gives new tasks a place above or below the open ones', () => {
    const tasks = [task('a', { sortIndex: 0 }), task('b', { sortIndex: 1 })]
    expect(sortIndexFor(tasks, MON, 'top')).toBe(-1)
    expect(sortIndexFor(tasks, MON, 'bottom')).toBe(2)
    expect(sortIndexFor(tasks, '2026-12-15', 'top')).toBe(0)
  })

  it('reorders within a day', () => {
    const tasks = ['a', 'b', 'c', 'd'].map((t) => task(t))
    expect(titles(apply(tasks, movePatches(tasks, 'a', MON, 2)), MON)).toEqual(['b', 'c', 'a', 'd'])
    expect(titles(apply(tasks, movePatches(tasks, 'd', MON, 0)), MON)).toEqual(['d', 'a', 'b', 'c'])
  })

  it('moves a task to another day at a position, and into the backlog', () => {
    const tasks = [task('a'), task('b'), task('x', { plannedFor: '2026-12-15' }), task('y', { plannedFor: '2026-12-15' })]
    const moved = apply(tasks, movePatches(tasks, 'a', '2026-12-15', 1))
    expect(titles(moved, MON)).toEqual(['b'])
    expect(titles(moved, '2026-12-15')).toEqual(['x', 'a', 'y'])
    const parked = apply(moved, movePatches(moved, 'a', BACKLOG, 0))
    expect(parked.find((t) => t.id === 'a')!.plannedFor).toBeNull()
    expect(titles(parked, BACKLOG)).toEqual(['a'])
  })

  it('carries unfinished tasks of past days to the top of today, oldest first', () => {
    const tasks = [
      task('today 1'),
      task('today 2'),
      task('friday', { plannedFor: '2026-12-11' }),
      task('thursday', { plannedFor: '2026-12-10' }),
      task('done friday', { plannedFor: '2026-12-11', status: 'done', doneAt: 1 }),
      task('tomorrow', { plannedFor: '2026-12-15' }),
      task('someday', { plannedFor: null }),
    ]
    const rolled = apply(tasks, rolloverPatches(tasks, MON))
    expect(titles(rolled, MON)).toEqual(['thursday', 'friday', 'today 1', 'today 2'])
    expect(rolled.find((t) => t.id === 'done friday')!.plannedFor).toBe('2026-12-11')
    expect(titles(rolled, '2026-12-15')).toEqual(['tomorrow'])
    expect(titles(rolled, BACKLOG)).toEqual(['someday'])
    expect(rolloverPatches(rolled, MON)).toEqual([])
  })

  it('reads estimate and project out of a quick-add line', () => {
    const projects = [project('Halbmarathon laufen'), project('Kunden gewinnen')]
    expect(parseQuickAdd('Intervalle 45m', projects)).toEqual({ title: 'Intervalle', estimateMin: 45, projectId: null, space: null })
    expect(parseQuickAdd('Intervalle 1,5h #halb', projects)).toEqual({ title: 'Intervalle', estimateMin: 90, projectId: 'Halbmarathon laufen', space: null })
    expect(parseQuickAdd('Angebot #kunden 2 std', projects)).toEqual({ title: 'Angebot', estimateMin: 120, projectId: 'Kunden gewinnen', space: null })
    expect(parseQuickAdd('Kapitel 3 lesen', projects)).toEqual({ title: 'Kapitel 3 lesen', estimateMin: null, projectId: null, space: null })
    expect(parseQuickAdd('Einkaufen @privat 30m', projects)).toEqual({ title: 'Einkaufen', estimateMin: 30, projectId: null, space: 'private' })
    expect(parseQuickAdd('Mail an bob@work', projects).space).toBeNull()
    expect(parseQuickAdd('Issue #412 ansehen', projects)).toEqual({ title: 'Issue #412 ansehen', estimateMin: null, projectId: null, space: null })
  })
})

describe('spaces', () => {
  it('shows a space, or everything, and always what has no space', () => {
    const items = [{ space: 'work' as const }, { space: 'private' as const }, { space: null }]
    expect(items.filter(inSpace('work'))).toEqual([{ space: 'work' }, { space: null }])
    expect(items.filter(inSpace('private'))).toEqual([{ space: 'private' }, { space: null }])
    expect(items.filter(inSpace('all'))).toHaveLength(3)
  })
})

describe('focus', () => {
  it('shows the running task, else the selected one, else the first open task of today', () => {
    const tasks = [task('a'), task('b'), task('c'), task('finished', { status: 'done' })]
    expect(pickFocusTask(tasks, [], MON, null)!.id).toBe('a')
    expect(pickFocusTask(tasks, [], MON, 'b')!.id).toBe('b')
    expect(pickFocusTask(tasks, [entry('c', T0, null)], MON, 'b')!.id).toBe('c')
    expect(pickFocusTask(tasks, [], MON, 'finished')!.id).toBe('a')
    expect(pickFocusTask([task('later', { plannedFor: '2026-12-20' })], [], MON, null)).toBeUndefined()
  })
})

describe('tracked time', () => {
  const tasks = [task('run', { projectId: 'm1' }), task('pitch', { projectId: 'm2' }), task('inbox')]

  it('sums time per task, counting the running entry up to now', () => {
    const entries = [entry('run', T0, T0 + 30 * MIN), entry('run', T0 + 60 * MIN, null)]
    expect(trackedByTask(entries, T0 + 70 * MIN).get('run')).toBe(40 * MIN)
  })

  it('splits tracked time into project time and the rest', () => {
    const entries = [entry('run', T0, T0 + 60 * MIN), entry('pitch', T0 + 60 * MIN, T0 + 90 * MIN), entry('inbox', T0 + 90 * MIN, T0 + 135 * MIN)]
    const split = daySplit(entries, tasks, MON, T0 + 200 * MIN)
    expect(split.total).toBe(135 * MIN)
    expect(split.project).toBe(90 * MIN)
    expect([...split.byProject]).toEqual([['m1', 60 * MIN], ['m2', 30 * MIN]])
  })

  it('cuts entries at the edges of the range', () => {
    const night = [entry('run', atMinutes(MON, 23 * 60), atMinutes('2026-12-15', 60))]
    expect(daySplit(night, tasks, MON, 0).total).toBe(60 * MIN)
    expect(daySplit(night, tasks, '2026-12-15', 0).total).toBe(60 * MIN)
    expect(daySplit(night, tasks, '2026-12-16', 0).total).toBe(0)
    expect(timeSplit(night, tasks, atMinutes(MON, 0), atMinutes('2026-12-21', 0), 0).project).toBe(120 * MIN)
  })

  it('groups time by day and splits entries at midnight', () => {
    const entries = [entry('run', T0, T0 + 30 * MIN), entry('run', atMinutes(MON, 23 * 60), atMinutes('2026-12-15', 90)), entry('run', atMinutes('2026-12-15', 600), null)]
    expect([...msByDay(entries, atMinutes('2026-12-15', 615))]).toEqual([
      [MON, 90 * MIN],
      ['2026-12-15', 105 * MIN],
    ])
  })

  it('ignores time of tasks that no longer exist when splitting by project', () => {
    const split = daySplit([entry('gone', T0, T0 + 10 * MIN)], tasks, MON, 0)
    expect(split.total).toBe(10 * MIN)
    expect(split.project).toBe(0)
  })
})

describe('timeline', () => {
  it('clips spans to a day', () => {
    expect(clipToDay(atMinutes(MON, 23 * 60), atMinutes('2026-12-15', 60), MON)).toEqual({ startMin: 1380, endMin: 1440 })
    expect(clipToDay(atMinutes(MON, 23 * 60), atMinutes('2026-12-15', 60), '2026-12-15')).toEqual({ startMin: 0, endMin: 60 })
    expect(clipToDay(T0, T0 + MIN, '2026-12-15')).toBeNull()
  })

  it('places overlapping spans side by side and leaves others at full width', () => {
    const placed = layoutSpans([
      { item: 'a', startMin: 540, endMin: 600 },
      { item: 'b', startMin: 570, endMin: 630 },
      { item: 'c', startMin: 600, endMin: 660 },
      { item: 'd', startMin: 720, endMin: 780 },
    ])
    const by = Object.fromEntries(placed.map((p) => [p.item, p]))
    expect(by.a).toMatchObject({ col: 0, cols: 2 })
    expect(by.b).toMatchObject({ col: 1, cols: 2 })
    expect(by.c).toMatchObject({ col: 0, cols: 2 })
    expect(by.d).toMatchObject({ col: 0, cols: 1 })
  })

  it('lists the blocks of a day', () => {
    const blocks: CalendarBlock[] = [
      { id: '1', taskId: null, title: 'Zahnarzt', start: atMinutes(MON, 600), end: atMinutes(MON, 660), type: 'external', space: null, source: 'local', externalId: null },
      { id: '2', taskId: null, title: 'morgen', start: atMinutes('2026-12-15', 600), end: atMinutes('2026-12-15', 660), type: 'planned', space: null, source: 'local', externalId: null },
    ]
    expect(blocksOfDay(blocks, MON).map((p) => p.item.title)).toEqual(['Zahnarzt'])
  })
})

describe('autoPlan', () => {
  const block = (startMin: number, endMin: number, taskId: string | null = null): CalendarBlock => ({ id: `b${startMin}`, taskId, title: 'x', start: atMinutes(MON, startMin), end: atMinutes(MON, endMin), type: taskId ? 'planned' : 'external', space: null, source: 'local', externalId: null })

  it('fills the gaps in list order and keeps clear of what is already there', () => {
    const tasks = [task('a', { estimateMin: 60 }), task('b', { estimateMin: 45 }), task('c')]
    const slots = autoPlan(tasks, [block(10 * 60, 11 * 60)], MON, 9 * 60 + 5, 18 * 60)
    expect(slots).toEqual([
      { taskId: 'a', startMin: 11 * 60, endMin: 12 * 60 },
      { taskId: 'b', startMin: 9 * 60 + 15, endMin: 10 * 60 },
      { taskId: 'c', startMin: 12 * 60, endMin: 12 * 60 + 30 },
    ])
  })

  it('leaves tasks that already have a block, are done, or do not fit', () => {
    const tasks = [task('boxed'), task('done', { status: 'done' }), task('long', { estimateMin: 240 }), task('short', { estimateMin: 15 })]
    const slots = autoPlan(tasks, [block(9 * 60, 10 * 60, 'boxed')], MON, 9 * 60, 12 * 60)
    expect(slots).toEqual([{ taskId: 'short', startMin: 10 * 60, endMin: 10 * 60 + 15 }])
  })
})

describe('review', () => {
  it('splits tracked time by space and day, and lists what was finished', () => {
    const tasks = [task('w', { status: 'done', doneAt: T0 + 30 * MIN }), task('p', { space: 'private' }), task('late', { status: 'done', doneAt: atMinutes(addDays(MON, 1), 600) })]
    const entries = [entry('w', T0, T0 + 30 * MIN), entry('p', atMinutes(MON, 23 * 60 + 30), atMinutes(addDays(MON, 1), 30)), entry('gone', T0, T0 + MIN)]
    const [mon, tue] = reviewDays(tasks, entries, [MON, addDays(MON, 1)], T0)
    expect(mon).toMatchObject({ work: 30 * MIN, private: 30 * MIN })
    expect(mon.done.map((t) => t.title)).toEqual(['w'])
    expect(tue).toMatchObject({ work: 0, private: 30 * MIN })
    expect(tue.done.map((t) => t.title)).toEqual(['late'])
  })

  it('picks round steps for the hour axis', () => {
    expect(hourTicks(0)).toEqual([0, 0.25])
    expect(hourTicks(0.8)).toEqual([0, 0.25, 0.5, 0.75, 1])
    expect(hourTicks(3.2)).toEqual([0, 1, 2, 3, 4])
    expect(hourTicks(7)).toEqual([0, 2, 4, 6, 8])
    expect(hourTicks(9.5)).toEqual([0, 3, 6, 9, 12])
  })
})

describe('the colour of a task', () => {
  const byId = new Map([['Relaunch', { ...project('Relaunch'), color: '#111111' }]])

  it('is its own colour, otherwise the one of its project', () => {
    expect(taskColor(task('a', { color: '#c9755f', projectId: 'Relaunch' }), byId)).toBe('#c9755f')
    expect(taskColor(task('b', { projectId: 'Relaunch' }), byId)).toBe('#111111')
    expect(taskColor(task('c', { color: null, projectId: 'Relaunch' }), byId)).toBe('#111111')
    expect(taskColor(task('d'), byId)).toBeUndefined()
    expect(taskColor(undefined, byId)).toBeUndefined()
  })

  it('gives a block the colour of its task, and without a task its own', () => {
    expect(blockColor({ color: '#a8a352' }, undefined, byId)).toBe('#a8a352')
    expect(blockColor({ color: null }, undefined, byId)).toBeUndefined()
    expect(blockColor({ color: '#a8a352' }, task('e', { color: '#c9755f' }), byId)).toBe('#c9755f')
    expect(blockColor({ color: '#a8a352' }, task('f'), byId)).toBeUndefined()
  })
})

describe('placing a dropped task', () => {
  const block = (startMin: number, endMin: number, id = `b${startMin}`): CalendarBlock => ({ id, taskId: null, title: 'x', start: atMinutes(MON, startMin), end: atMinutes(MON, endMin), type: 'external', space: null, source: 'local', externalId: null })
  const at = (h: number, m = 0) => h * 60 + m

  it('lands where it is dropped when that time is free, on the quarter hour', () => {
    expect(freeSlot([], MON, at(9, 7), 30)).toEqual({ startMin: at(9), endMin: at(9, 30) })
    expect(freeSlot([block(at(10), at(11))], MON, at(9, 22), 30)).toEqual({ startMin: at(9, 15), endMin: at(9, 45) })
    expect(freeSlot([], MON, at(23, 50), 60)).toEqual({ startMin: at(23), endMin: at(24) })
    expect(freeSlot([], MON, -40, 30)).toEqual({ startMin: 0, endMin: 30 })
  })

  it('moves to the nearest gap when the time is taken', () => {
    const meeting = [block(at(10), at(11))]
    // Dropped late in the meeting: after it. Dropped early in it: before it.
    expect(freeSlot(meeting, MON, at(10, 45), 30)).toEqual({ startMin: at(11), endMin: at(11, 30) })
    expect(freeSlot(meeting, MON, at(10, 5), 30)).toEqual({ startMin: at(9, 30), endMin: at(10) })
    // Starts in the free time but would run into the meeting: pulled forward so it ends when the meeting starts.
    expect(freeSlot(meeting, MON, at(9, 30), 60)).toEqual({ startMin: at(9), endMin: at(10) })
    // Two appointments with a gap that is too small in between.
    expect(freeSlot([block(at(9), at(10)), block(at(10, 15), at(11))], MON, at(9, 45), 30)).toEqual({ startMin: at(11), endMin: at(11, 30) })
  })

  it('ignores the block that is being moved, and other days', () => {
    expect(freeSlot([block(at(10), at(11), 'own')], MON, at(10, 15), 30, 'own')).toEqual({ startMin: at(10, 15), endMin: at(10, 45) })
    expect(freeSlot([block(at(10), at(11))], addDays(MON, 1), at(10, 15), 30)).toEqual({ startMin: at(10, 15), endMin: at(10, 45) })
  })

  it('stays put on a day without any gap', () => {
    expect(freeSlot([block(0, 1440)], MON, at(10), 30)).toEqual({ startMin: at(10), endMin: at(10, 30) })
  })

  it('finds the next free time, today first, then on the following days', () => {
    const TUE = addDays(MON, 1)
    const from = (day: string) => (day === MON ? at(14, 5) : at(8))
    expect(nextFreeSlot([], [MON, TUE], 60, from, at(20))).toEqual({ day: MON, startMin: at(14, 15), endMin: at(15, 15) })
    expect(nextFreeSlot([block(at(14), at(19, 30))], [MON, TUE], 60, from, at(20))).toEqual({ day: TUE, startMin: at(8), endMin: at(9) })
    expect(nextFreeSlot([block(at(14), at(19, 30))], [MON], 60, from, at(20))).toBeNull()
    expect(nextFreeSlot([block(at(14), at(15), 'own')], [MON], 30, from, at(20), 'own')).toEqual({ day: MON, startMin: at(14, 15), endMin: at(14, 45) })
  })
})
