'use client'

import { closestCenter, DndContext, DragOverlay, KeyboardSensor, MouseSensor, pointerWithin, TouchSensor, useDndContext, useDroppable, useSensor, useSensors, type CollisionDetection, type DragEndEvent } from '@dnd-kit/core'
import { SortableContext, sortableKeyboardCoordinates, verticalListSortingStrategy } from '@dnd-kit/sortable'
import { useLocale, useTranslations } from 'next-intl'
import { useState, type ReactNode } from 'react'
import { useAppUI } from '@/components/app-ui'
import { BlockDialog } from '@/components/block-dialog'
import { CollectionWidget } from '@/components/collection-widget'
import { IconClose, IconDown, IconFilter, IconLayout, IconLeft, IconPlus, IconRight, IconSwap, IconUp, IconUpload } from '@/components/icons'
import { QuickAdd } from '@/components/quick-add'
import { SortableTaskCard, TaskCard } from '@/components/task-card'
import { TimeGrid } from '@/components/time-grid'
import { boxTask, DEFAULT_BOX_MIN, ownBlock, PLAN_FROM, PLAN_TO, useTimelineDrop } from '@/components/timeline-drop'
import { Button, cx, Dot, IconButton, MenuItem, Popover, Segmented } from '@/components/ui'
import { addWidget, cleanLayout, collectionOf, hiddenWidgets, removeWidget, REQUIRED, shiftWidget, switchColumn, type Column } from '@/lib/dashboard'
import { useData, useNow } from '@/lib/data'
import { addDays, atMinutes, dayMonthLong, dayOfMonth, fmtHours, fmtMinutes, fmtTime, minutesOfDay, rangeDays, startOfWeek, weekdayLong, weekdayShort } from '@/lib/dates'
import { autoPlan, BACKLOG, blockColor, blocksOfDay, nextFreeSlot, daySplit, doneTasksOf, openTasksOf, runningEntry, trackedByTask } from '@/lib/logic'
import { repo } from '@/lib/repo'
import { demoData } from '@/lib/seed'
import { DEFAULT_DASHBOARD, type CalendarBlock, type DayLayout, type ISODate, type Task } from '@/lib/types'

/** 'all', 'none' (tasks without a project) or a project id. */
type Filter = string

const HOUR = 52
const isTimeline = (id: unknown) => String(id).startsWith('timeline:')
const isAgenda = (id: unknown) => String(id).startsWith('agenda:')

/** Over the timeline, the timeline wins. Elsewhere a card under the pointer beats the list around it. */
const collision: CollisionDetection = (args) => {
  const hits = pointerWithin(args)
  const timeline = hits.find((h) => isTimeline(h.id))
  if (timeline) return [timeline]
  const card = hits.find((h) => h.data?.droppableContainer.data.current?.type === 'task')
  if (card) return [card]
  if (hits.length > 0) return [hits[0]]
  return closestCenter({ ...args, droppableContainers: args.droppableContainers.filter((d) => !isTimeline(d.id) && !isAgenda(d.id)) })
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
  const { blocks, fadedBlocks, allTasks, projectById } = useData()
  const [editing, setEditing] = useState<CalendarBlock | null>(null)
  const pale = new Set(fadedBlocks.map((x) => x.id))
  const now = useNow(30_000)
  // A task let go here gets the next free time of the day.
  const { setNodeRef, isOver } = useDroppable({ id: `agenda:${day}`, data: { type: 'agenda', day } })
  const dragging = useDndContext().active !== null
  const items = blocksOfDay([...blocks, ...fadedBlocks], day).sort((x, y) => x.startMin - y.startMin)
  return (
    <section ref={setNodeRef} aria-labelledby="agenda-title" className={cx('rounded-2xl border bg-surface p-4 transition-colors', isOver ? 'border-accent-ink bg-accent-soft/60' : dragging ? 'border-dashed border-line-strong' : 'border-line')}>
      <div className="mb-2 flex items-center justify-between">
        <h2 id="agenda-title" className="font-semibold">
          {t('agenda')}
        </h2>
        <IconButton label={t('addBlock')} onClick={onAdd} className="size-7">
          <IconPlus size={15} />
        </IconButton>
      </div>
      {dragging && <p className="mb-2 text-xs font-medium text-accent-ink">{t('agendaDrop')}</p>}
      {items.length === 0 ? (
        <p className="text-sm text-muted">{dragging ? '' : t('agendaEmpty')}</p>
      ) : (
        <ul className="space-y-1.5">
          {items.map(({ item, startMin, endMin }) => {
            const task = item.taskId ? allTasks.find((x) => x.id === item.taskId) : undefined
            const external = item.type === 'external'
            const done = task?.status === 'done'
            const past = item.end <= now
            const own = blockColor(item, task, projectById)
            const color = own ?? (external ? 'var(--line-strong)' : 'var(--muted)')
            return (
              <li key={item.id}>
                <button
                  type="button"
                  onClick={() => setEditing(item)}
                  data-faded={pale.has(item.id) ? '' : undefined}
                  data-past={past ? '' : undefined}
                  className={cx('flex w-full items-baseline gap-3 rounded-lg border-l-[3px] px-3 py-2 text-left text-sm', (done || past) && 'hatch-done', pale.has(item.id) && 'faded')}
                  style={{ borderColor: color, backgroundColor: external && !own ? 'color-mix(in srgb, var(--muted) 14%, var(--surface))' : `color-mix(in srgb, ${color} ${done || past ? 12 : 20}%, var(--surface))`, ['--hatch' as string]: color }}
                >
                  <span className="tnum shrink-0 text-xs text-muted">
                    {fmtTime(startMin)}–{fmtTime(endMin)}
                  </span>
                  <span className="min-w-0 flex-1 truncate font-medium">{task?.title ?? item.title}</span>
                  {done ? <span className="sr-only">{b('done')}</span> : past && <span className="sr-only">{b('past')}</span>}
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

/** The panel that arranges the day screen: which parts are shown, in which column and order. */
function Customize({ layout, hidden, name, onChange, onReset, onDone }: { layout: DayLayout; hidden: string[]; name: (widget: string) => string; onChange: (next: DayLayout) => void; onReset: () => void; onDone: () => void }) {
  const t = useTranslations('day')
  const tool = 'inline-grid size-7 place-items-center rounded-md text-muted hover:bg-surface-2 hover:text-ink disabled:opacity-30 disabled:hover:bg-transparent'
  const column = (key: Column) => (
    <div className="min-w-0">
      <h3 className="mb-1.5 text-sm font-medium text-muted">{t(key === 'main' ? 'layoutMain' : 'layoutSide')}</h3>
      <ul className="space-y-1.5" aria-label={t(key === 'main' ? 'layoutMain' : 'layoutSide')}>
        {layout[key].map((w, i) => (
          <li key={w} className="flex items-center gap-1 rounded-lg border border-line bg-bg px-2.5 py-1">
            <span className="min-w-0 flex-1 truncate text-sm">{name(w)}</span>
            <button type="button" className={tool} disabled={i === 0} onClick={() => onChange(shiftWidget(layout, w, -1))} aria-label={t('layoutUp', { name: name(w) })} title={t('layoutUp', { name: name(w) })}>
              <IconUp size={15} />
            </button>
            <button type="button" className={tool} disabled={i === layout[key].length - 1} onClick={() => onChange(shiftWidget(layout, w, 1))} aria-label={t('layoutDown', { name: name(w) })} title={t('layoutDown', { name: name(w) })}>
              <IconDown size={15} />
            </button>
            <button type="button" className={tool} onClick={() => onChange(switchColumn(layout, w))} aria-label={t('layoutSwitch', { name: name(w) })} title={t('layoutSwitch', { name: name(w) })}>
              <IconSwap size={15} />
            </button>
            <button type="button" className={tool} disabled={w === REQUIRED} onClick={() => onChange(removeWidget(layout, w))} aria-label={t('layoutHide', { name: name(w) })} title={w === REQUIRED ? t('layoutRequired') : t('layoutHide', { name: name(w) })}>
              <IconClose size={15} />
            </button>
          </li>
        ))}
        {layout[key].length === 0 && <li className="rounded-lg border border-dashed border-line px-2.5 py-2 text-sm text-muted">{t('layoutEmpty')}</li>}
      </ul>
    </div>
  )
  const toggle = (key: 'strip' | 'stats', label: string) => (
    <label className="inline-flex items-center gap-2 text-sm">
      <input type="checkbox" className="size-4 accent-[var(--accent)]" checked={layout[key]} onChange={(e) => onChange({ ...layout, [key]: e.target.checked })} />
      {label}
    </label>
  )
  return (
    <section aria-labelledby="customize-title" className="rise mb-8 rounded-2xl border border-line-strong bg-surface p-5">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h2 id="customize-title" className="text-lg font-semibold">
            {t('layoutTitle')}
          </h2>
          <p className="mt-0.5 max-w-xl text-sm text-muted">{t('layoutIntro')}</p>
        </div>
        <div className="flex gap-2">
          <Button size="sm" variant="ghost" onClick={onReset}>
            {t('layoutReset')}
          </Button>
          <Button size="sm" variant="primary" onClick={onDone}>
            {t('layoutDone')}
          </Button>
        </div>
      </div>
      <div className="mt-4 grid gap-x-8 gap-y-4 sm:grid-cols-2">
        {column('main')}
        {column('side')}
      </div>
      <div className="mt-4 flex flex-wrap items-center gap-x-6 gap-y-3 border-t border-line pt-4">
        {toggle('strip', t('layoutStrip'))}
        {toggle('stats', t('layoutStats'))}
        {hidden.length > 0 && (
          <div className="flex min-w-0 flex-wrap items-center gap-2">
            <span className="text-sm text-muted">{t('layoutAdd')}</span>
            {hidden.map((w) => (
              <button key={w} type="button" onClick={() => onChange(addWidget(layout, w))} className="inline-flex h-8 max-w-56 items-center gap-1.5 rounded-full border border-line-strong px-3 text-sm hover:bg-surface-2">
                <IconPlus size={14} className="shrink-0" />
                <span className="truncate">{name(w)}</span>
              </button>
            ))}
          </div>
        )}
      </div>
    </section>
  )
}

/** One day: what is to do, in order. Worked off as a list, or boxed into times on the timeline. */
export function DayView() {
  const t = useTranslations('day')
  const c = useTranslations('common')
  const locale = useLocale()
  const { today, tasks, entries, blocks, projects, projectById, settings, allTasks, allProjects, allBlocks, fadedTasks, fadedBlocks, collections, allCollections, locale: language } = useData()
  const ui = useAppUI()
  const now = useNow()
  const [picked, setPicked] = useState<ISODate | null>(null)
  const [filter, setFilter] = useState<Filter>('all')
  const [dragId, setDragId] = useState<string | null>(null)
  const [adding, setAdding] = useState<{ start: number; end: number } | null>(null)
  const [customizing, setCustomizing] = useState(false)
  const drop = useTimelineDrop(HOUR)
  const day = picked ?? today
  const pick = (d: ISODate) => setPicked(d === today ? null : d)
  const mode = settings.dayMode
  // Stored with every collection in mind, so hiding a space does not make the layout forget its widgets.
  // While arranging, the screen follows the clicks at once instead of waiting for the database to answer.
  const [arranged, setArranged] = useState<{ mode: typeof mode; layout: DayLayout } | null>(null)
  const layout = cleanLayout(arranged?.mode === mode ? arranged.layout : settings.dashboard?.[mode], mode, allCollections.map((x) => x.id))
  const collectionById = new Map(collections.map((x) => [x.id, x]))
  const onScreen = (w: string) => collectionOf(w) === null || collectionById.has(collectionOf(w) as string)
  const main = layout.main.filter(onScreen)
  const side = layout.side.filter(onScreen)
  const setLayout = (next: DayLayout) => {
    setArranged({ mode, layout: next })
    void repo.updateSettings({ dashboard: { ...DEFAULT_DASHBOARD, ...settings.dashboard, [mode]: next } })
  }
  const widgetName = (w: string) => (w === 'tasks' ? t('listTitle') : w === 'timeline' ? t('timeline') : w === 'agenda' ? t('agenda') : w === 'inbox' ? t('inbox') : (allCollections.find((x) => x.id === collectionOf(w))?.name ?? w))

  const match = (task: Task) => filter === 'all' || (filter === 'none' ? task.projectId === null : task.projectId === filter)
  const allOpen = openTasksOf(tasks, day)
  const allDone = doneTasksOf(tasks, day)
  const open = allOpen.filter(match)
  const done = allDone.filter(match)
  const inbox = openTasksOf(tasks, BACKLOG)
  // The hidden half of life stays in sight, pale, below what counts right now.
  const fadedDay = [...openTasksOf(fadedTasks, day), ...doneTasksOf(fadedTasks, day)]
  const fadedInbox = openTasksOf(fadedTasks, BACKLOG)
  const hiddenName = settings.space === 'work' ? c('private') : c('work')
  const tracked = trackedByTask(entries, now)
  const runningTaskId = runningEntry(entries)?.taskId
  const activeProjects = projects.filter((p) => p.status === 'active')
  const filterProject = projectById.get(filter)
  const dragTask = dragId ? tasks.find((x) => x.id === dragId) : undefined
  const dayBlocks = blocksOfDay(fadedBlocks.length ? [...blocks, ...fadedBlocks] : blocks, day)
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

  const onDragEnd = (e: DragEndEvent) => {
    const { active, over } = e
    setDragId(null)
    // Let go over the timeline: a time box at the time under the pointer, or in the nearest gap.
    if (drop.onDragEnd(e)) return
    if (!over || active.id === over.id) return
    const task = tasks.find((x) => x.id === active.id)
    if (!task) return
    if (over.data.current?.type === 'agenda') {
      // Let go over the appointments: the next free time of that day, from now on if it is today.
      const from = day === today ? Math.max(PLAN_FROM, minutesOfDay(now)) : PLAN_FROM
      const length = task.estimateMin ?? DEFAULT_BOX_MIN
      const own = ownBlock(blocks, task.id, day)?.id
      const slot = nextFreeSlot(allBlocks, [day], length, () => from, PLAN_TO, own) ?? nextFreeSlot(allBlocks, [day], length, () => from, 1440, own)
      if (slot) void boxTask(task, blocks, slot)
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

  // The parts of the screen. Which of them are shown, and where, is the user's choice.
  const widget = (w: string, alone: boolean) => {
    if (w === 'tasks') {
      return (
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
            {open.length === 0 && done.length === 0 && fadedDay.length === 0 && (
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

          {fadedDay.length > 0 && (
            <>
              <h3 className="mt-8 mb-2 text-sm font-medium text-muted">{t('fadedTitle', { space: hiddenName })}</h3>
              <ul className="space-y-2" aria-label={t('fadedTitle', { space: hiddenName })}>
                {fadedDay.map((task) => (
                  <TaskCard key={task.id} faded {...card(task)} />
                ))}
              </ul>
            </>
          )}
        </section>
      )
    }
    if (w === 'timeline') {
      return (
        <section aria-labelledby="timeline-title" className={cx('min-w-0', alone && 'lg:sticky lg:top-6')}>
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
          <TimeGrid days={[day]} hourHeight={HOUR} droppable preview={drop.preview} className={cx('h-[34rem] overflow-hidden rounded-2xl border border-line bg-surface', alone && 'lg:h-[calc(100vh-8rem)] lg:min-h-80')} />
        </section>
      )
    }
    if (w === 'agenda') return <Agenda day={day} onAdd={addBlock} />
    if (w === 'inbox') {
      return (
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
          {fadedInbox.length > 0 && (
            <ul className="mt-2 space-y-2" aria-label={t('fadedTitle', { space: hiddenName })}>
              {fadedInbox.map((task) => (
                <TaskCard key={task.id} compact faded {...card(task)} />
              ))}
            </ul>
          )}
          <div className="mt-2">
            <QuickAdd plannedFor={null} compact placeholder={t('inboxAdd')} />
          </div>
        </section>
      )
    }
    const collection = collectionById.get(collectionOf(w) ?? '')
    return collection ? <CollectionWidget collection={collection} /> : null
  }
  const columnOf = (ids: string[], sideColumn: boolean) => ids.map((w) => <div key={w} className="min-w-0">{widget(w, sideColumn && ids.length === 1)}</div>)
  // With one of the columns empty, everything stands in a single one.
  const twoColumns = main.length > 0 && side.length > 0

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
            <IconButton label={t('import')} onClick={ui.openImport} className="ml-2 border border-line-strong">
              <IconUpload size={17} />
            </IconButton>
            <IconButton label={t('customize')} onClick={() => setCustomizing((v) => !v)} aria-pressed={customizing} className={cx('border border-line-strong', customizing && 'bg-surface-2 text-ink')}>
              <IconLayout size={17} />
            </IconButton>
            <span>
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
        {(layout.strip || layout.stats) && (
        <div className="mt-6 grid items-center gap-x-8 gap-y-4 lg:grid-cols-[minmax(0,1fr)_auto]">
          {layout.strip && <WeekStrip day={day} onPick={pick} />}
          {layout.stats && (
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
          )}
        </div>
        )}
      </header>

      {customizing && (
        <Customize
          layout={layout} hidden={hiddenWidgets(layout, collections.map((x) => x.id))} name={widgetName} onChange={setLayout} onReset={() => setLayout(DEFAULT_DASHBOARD[mode])} onDone={() => {
            setCustomizing(false)
            setArranged(null)
          }}
        />
      )}

      <DndContext sensors={sensors} collisionDetection={collision} onDragStart={(e) => setDragId(String(e.active.id))}
        onDragMove={drop.onDragMove}
        onDragOver={drop.onDragOver}
        onDragEnd={onDragEnd}
        onDragCancel={() => {
          setDragId(null)
          drop.cancel()
        }}
      >
        {twoColumns ? (
          <div className={cx('grid grid-cols-[minmax(0,1fr)] gap-x-10 gap-y-8', side.includes('timeline') || side.includes('tasks') ? 'lg:grid-cols-[minmax(0,1fr)_minmax(20rem,26rem)]' : 'lg:grid-cols-[minmax(0,1fr)_22rem]')}>
            <div className="min-w-0 space-y-8">{columnOf(main, false)}</div>
            <aside className="min-w-0 space-y-5">{columnOf(side, true)}</aside>
          </div>
        ) : (
          <div className="mx-auto max-w-3xl space-y-8">{columnOf([...main, ...side], false)}</div>
        )}
        <DragOverlay>
          {dragTask &&
            (drop.preview ? (
              // Over the timeline the card shrinks to a chip above the pointer, so the landing spot stays in view.
              <div className="ml-auto w-fit max-w-64 -translate-y-full truncate rounded-lg border border-line-strong bg-surface-2 px-3 py-1.5 text-sm font-medium shadow-lg">
                <span className="mr-2 text-muted tabular-nums">{fmtTime(drop.preview.startMin)}</span>
                {dragTask.title}
              </div>
            ) : (
              <ul>
                <TaskCard {...card(dragTask)} compact={dragTask.plannedFor === null} overlay />
              </ul>
            ))}
        </DragOverlay>
      </DndContext>
      {adding && <BlockDialog draft={adding} onClose={() => setAdding(null)} />}
    </div>
  )
}
