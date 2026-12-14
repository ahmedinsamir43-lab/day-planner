'use client'

import { closestCenter, DndContext, DragOverlay, KeyboardSensor, MouseSensor, pointerWithin, TouchSensor, useDroppable, useSensor, useSensors, type CollisionDetection, type DragEndEvent } from '@dnd-kit/core'
import { SortableContext, sortableKeyboardCoordinates, verticalListSortingStrategy } from '@dnd-kit/sortable'
import { useLocale, useTranslations } from 'next-intl'
import { useState, type ReactNode } from 'react'
import { useAppUI } from '@/components/app-ui'
import { BlockDialog } from '@/components/block-dialog'
import { IconFilter, IconLeft, IconPlus, IconRight } from '@/components/icons'
import { QuickAdd } from '@/components/quick-add'
import { SortableTaskCard, TaskCard } from '@/components/task-card'
import { TimeGrid } from '@/components/time-grid'
import { Button, cx, Dot, IconButton, MenuItem, Popover, Segmented } from '@/components/ui'
import { useData, useNow } from '@/lib/data'
import { addDays, atMinutes, dayMonthLong, dayOfMonth, fmtHours, fmtMinutes, fmtTime, minutesOfDay, rangeDays, startOfWeek, weekdayLong, weekdayShort } from '@/lib/dates'
import { autoPlan, BACKLOG, blocksOfDay, daySplit, doneTasksOf, openTasksOf, runningEntry, trackedByTask } from '@/lib/logic'
import { repo } from '@/lib/repo'
import { demoData } from '@/lib/seed'
import type { CalendarBlock, ISODate, Task } from '@/lib/types'

/** 'all', 'none' (tasks without a project) or a project id. */
type Filter = string

const HOUR = 52
/** The working day that "plan my day" fills, in minutes after midnight. */
const PLAN_FROM = 8 * 60
const PLAN_TO = 20 * 60
const isTimeline = (id: unknown) => String(id).startsWith('timeline:')

/** Over the timeline, the timeline wins. Elsewhere a card under the pointer beats the list around it. */
const collision: CollisionDetection = (args) => {
  const hits = pointerWithin(args)
  const timeline = hits.find((h) => isTimeline(h.id))
  if (timeline) return [timeline]
  const card = hits.find((h) => h.data?.droppableContainer.data.current?.type === 'task')
  if (card) return [card]
  if (hits.length > 0) return [hits[0]]
  return closestCenter({ ...args, droppableContainers: args.droppableContainers.filter((d) => !isTimeline(d.id)) })
}

function DropList({ id, children, className }: { id: string; children: ReactNode; className?: string }) {
  const { setNodeRef, isOver } = useDroppable({ id: `list:${id}`, data: { type: 'list', listKey: id } })
  return (
    <div ref={setNodeRef} className={cx('rounded-xl transition-colors', isOver && 'bg-accent-soft/60', className)}>
      {children}
    </div>
  )
}

/** The days of the week around the day on screen; each shows how much is still open. */
function WeekStrip({ day, onPick }: { day: ISODate; onPick: (d: ISODate) => void }) {
  const t = useTranslations('day')
  const locale = useLocale()
  const { tasks, today, settings } = useData()
  return (
    <ol aria-label={t('week')} className="flex gap-1.5 overflow-x-auto">
      {rangeDays(startOfWeek(day, settings.weekStart), 7).map((d) => {
        const open = openTasksOf(tasks, d).length
        const current = d === day
        return (
          <li key={d} className="min-w-12 flex-1">
            <button
              type="button"
              onClick={() => onPick(d)}
              aria-current={current ? 'date' : undefined}
              aria-label={`${weekdayLong(d, locale)}, ${dayMonthLong(d, locale)}${open > 0 ? `, ${t('openCount', { count: open })}` : ''}`}
              className={cx('flex w-full flex-col items-center rounded-xl border px-1 py-2 transition-colors', current ? 'border-line-strong bg-surface' : 'border-transparent hover:bg-surface-2')}
            >
              <span className={cx('text-xs', d === today ? 'font-semibold text-accent-ink' : 'text-muted')}>{weekdayShort(d, locale)}</span>
              <span className={cx('tnum text-lg leading-tight font-semibold', !current && 'text-muted', d === today && 'text-accent-ink')}>{dayOfMonth(d)}</span>
              <span className="tnum mt-0.5 h-4 text-[11px] text-muted">{open > 0 ? open : ''}</span>
            </button>
          </li>
        )
      })}
    </ol>
  )
}

/** The appointments and time boxes of a day as a plain list, for working without the timeline. */
function Agenda({ day, onAdd }: { day: ISODate; onAdd: () => void }) {
  const t = useTranslations('day')
  const b = useTranslations('block')
  const { blocks, allTasks, projectById } = useData()
  const [editing, setEditing] = useState<CalendarBlock | null>(null)
  const items = blocksOfDay(blocks, day).sort((x, y) => x.startMin - y.startMin)
  return (
    <section aria-labelledby="agenda-title" className="rounded-2xl border border-line bg-surface p-4">
      <div className="mb-2 flex items-center justify-between">
        <h2 id="agenda-title" className="font-semibold">
          {t('agenda')}
        </h2>
        <IconButton label={t('addBlock')} onClick={onAdd} className="size-7">
          <IconPlus size={15} />
        </IconButton>
      </div>
      {items.length === 0 ? (
        <p className="text-sm text-muted">{t('agendaEmpty')}</p>
      ) : (
        <ul className="space-y-1.5">
          {items.map(({ item, startMin, endMin }) => {
            const task = item.taskId ? allTasks.find((x) => x.id === item.taskId) : undefined
            const external = item.type === 'external'
            const color = external ? 'var(--line-strong)' : ((task?.projectId ? projectById.get(task.projectId)?.color : undefined) ?? 'var(--muted)')
            return (
              <li key={item.id}>
                <button
                  type="button"
                  onClick={() => setEditing(item)}
                  className={cx('flex w-full items-baseline gap-3 rounded-lg border-l-[3px] px-3 py-2 text-left text-sm', external && 'hatched', task?.status === 'done' && 'opacity-60')}
                  style={{ borderColor: color, background: external ? 'color-mix(in srgb, var(--muted) 12%, var(--surface))' : `color-mix(in srgb, ${color} 20%, var(--surface))` }}
                >
                  <span className="tnum shrink-0 text-xs text-muted">
                    {fmtTime(startMin)}–{fmtTime(endMin)}
                  </span>
                  <span className={cx('min-w-0 flex-1 truncate font-medium', task?.status === 'done' && 'line-through')}>{task?.title ?? item.title}</span>
                  {item.source === 'google' && <span className="shrink-0 text-xs text-muted">Google</span>}
                  {external && item.source !== 'google' && <span className="sr-only">{b('external')}</span>}
                </button>
              </li>
            )
          })}
        </ul>
      )}
      {editing && <BlockDialog key={editing.id} block={editing} onClose={() => setEditing(null)} />}
    </section>
  )
}

/** One day: what is to do, in order. Worked off as a list, or boxed into times on the timeline. */
export function DayView() {
  const t = useTranslations('day')
  const c = useTranslations('common')
  const locale = useLocale()
  const { today, tasks, entries, blocks, projects, projectById, settings, allTasks, allProjects, allBlocks, locale: language } = useData()
  const ui = useAppUI()
  const now = useNow()
  const [picked, setPicked] = useState<ISODate | null>(null)
  const [filter, setFilter] = useState<Filter>('all')
  const [dragId, setDragId] = useState<string | null>(null)
  const [adding, setAdding] = useState<{ start: number; end: number } | null>(null)
  const day = picked ?? today
  const pick = (d: ISODate) => setPicked(d === today ? null : d)
  const timebox = settings.dayMode === 'timebox'

  const match = (task: Task) => filter === 'all' || (filter === 'none' ? task.projectId === null : task.projectId === filter)
  const allOpen = openTasksOf(tasks, day)
  const allDone = doneTasksOf(tasks, day)
  const open = allOpen.filter(match)
  const done = allDone.filter(match)
  const inbox = openTasksOf(tasks, BACKLOG)
  const tracked = trackedByTask(entries, now)
  const runningTaskId = runningEntry(entries)?.taskId
  const activeProjects = projects.filter((p) => p.status === 'active')
  const filterProject = projectById.get(filter)
  const dragTask = dragId ? tasks.find((x) => x.id === dragId) : undefined
  const dayBlocks = blocksOfDay(blocks, day)
  const boxOf = new Map(dayBlocks.filter((p) => p.item.taskId).map((p) => [p.item.taskId as string, p]))
  const unboxed = allOpen.filter((x) => !boxOf.has(x.id))
  const total = allOpen.length + allDone.length
  const trackedMs = daySplit(entries, tasks, day, now).total
  const plannedMin = allOpen.reduce((sum, x) => sum + (x.estimateMin ?? 0), 0)
  const label = day === today ? t('today') : day === addDays(today, 1) ? t('tomorrow') : day === addDays(today, -1) ? t('yesterday') : null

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
      // Dropped on the timeline: a time box where the card's top edge was let go.
      const column = document.querySelector(`[data-timeline-day="${day}"]`)
      const card = active.rect.current.translated
      if (!column || !card) return
      const length = task.estimateMin ?? 30
      const min = Math.round((((card.top - column.getBoundingClientRect().top) / HOUR) * 60) / 15) * 15
      const start = Math.max(0, Math.min(min, 1440 - length))
      void (async () => {
        if (task.plannedFor !== day) await repo.sendTask(task.id, day)
        const old = boxOf.get(task.id)?.item
        if (old) await repo.updateBlock(old.id, { start: atMinutes(day, start), end: atMinutes(day, start + length) })
        else await repo.addBlock({ taskId: task.id, title: task.title, type: 'planned', start: atMinutes(day, start), end: atMinutes(day, start + length) })
      })()
      return
    }
    const key = over.data.current?.listKey as string | undefined
    if (!key) return
    void repo.moveTaskOver(task.id, key, over.data.current?.type === 'task' ? String(over.id) : null)
  }

  const planDay = () => {
    const from = day === today ? Math.max(PLAN_FROM, minutesOfDay(now)) : PLAN_FROM
    void (async () => {
      // Busy is busy: appointments of the other space block their time as well.
      for (const slot of autoPlan(tasks, allBlocks, day, from, PLAN_TO)) {
        const task = tasks.find((x) => x.id === slot.taskId)
        if (task) await repo.addBlock({ taskId: task.id, title: task.title, type: 'planned', start: atMinutes(day, slot.startMin), end: atMinutes(day, slot.endMin) })
      }
    })()
  }

  const addBlock = () => {
    const hour = day === today ? Math.min(Math.ceil((minutesOfDay(now) + 1) / 60) * 60, 1380) : 9 * 60
    setAdding({ start: atMinutes(day, hour), end: atMinutes(day, hour + 60) })
  }

  const card = (task: Task) => {
    const box = boxOf.get(task.id)
    return {
      task,
      project: task.projectId ? projectById.get(task.projectId) : undefined,
      trackedMs: tracked.get(task.id) ?? 0,
      running: runningTaskId === task.id,
      selected: ui.selectedId === task.id,
      note: box ? `${fmtTime(box.startMin)}–${fmtTime(box.endMin)}` : undefined,
    }
  }

  return (
    <div>
      <header className="mb-7">
        <div className="flex flex-wrap items-end justify-between gap-x-8 gap-y-4">
          <div>
            <p className="h-5 text-sm text-muted">{label}</p>
            <h1 className="mt-1 text-4xl leading-[1.1] font-semibold tracking-tight lg:text-5xl">
              <span className="accent-serif text-accent-ink">{weekdayLong(day, locale)},</span> {dayMonthLong(day, locale)}
            </h1>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <IconButton label={t('prevDay')} onClick={() => pick(addDays(day, -1))}>
              <IconLeft />
            </IconButton>
            <Button size="sm" onClick={() => setPicked(null)} disabled={day === today}>
              {t('today')}
            </Button>
            <IconButton label={t('nextDay')} onClick={() => pick(addDays(day, 1))}>
              <IconRight />
            </IconButton>
            <span className="ml-2">
              <Segmented<'list' | 'timebox'>
                label={t('mode')}
                value={settings.dayMode}
                onChange={(dayMode) => void repo.updateSettings({ dayMode })}
                options={[
                  { value: 'list', label: t('modeList') },
                  { value: 'timebox', label: t('modeTimebox') },
                ]}
              />
            </span>
          </div>
        </div>
        <div className="mt-6 grid items-center gap-x-8 gap-y-4 lg:grid-cols-[minmax(0,1fr)_auto]">
          <WeekStrip day={day} onPick={pick} />
          <dl className="flex gap-7 text-sm">
            <div>
              <dt className="text-muted">{t('statDone')}</dt>
              <dd className="tnum text-2xl font-semibold tracking-tight">
                {allDone.length}
                <span className="text-base font-normal text-muted"> / {total}</span>
              </dd>
            </div>
            <div>
              <dt className="text-muted">{t('statTracked')}</dt>
              <dd className="tnum text-2xl font-semibold tracking-tight">
                {fmtHours(trackedMs, locale)}
                <span className="text-base font-normal text-muted"> h</span>
              </dd>
            </div>
            <div>
              <dt className="text-muted">{t('statOpen')}</dt>
              <dd className="tnum text-2xl font-semibold tracking-tight">{plannedMin > 0 ? fmtMinutes(plannedMin) : '–'}</dd>
            </div>
          </dl>
        </div>
      </header>

      <DndContext sensors={sensors} collisionDetection={collision} onDragStart={(e) => setDragId(String(e.active.id))} onDragEnd={onDragEnd} onDragCancel={() => setDragId(null)}>
        <div className={cx('grid grid-cols-[minmax(0,1fr)] gap-x-10 gap-y-8', timebox ? 'lg:grid-cols-[minmax(0,1fr)_minmax(20rem,26rem)]' : 'lg:grid-cols-[minmax(0,1fr)_22rem]')}>
          <section aria-labelledby="list-title" className="min-w-0">
            <div className="mb-3 flex items-center justify-between gap-3">
              <h2 id="list-title" className="text-lg font-semibold">
                {t('listTitle')}
              </h2>
              <Popover
                trigger={(p) => (
                  <button type="button" {...p} className={cx('inline-flex h-8 items-center gap-2 rounded-lg border px-2.5 text-sm', filter === 'all' ? 'border-line text-muted hover:text-ink' : 'border-accent-ink text-ink')}>
                    <IconFilter size={15} />
                    {filter === 'all' ? t('filter') : filter === 'none' ? c('noProject') : filterProject?.title}
                  </button>
                )}
              >
                {(close) => {
                  const choose = (f: Filter) => () => {
                    setFilter(f)
                    close()
                  }
                  return (
                    <>
                      <MenuItem onClick={choose('all')} active={filter === 'all'}>
                        {c('all')}
                      </MenuItem>
                      {activeProjects.map((p) => (
                        <MenuItem key={p.id} onClick={choose(p.id)} active={filter === p.id}>
                          <Dot color={p.color} />
                          <span className="truncate">{p.title}</span>
                        </MenuItem>
                      ))}
                      <MenuItem onClick={choose('none')} active={filter === 'none'}>
                        <Dot />
                        {c('noProject')}
                      </MenuItem>
                    </>
                  )
                }}
              </Popover>
            </div>

            <QuickAdd plannedFor={day} projectId={filterProject ? filterProject.id : null} showInsertToggle primary />
            <p className="mt-1.5 mb-4 text-xs text-muted">{t('addTip')}</p>

            <DropList id={day} className="min-h-16">
              <SortableContext items={open.map((x) => x.id)} strategy={verticalListSortingStrategy}>
                <ul className="space-y-2" aria-label={t('listTitle')}>
                  {open.map((task) => (
                    <SortableTaskCard key={task.id} listKey={day} {...card(task)} />
                  ))}
                </ul>
              </SortableContext>
              {open.length === 0 && done.length === 0 && (
                <div className="rounded-xl border border-line bg-surface px-6 py-10 text-center">
                  <p className="font-medium">{filter === 'all' ? t('emptyTitle') : t('emptyFiltered')}</p>
                  {filter === 'all' && <p className="mt-1 text-sm text-muted">{t('emptyText')}</p>}
                  {allTasks.length === 0 && allProjects.length === 0 && (
                    <Button size="sm" className="mt-4" onClick={() => void repo.loadDemo(demoData(today, language))}>
                      {t('loadDemo')}
                    </Button>
                  )}
                </div>
              )}
            </DropList>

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

          {timebox ? (
            <aside aria-labelledby="timeline-title" className="min-w-0">
              <div className="lg:sticky lg:top-6">
                <div className="mb-3 flex items-center justify-between gap-3">
                  <div>
                    <h2 id="timeline-title" className="text-lg font-semibold">
                      {t('timeline')}
                    </h2>
                    <p className="text-xs text-muted">{t('timelineHint')}</p>
                  </div>
                  <Button size="sm" className="shrink-0 whitespace-nowrap" onClick={planDay} disabled={unboxed.length === 0} title={t('planDayHint')}>
                    {t('planDay')}
                  </Button>
                </div>
                <TimeGrid days={[day]} hourHeight={HOUR} droppable className="h-[34rem] overflow-hidden rounded-2xl border border-line bg-surface lg:h-[calc(100vh-8rem)] lg:min-h-80" />
              </div>
            </aside>
          ) : (
            <aside className="min-w-0 space-y-5">
              <Agenda day={day} onAdd={addBlock} />
              <section aria-labelledby="inbox-title" className="rounded-2xl border border-line bg-surface p-4">
                <h2 id="inbox-title" className="flex items-baseline gap-2 font-semibold">
                  {t('inbox')}
                  <span className="tnum text-sm font-normal text-muted">{inbox.length > 0 ? inbox.length : ''}</span>
                </h2>
                <p className="mt-0.5 mb-3 text-xs text-muted">{t('inboxHint')}</p>
                <DropList id={BACKLOG} className="min-h-10">
                  <SortableContext items={inbox.map((x) => x.id)} strategy={verticalListSortingStrategy}>
                    <ul className="space-y-2" aria-label={t('inbox')}>
                      {inbox.map((task) => (
                        <SortableTaskCard key={task.id} listKey={BACKLOG} compact {...card(task)} />
                      ))}
                    </ul>
                  </SortableContext>
                </DropList>
                <div className="mt-2">
                  <QuickAdd plannedFor={null} compact placeholder={t('inboxAdd')} />
                </div>
              </section>
            </aside>
          )}
        </div>
        <DragOverlay>{dragTask && <ul><TaskCard {...card(dragTask)} compact={dragTask.plannedFor === null} overlay /></ul>}</DragOverlay>
      </DndContext>
      {adding && <BlockDialog draft={adding} onClose={() => setAdding(null)} />}
    </div>
  )
}
