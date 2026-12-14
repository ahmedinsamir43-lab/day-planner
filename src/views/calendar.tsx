'use client'

import { DndContext, DragOverlay, MouseSensor, pointerWithin, TouchSensor, useDraggable, useSensor, useSensors } from '@dnd-kit/core'
import { useLocale, useTranslations } from 'next-intl'
import { useState } from 'react'
import { BlockDialog } from '@/components/block-dialog'
import { useAppUI } from '@/components/app-ui'
import { IconClock, IconEdit, IconLeft, IconPlus, IconRight, IconSync } from '@/components/icons'
import { QuickAdd } from '@/components/quick-add'
import { CheckButton } from '@/components/task-card'
import { TimeGrid } from '@/components/time-grid'
import { DurationSelect } from '@/components/duration'
import { boxTask, DEFAULT_BOX_MIN, PLAN_FROM, PLAN_TO, useTimelineDrop } from '@/components/timeline-drop'
import { Button, cx, IconButton } from '@/components/ui'
import { useData } from '@/lib/data'
import { syncGoogle } from '@/lib/google-sync'
import { addDays, atMinutes, fmtDate, fmtMinutes, fmtTime, isoWeek, minutesOfDay, rangeDays, startOfWeek, weekdayLong } from '@/lib/dates'
import { BACKLOG, nextFreeSlot, openTasksOf } from '@/lib/logic'
import { repo } from '@/lib/repo'
import type { ISODate, Task } from '@/lib/types'

const HOUR = 48

/** A task on the shelf: grabbed anywhere and dragged onto the grid, or given the next free time with the clock.
    It is also edited right here: ticked, given a duration, or opened with everything it has. */
function ShelfTask({ task, onAuto, faded }: { task: Task; onAuto: (task: Task) => void; faded?: boolean }) {
  const t = useTranslations('calendar')
  const ui = useAppUI()
  const { projectById } = useData()
  const [completing, setCompleting] = useState(false)
  const { listeners, setNodeRef, isDragging } = useDraggable({ id: task.id, data: { type: 'task' } })
  const project = task.projectId ? projectById.get(task.projectId) : undefined
  const color = task.color || project?.color
  return (
    <li
      ref={setNodeRef}
      {...listeners}
      data-shelf-task={task.id}
      data-faded={faded ? '' : undefined}
      className={cx(
        'cursor-grab touch-manipulation rounded-lg border border-l-[3px] border-line bg-surface py-1.5 pr-1 pl-2 select-none [-webkit-touch-callout:none] active:cursor-grabbing max-lg:w-60 max-lg:shrink-0',
        isDragging && 'opacity-40',
        faded && 'faded',
        completing && 'is-completing',
      )}
      style={{ borderLeftColor: color ?? 'var(--line-strong)', ...(task.color ? { backgroundColor: `color-mix(in srgb, ${task.color} 11%, var(--surface))` } : null) }}
    >
      <div className="flex items-start gap-1.5">
        <CheckButton task={task} onCompleting={setCompleting} />
        <button type="button" onClick={() => ui.editTask(task.id)} title={task.title} className="mt-0.5 line-clamp-2 min-w-0 flex-1 rounded text-left text-sm leading-snug font-medium">
          <span className="strike">{task.title}</span>
        </button>
        <IconButton label={t('editTask', { title: task.title })} onClick={() => ui.editTask(task.id)} className="size-7">
          <IconEdit size={15} />
        </IconButton>
      </div>
      <div className="mt-0.5 flex items-center gap-1.5 pl-7">
        <DurationSelect task={task} />
        <span className="flex-1" />
        <IconButton label={t('autoSlot', { title: task.title })} onClick={() => onAuto(task)} className="size-7">
          <IconClock size={15} />
        </IconButton>
      </div>
    </li>
  )
}

/** The open tasks of the week that have no time yet, and the inbox: the supply for the grid beside it. */
function TaskShelf({ days, onAuto, message }: { days: ISODate[]; onAuto: (task: Task) => void; message: string | null }) {
  const t = useTranslations('calendar')
  const locale = useLocale()
  const { tasks, blocks, fadedTasks, fadedBlocks, today } = useData()
  const boxed = new Set([...blocks, ...fadedBlocks].map((b) => b.taskId).filter(Boolean))
  const pale = new Set(fadedTasks.map((x) => x.id))
  const groups = [...days.map((d) => ({ key: d, label: d === today ? t('shelfToday') : weekdayLong(d, locale) })), { key: BACKLOG, label: t('shelfInbox') }]
    // What belongs to the hidden space comes last in its group, pale.
    .map((g) => ({ ...g, tasks: [...openTasksOf(tasks, g.key), ...openTasksOf(fadedTasks, g.key)].filter((x) => !boxed.has(x.id)) }))
    .filter((g) => g.tasks.length > 0)
  return (
    // Beside the grid on wide screens. On narrow ones a strip above it that scrolls sideways, so the grid keeps its height.
    <section aria-labelledby="shelf-title" className="flex min-h-0 shrink-0 flex-col rounded-xl border border-line bg-surface-2/40 lg:w-72">
      <div className="px-3 pt-2.5 lg:pt-3">
        <h2 id="shelf-title" className="font-semibold">
          {t('shelfTitle')}
        </h2>
        <p className="mt-0.5 text-xs leading-relaxed text-muted max-lg:hidden">{t('shelfHint')}</p>
        <p className="text-xs text-muted lg:hidden">{t('shelfHintTouch')}</p>
        <p role="status" className="mt-1 text-xs font-medium empty:hidden">
          {message}
        </p>
      </div>
      <div className="mt-2 min-h-0 flex-1 px-3 pb-2 max-lg:flex max-lg:gap-4 max-lg:overflow-x-auto lg:space-y-3 lg:overflow-y-auto">
        {groups.length === 0 && <p className="text-sm text-muted">{t('shelfEmpty')}</p>}
        {groups.map((g) => (
          <div key={g.key} className="max-lg:shrink-0">
            <h3 className="mb-1 text-xs font-medium text-muted">{g.label}</h3>
            <ul className="max-lg:flex max-lg:gap-1.5 lg:space-y-1.5" aria-label={g.label}>
              {g.tasks.map((task) => (
                <ShelfTask key={task.id} task={task} onAuto={onAuto} faded={pale.has(task.id)} />
              ))}
            </ul>
          </div>
        ))}
      </div>
      {/* New tasks without leaving the calendar: they wait in the inbox until they are dragged onto a time. */}
      <div className="px-3 pb-3">
        <QuickAdd plannedFor={null} compact placeholder={t('shelfAdd')} />
      </div>
    </section>
  )
}

/** The week as an hour grid: plan blocks, enter appointments, see where the time went. */
export function CalendarView() {
  const t = useTranslations('calendar')
  const locale = useLocale()
  const { today, settings, allTasks, allBlocks } = useData()
  const [offset, setOffset] = useState(0)
  const [adding, setAdding] = useState<{ start: number; end: number } | null>(null)
  const [syncing, setSyncing] = useState<'idle' | 'busy' | 'failed'>('idle')
  const [dragId, setDragId] = useState<string | null>(null)
  const [message, setMessage] = useState<string | null>(null)
  const ui = useAppUI()
  const drop = useTimelineDrop(HOUR)
  const sensors = useSensors(useSensor(MouseSensor, { activationConstraint: { distance: 4 } }), useSensor(TouchSensor, { activationConstraint: { delay: 150, tolerance: 6 } }))
  const dragTask = dragId ? allTasks.find((x) => x.id === dragId) : undefined
  // Without a client id there is nothing to sync yet: the button then leads to the settings.
  const sync = () => {
    if (!settings.googleClientId) return ui.openSettings()
    setSyncing('busy')
    syncGoogle(settings.googleClientId, t('untitled')).then(
      () => setSyncing('idle'),
      () => setSyncing('failed'),
    )
  }
  const weekStart = addDays(startOfWeek(today, settings.weekStart), offset * 7)
  const days = rangeDays(weekStart, 7)
  const sameMonth = days[0].slice(0, 7) === days[6].slice(0, 7)
  const range = `${fmtDate(days[0], locale, sameMonth ? { day: 'numeric' } : { day: 'numeric', month: 'short' })} – ${fmtDate(days[6], locale, { day: 'numeric', month: 'long', year: 'numeric' })}`
  const addAtNextHour = () => {
    const hour = Math.min(Math.ceil((minutesOfDay(Date.now()) + 1) / 60) * 60, 1380)
    setAdding({ start: atMinutes(today, hour), end: atMinutes(today, hour + 60) })
  }

  // The next free time from now on: on the task's own day if it still has room, else on the days after.
  const autoSlot = (task: Task) => {
    const first = task.plannedFor && task.plannedFor > today ? task.plannedFor : today
    const now = minutesOfDay(Date.now())
    const length = task.estimateMin ?? DEFAULT_BOX_MIN
    // Busy is busy: appointments of the hidden space block their time as well.
    const slot = nextFreeSlot(allBlocks, rangeDays(first, 7), length, (d) => (d === today ? Math.max(PLAN_FROM, now) : PLAN_FROM), PLAN_TO)
    if (!slot) return setMessage(t('autoNone', { title: task.title }))
    void boxTask(task, allBlocks, slot)
    setMessage(t('autoDone', { title: task.title, day: slot.day === today ? t('shelfToday') : fmtDate(slot.day, locale, { weekday: 'long', day: 'numeric', month: 'short' }), time: `${fmtTime(slot.startMin)}–${fmtTime(slot.endMin)}` }))
  }

  return (
    <div className="flex h-[calc(100vh-11rem)] min-h-[32rem] flex-col max-lg:min-h-[46rem] lg:h-[calc(100vh-5.5rem)]">
      <header className="mb-5 flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="text-sm text-muted">{t('week', { week: isoWeek(days[3]) })}</p>
          <h1 className="text-3xl font-semibold tracking-tight">{range}</h1>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <IconButton label={t('prev')} onClick={() => setOffset(offset - 1)}>
            <IconLeft />
          </IconButton>
          <Button size="sm" className="whitespace-nowrap" onClick={() => setOffset(0)} disabled={offset === 0}>
            {t('thisWeek')}
          </Button>
          <IconButton label={t('next')} onClick={() => setOffset(offset + 1)}>
            <IconRight />
          </IconButton>
          <Button size="sm" className="sm:ml-2" aria-pressed={settings.calendarShelf} onClick={() => void repo.updateSettings({ calendarShelf: !settings.calendarShelf })} title={t('shelfToggle')}>
            {t('shelfTitle')}
          </Button>
          <Button size="sm" onClick={sync} disabled={syncing === 'busy'} title={syncing === 'failed' ? t('googleFailed') : t('googleHint')}>
            <IconSync size={15} />
            {syncing === 'busy' ? t('googleBusy') : syncing === 'failed' ? t('googleRetry') : 'Google'}
          </Button>
          <Button variant="primary" size="sm" onClick={addAtNextHour}>
            <IconPlus size={15} />
            {t('add')}
          </Button>
        </div>
      </header>
      <p className="mb-3 flex flex-wrap items-center gap-x-5 gap-y-1 text-xs text-muted">
        <span className="flex items-center gap-1.5">
          <span className="h-3 w-5 rounded-sm border-l-[3px] border-accent-ink bg-accent-soft" />
          {t('legendPlanned')}
        </span>
        <span className="flex items-center gap-1.5">
          <span className="h-3 w-5 rounded-sm border-l-[3px] border-line-strong bg-surface-2" />
          {t('legendExternal')}
        </span>
        <span className="flex items-center gap-1.5">
          <span className="hatch-done h-3 w-5 rounded-sm border-l-[3px] border-accent-ink" style={{ ['--hatch' as string]: 'var(--accent-ink)' }} />
          {t('legendDone')}
        </span>
        <span className="flex items-center gap-1.5">
          <span className="h-3 w-1.5 rounded-full bg-muted" />
          {t('legendTracked')}
        </span>
        <span className="hidden md:inline">{t('hint')}</span>
      </p>
      <DndContext
        sensors={sensors}
        collisionDetection={pointerWithin}
        onDragStart={(e) => {
          setDragId(String(e.active.id))
          setMessage(null)
        }}
        onDragMove={drop.onDragMove}
        onDragOver={drop.onDragOver}
        onDragEnd={(e) => {
          setDragId(null)
          drop.onDragEnd(e)
        }}
        onDragCancel={() => {
          setDragId(null)
          drop.cancel()
        }}
      >
        <div className="flex min-h-0 flex-1 gap-4 max-lg:flex-col lg:flex-row-reverse">
          {settings.calendarShelf && <TaskShelf days={days} onAuto={autoSlot} message={message} />}
          <div className="min-h-0 min-w-0 flex-1 overflow-x-auto rounded-xl border border-line bg-surface pt-3">
            <TimeGrid days={days} header droppable preview={drop.preview} hourHeight={HOUR} className="h-full min-w-[44rem]" />
          </div>
        </div>
        <DragOverlay dropAnimation={null}>
          {dragTask && (
            // Over the grid the chip steps aside, above the pointer, so the landing spot stays in view.
            <div className={cx('flex w-64 cursor-grabbing items-center gap-2 rounded-lg border border-line-strong bg-surface px-2.5 py-1.5 text-sm font-medium shadow-pop transition-transform duration-100', drop.preview && '-translate-y-full')}>
              <span className="min-w-0 flex-1 truncate">{dragTask.title}</span>
              <span className="tnum shrink-0 text-xs font-normal text-muted">{fmtMinutes(dragTask.estimateMin ?? DEFAULT_BOX_MIN)}</span>
            </div>
          )}
        </DragOverlay>
      </DndContext>
      {adding && <BlockDialog draft={adding} onClose={() => setAdding(null)} />}
    </div>
  )
}
