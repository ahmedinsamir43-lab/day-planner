'use client'

import { closestCenter, DndContext, DragOverlay, KeyboardSensor, MouseSensor, pointerWithin, TouchSensor, useSensor, useSensors, type CollisionDetection, type DragEndEvent } from '@dnd-kit/core'
import { SortableContext, sortableKeyboardCoordinates, verticalListSortingStrategy } from '@dnd-kit/sortable'
import { useLocale, useTranslations } from 'next-intl'
import { useMemo, useState } from 'react'
import { useAppUI } from '@/components/app-ui'
import { IconFilter } from '@/components/icons'
import { QuickAdd } from '@/components/quick-add'
import { SortableTaskCard, TaskCard } from '@/components/task-card'
import { TimeGrid } from '@/components/time-grid'
import { cx, Dot, MenuItem, Popover } from '@/components/ui'
import { useData, useNow } from '@/lib/data'
import { addDays, atMinutes, dayEnd, dayMonthLong, dayStart, fmtHours, startOfWeek, weekdayLong } from '@/lib/dates'
import { daySplit, doneTasksOf, openTasksOf, runningEntry, timeSplit, trackedByTask } from '@/lib/logic'
import { repo } from '@/lib/repo'
import type { Task } from '@/lib/types'

/** 'all', 'none' (tasks without a mission) or a mission id. */
type Filter = string

function Header() {
  const t = useTranslations('home')
  const locale = useLocale()
  const { today, entries, tasks, settings } = useData()
  const now = useNow()
  const day = daySplit(entries, tasks, today, now)
  const weekStart = startOfWeek(today, settings.weekStart)
  const week = timeSplit(entries, tasks, dayStart(weekStart), dayEnd(addDays(weekStart, 6)), now)
  const goalMs = settings.weeklyGoalHours * 3_600_000
  const pct = Math.min(100, Math.round((week.mission / goalMs) * 100))
  return (
    <header className="mb-8 flex flex-wrap items-end justify-between gap-x-10 gap-y-5">
      <div>
        <p className="text-sm text-muted">{t('question')}</p>
        <h1 className="mt-1 text-4xl leading-tight font-semibold tracking-tight lg:text-5xl">
          <span className="accent-serif text-accent-ink">{weekdayLong(today, locale)},</span> {dayMonthLong(today, locale)}
        </h1>
      </div>
      <div className="w-full max-w-64" title={t('missionHoursHint')}>
        <p className="flex items-baseline justify-end gap-2">
          <span className="tnum text-3xl font-semibold tracking-tight">{fmtHours(day.mission, locale)} h</span>
          <span className="text-muted">{t('todayHours')}</span>
        </p>
        <div role="progressbar" aria-valuemin={0} aria-valuemax={settings.weeklyGoalHours} aria-valuenow={Math.round((week.mission / 3_600_000) * 10) / 10} aria-label={t('weekProgress')} className="mt-2 h-1.5 overflow-hidden rounded-full bg-surface-2">
          <div className="h-full rounded-full bg-accent transition-[width] duration-500" style={{ width: `${pct}%` }} />
        </div>
        <p className="tnum mt-1.5 flex justify-between text-xs text-muted">
          <span>{t('weekHours', { hours: fmtHours(week.mission, locale) })}</span>
          <span>{t('weekGoal', { hours: settings.weeklyGoalHours })}</span>
        </p>
      </div>
    </header>
  )
}

const HOUR = 48
const isTimeline = (id: unknown) => String(id).startsWith('timeline:')

/** Over the timeline, the timeline wins; anywhere else the list sorts as usual. */
const collision: CollisionDetection = (args) => {
  const timeline = pointerWithin(args).find((hit) => isTimeline(hit.id))
  if (timeline) return [timeline]
  return closestCenter({ ...args, droppableContainers: args.droppableContainers.filter((d) => !isTimeline(d.id)) })
}

export function HomeView() {
  const t = useTranslations('home')
  const c = useTranslations('common')
  const { today, tasks, entries, missions, missionById } = useData()
  const ui = useAppUI()
  const now = useNow()
  const [filter, setFilter] = useState<Filter>('all')
  const [dragId, setDragId] = useState<string | null>(null)

  const match = (task: Task) => filter === 'all' || (filter === 'none' ? task.missionId === null : task.missionId === filter)
  const allOpen = useMemo(() => openTasksOf(tasks, today), [tasks, today])
  const open = allOpen.filter(match)
  const done = doneTasksOf(tasks, today).filter(match)
  const tracked = trackedByTask(entries, now)
  const runningTaskId = runningEntry(entries)?.taskId
  const activeMissions = missions.filter((m) => m.status === 'active')
  const filterMission = missionById.get(filter)
  const dragTask = dragId ? tasks.find((x) => x.id === dragId) : undefined

  const sensors = useSensors(
    useSensor(MouseSensor, { activationConstraint: { distance: 4 } }),
    useSensor(TouchSensor, { activationConstraint: { delay: 150, tolerance: 6 } }),
    useSensor(KeyboardSensor, { coordinateGetter: sortableKeyboardCoordinates }),
  )

  const onDragEnd = ({ active, over }: DragEndEvent) => {
    setDragId(null)
    if (!over || active.id === over.id) return
    const task = tasks.find((x) => x.id === active.id)
    if (!task) return
    if (isTimeline(over.id)) {
      // Dropped on the timeline: plan a block where the card's top edge was let go.
      const column = document.querySelector(`[data-timeline-day="${today}"]`)
      const card = active.rect.current.translated
      if (!column || !card) return
      const length = task.estimateMin ?? 30
      const min = Math.round(((card.top - column.getBoundingClientRect().top) / HOUR) * 60 / 15) * 15
      const start = Math.max(0, Math.min(min, 1440 - length))
      void repo.addBlock({ taskId: task.id, title: task.title, type: 'planned', start: atMinutes(today, start), end: atMinutes(today, start + length) })
      return
    }
    // The position in the full list, so sorting a filtered view keeps hidden tasks in place.
    const index = allOpen.findIndex((x) => x.id === over.id)
    if (index !== -1) void repo.moveTask(task.id, today, index)
  }

  const card = (task: Task) => ({
    task,
    mission: task.missionId ? missionById.get(task.missionId) : undefined,
    trackedMs: tracked.get(task.id) ?? 0,
    running: runningTaskId === task.id,
    selected: ui.selectedId === task.id,
  })

  return (
    <div>
      <Header />
      <DndContext sensors={sensors} collisionDetection={collision} onDragStart={(e) => setDragId(String(e.active.id))} onDragEnd={onDragEnd} onDragCancel={() => setDragId(null)}>
        <div className="grid gap-10 lg:grid-cols-[minmax(0,1fr)_22rem]">
          <section aria-labelledby="list-title" className="min-w-0">
            <div className="mb-3 flex items-center justify-between gap-3">
              <h2 id="list-title" className="text-lg font-semibold">
                {t('listTitle')}
              </h2>
              <Popover
                trigger={(p) => (
                  <button type="button" {...p} className={cx('inline-flex h-8 items-center gap-2 rounded-lg border px-2.5 text-sm', filter === 'all' ? 'border-line text-muted hover:text-ink' : 'border-accent-ink text-ink')}>
                    <IconFilter size={15} />
                    {filter === 'all' ? t('filter') : filter === 'none' ? c('noMission') : filterMission?.title}
                  </button>
                )}
              >
                {(close) => {
                  const pick = (f: Filter) => () => {
                    setFilter(f)
                    close()
                  }
                  return (
                    <>
                      <MenuItem onClick={pick('all')} active={filter === 'all'}>
                        {c('all')}
                      </MenuItem>
                      {activeMissions.map((m) => (
                        <MenuItem key={m.id} onClick={pick(m.id)} active={filter === m.id}>
                          <Dot color={m.color} />
                          <span className="truncate">{m.title}</span>
                        </MenuItem>
                      ))}
                      <MenuItem onClick={pick('none')} active={filter === 'none'}>
                        <Dot />
                        {c('noMission')}
                      </MenuItem>
                    </>
                  )
                }}
              </Popover>
            </div>

            <QuickAdd plannedFor={today} missionId={filterMission ? filterMission.id : null} showInsertToggle />
            <p className="mt-1.5 mb-4 text-xs text-muted">{t('addTip')}</p>

            <SortableContext items={open.map((x) => x.id)} strategy={verticalListSortingStrategy}>
              <ul className="space-y-2" aria-label={t('listTitle')}>
                {open.map((task) => (
                  <SortableTaskCard key={task.id} listKey={today} {...card(task)} />
                ))}
              </ul>
            </SortableContext>

            {open.length === 0 && done.length === 0 && (
              <div className="rounded-xl border border-line bg-surface px-6 py-10 text-center">
                <p className="font-medium">{filter === 'all' ? t('emptyTitle') : t('emptyFiltered')}</p>
                {filter === 'all' && <p className="mt-1 text-sm text-muted">{missions.length === 0 ? t('emptyNoMissions') : t('emptyText')}</p>}
              </div>
            )}

            {done.length > 0 && (
              <>
                <h3 className="mt-8 mb-2 text-sm font-medium text-muted">{t('done', { count: done.length })}</h3>
                <ul className="space-y-2">
                  {done.map((task) => (
                    <TaskCard key={task.id} {...card(task)} />
                  ))}
                </ul>
              </>
            )}
          </section>

          <aside aria-labelledby="timeline-title" className="hidden lg:block">
            <div className="sticky top-20">
              <h2 id="timeline-title" className="mb-1 text-lg font-semibold">
                {t('timeline')}
              </h2>
              <p className="mb-3 text-xs text-muted">{t('timelineHint')}</p>
              <TimeGrid days={[today]} hourHeight={HOUR} droppable className="h-[calc(100vh-15rem)] min-h-80 rounded-xl border border-line bg-surface" />
            </div>
          </aside>
        </div>
        <DragOverlay>{dragTask && <ul><TaskCard {...card(dragTask)} overlay /></ul>}</DragOverlay>
      </DndContext>
    </div>
  )
}
