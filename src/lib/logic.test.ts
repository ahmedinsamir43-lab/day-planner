import { describe, expect, it } from 'vitest'
import { addDays, atMinutes, fmtClock, fmtHours, fmtMinutes, isoWeek, parseTime, startOfWeek } from './dates'
import { BACKLOG, msByDay, pickFocusTask, blocksOfDay, clipToDay, daySplit, layoutSpans, movePatches, openTasksOf, parseQuickAdd, rolloverPatches, sortIndexFor, timeSplit, trackedByTask } from './logic'
import type { CalendarBlock, Mission, Task, TimeEntry } from './types'

const MON = '2026-12-14'
const T0 = atMinutes(MON, 9 * 60)
const MIN = 60_000

let n = 0
function task(title: string, over: Partial<Task> = {}): Task {
  n++
  return { id: title, missionId: null, title, estimateMin: null, status: 'open', sortIndex: n, plannedFor: MON, doneAt: null, createdAt: n, ...over }
}
const mission = (title: string): Mission => ({ id: title, title, description: '', color: '#000', status: 'active', targetHours: null, createdAt: 0, achievedAt: null })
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

  it('reads estimate and mission out of a quick-add line', () => {
    const missions = [mission('Halbmarathon laufen'), mission('Kunden gewinnen')]
    expect(parseQuickAdd('Intervalle 45m', missions)).toEqual({ title: 'Intervalle', estimateMin: 45, missionId: null })
    expect(parseQuickAdd('Intervalle 1,5h #halb', missions)).toEqual({ title: 'Intervalle', estimateMin: 90, missionId: 'Halbmarathon laufen' })
    expect(parseQuickAdd('Angebot #kunden 2 std', missions)).toEqual({ title: 'Angebot', estimateMin: 120, missionId: 'Kunden gewinnen' })
    expect(parseQuickAdd('Kapitel 3 lesen', missions)).toEqual({ title: 'Kapitel 3 lesen', estimateMin: null, missionId: null })
    expect(parseQuickAdd('Issue #412 ansehen', missions)).toEqual({ title: 'Issue #412 ansehen', estimateMin: null, missionId: null })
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
  const tasks = [task('run', { missionId: 'm1' }), task('pitch', { missionId: 'm2' }), task('inbox')]

  it('sums time per task, counting the running entry up to now', () => {
    const entries = [entry('run', T0, T0 + 30 * MIN), entry('run', T0 + 60 * MIN, null)]
    expect(trackedByTask(entries, T0 + 70 * MIN).get('run')).toBe(40 * MIN)
  })

  it('counts only tasks with a mission as mission hours', () => {
    const entries = [entry('run', T0, T0 + 60 * MIN), entry('pitch', T0 + 60 * MIN, T0 + 90 * MIN), entry('inbox', T0 + 90 * MIN, T0 + 135 * MIN)]
    const split = daySplit(entries, tasks, MON, T0 + 200 * MIN)
    expect(split.total).toBe(135 * MIN)
    expect(split.mission).toBe(90 * MIN)
    expect([...split.byMission]).toEqual([['m1', 60 * MIN], ['m2', 30 * MIN]])
  })

  it('cuts entries at the edges of the range', () => {
    const night = [entry('run', atMinutes(MON, 23 * 60), atMinutes('2026-12-15', 60))]
    expect(daySplit(night, tasks, MON, 0).total).toBe(60 * MIN)
    expect(daySplit(night, tasks, '2026-12-15', 0).total).toBe(60 * MIN)
    expect(daySplit(night, tasks, '2026-12-16', 0).total).toBe(0)
    expect(timeSplit(night, tasks, atMinutes(MON, 0), atMinutes('2026-12-21', 0), 0).mission).toBe(120 * MIN)
  })

  it('groups time by day and splits entries at midnight', () => {
    const entries = [entry('run', T0, T0 + 30 * MIN), entry('run', atMinutes(MON, 23 * 60), atMinutes('2026-12-15', 90)), entry('run', atMinutes('2026-12-15', 600), null)]
    expect([...msByDay(entries, atMinutes('2026-12-15', 615))]).toEqual([
      [MON, 90 * MIN],
      ['2026-12-15', 105 * MIN],
    ])
  })

  it('ignores time of tasks that no longer exist when splitting by mission', () => {
    const split = daySplit([entry('gone', T0, T0 + 10 * MIN)], tasks, MON, 0)
    expect(split.total).toBe(10 * MIN)
    expect(split.mission).toBe(0)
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
      { id: '1', taskId: null, title: 'Zahnarzt', start: atMinutes(MON, 600), end: atMinutes(MON, 660), type: 'external' },
      { id: '2', taskId: null, title: 'morgen', start: atMinutes('2026-12-15', 600), end: atMinutes('2026-12-15', 660), type: 'planned' },
    ]
    expect(blocksOfDay(blocks, MON).map((p) => p.item.title)).toEqual(['Zahnarzt'])
  })
})
