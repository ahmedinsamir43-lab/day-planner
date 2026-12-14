'use client'

import { useSortable } from '@dnd-kit/sortable'
import { CSS } from '@dnd-kit/utilities'
import { useTranslations } from 'next-intl'
import { useEffect, useRef, useState, type CSSProperties, type HTMLAttributes, type Ref } from 'react'
import { fmtClock, fmtMinutes } from '@/lib/dates'
import { repo } from '@/lib/repo'
import type { Project, Task } from '@/lib/types'
import { useAppUI } from './app-ui'
import { DurationSelect } from './duration'
import { IconGrip, IconPause, IconPlay } from './icons'
import { cx, Dot } from './ui'

const COMPLETE_MS = 430

/** The round tick box. Ticking plays the tick moment first and only then moves the task. */
export function CheckButton({ task, onCompleting }: { task: Task; onCompleting?: (on: boolean) => void }) {
  const t = useTranslations('task')
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined)
  useEffect(() => () => clearTimeout(timer.current), [])
  const done = task.status === 'done'
  const toggle = () => {
    if (done || matchMedia('(prefers-reduced-motion: reduce)').matches) {
      void repo.toggleTask(task.id)
      return
    }
    onCompleting?.(true)
    timer.current = setTimeout(() => {
      void repo.toggleTask(task.id).then(() => onCompleting?.(false))
    }, COMPLETE_MS)
  }
  return (
    <button type="button" role="checkbox" aria-checked={done} aria-label={done ? t('reopen') : t('complete')} title={done ? t('reopen') : t('complete')} onClick={toggle} className="relative -m-1 grid size-8 shrink-0 place-items-center rounded-full">
      <span className="check-ring pointer-events-none absolute size-5 rounded-full border-2 border-accent opacity-0" />
      <span className="check-circle grid size-5 place-items-center rounded-full border-[1.5px] border-line-strong [.is-completing_&]:border-accent [.is-completing_&]:bg-accent [.is-done_&]:border-accent [.is-done_&]:bg-accent">
        <svg width="12" height="12" viewBox="0 0 12 12" fill="none" aria-hidden="true">
          <path className="check-mark" d="M2.5 6.3 5 8.7l4.5-5.2" stroke="var(--on-accent)" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" />
        </svg>
      </span>
    </button>
  )
}

interface CardProps {
  task: Task
  project?: Project
  trackedMs: number
  running: boolean
  selected?: boolean
  /** Narrow variant for columns and side panels. */
  compact?: boolean
  /** Small text in the second line, e.g. the time a task is boxed for or the day it is planned. */
  note?: string
  /** Belongs to the hidden space: still there and usable, but pale until the pointer or the keyboard reaches it. */
  faded?: boolean
  /** Rendered inside the drag overlay: looks lifted, takes no input. */
  overlay?: boolean
  rootRef?: Ref<HTMLLIElement>
  style?: CSSProperties
  handleRef?: Ref<HTMLButtonElement>
  handleProps?: HTMLAttributes<HTMLButtonElement>
  dragging?: boolean
}

/** A task: the title on the first line; below it the tick box, its project, the time and the timer. */
export function TaskCard({ task, project, trackedMs, running, selected, compact, note, faded, overlay, rootRef, style, handleRef, handleProps, dragging }: CardProps) {
  const t = useTranslations('task')
  const ui = useAppUI()
  const [completing, setCompleting] = useState(false)
  const done = task.status === 'done'
  const showTime = running || trackedMs > 0
  // Its own colour first, otherwise the one of its project.
  const color = task.color || project?.color
  return (
    <li
      ref={rootRef}
      // A colour of its own tints the whole card, so it stands out in the list.
      style={{ ...style, ['--hatch' as string]: color ?? 'var(--muted)', ...(task.color && !running ? { backgroundColor: `color-mix(in srgb, ${task.color} 11%, var(--surface))` } : null) }}
      data-task-id={task.id}
      data-faded={faded ? '' : undefined}
      aria-current={selected ? 'true' : undefined}
      className={cx(
        'group relative overflow-hidden rounded-xl border transition-[border-color,background-color,box-shadow,opacity]',
        compact ? 'py-2 pr-1.5 pl-3.5' : 'py-2.5 pr-2 pl-4',
        running ? 'border-accent bg-accent-soft' : selected ? 'border-line-strong bg-surface' : 'border-line bg-surface',
        selected && 'shadow-[0_0_0_3px_var(--accent-soft)]',
        done && !completing && !faded && 'hatch-done opacity-70',
        done && !completing && faded && 'hatch-done',
        faded && 'faded',
        done && 'is-done',
        completing && 'is-completing',
        dragging && 'opacity-30',
        overlay && 'shadow-pop',
      )}
    >
      <span aria-hidden="true" data-task-color={color ?? ''} className={cx('absolute inset-y-2 left-1 rounded-full', task.color ? 'w-1' : 'w-[3px]')} style={{ background: color ?? 'var(--line-strong)' }} />
      <div className="flex items-start gap-1">
        <button type="button" onClick={() => ui.editTask(task.id)} title={t('edit')} className={cx('min-w-0 flex-1 rounded text-left font-medium', compact ? 'text-sm leading-snug' : 'leading-snug')}>
          <span className="strike">{task.title}</span>
        </button>
        {!done && !faded && (
          <button type="button" ref={handleRef} aria-label={t('drag')} title={t('drag')} className="-my-0.5 grid size-7 shrink-0 cursor-grab touch-none place-items-center rounded text-line-strong hover:text-muted active:cursor-grabbing" {...handleProps}>
            <IconGrip size={16} />
          </button>
        )}
      </div>
      <div className={cx('flex min-h-7 items-center gap-2', compact ? 'mt-1' : 'mt-1.5')}>
        <CheckButton task={task} onCompleting={setCompleting} />
        {project && (
          <span className={cx('inline-flex min-w-0 shrink items-center gap-1.5 rounded-full border border-line px-2 py-0.5 text-xs text-muted', compact ? 'max-w-28' : 'max-w-48')}>
            <Dot color={project.color} size={6} />
            <span className="truncate">{project.title}</span>
          </span>
        )}
        {note && <span className="tnum shrink-0 text-xs whitespace-nowrap text-muted">{note}</span>}
        {/* An open task: its duration is a picker. A narrow card with a running clock has no room for both. */}
        {!done && !overlay && !(compact && showTime) && <DurationSelect task={task} />}
        {(done || overlay) && !showTime && task.estimateMin !== null && <span className="tnum shrink-0 text-xs whitespace-nowrap text-muted">{fmtMinutes(task.estimateMin)}</span>}
        {showTime && (
          <span role="timer" aria-label={t('tracked')} className={cx('tnum shrink-0 text-sm', running ? 'font-semibold text-ink' : 'text-muted')}>
            {fmtClock(trackedMs)}
          </span>
        )}
        {!done && (
          <button
            type="button"
            onClick={() => void repo.toggleTimer(task.id)}
            aria-label={running ? t('pause') : t('start')}
            title={running ? t('pause') : t('start')}
            aria-pressed={running}
            className={cx('grid size-7 shrink-0 place-items-center rounded-full transition-colors', running ? 'bg-accent text-on-accent' : 'text-muted hover:bg-surface-2 hover:text-ink')}
          >
            {running ? <IconPause size={14} /> : <IconPlay size={14} />}
          </button>
        )}
      </div>
    </li>
  )
}

/** A task card that can be dragged by its handle, with the keyboard too. */
export function SortableTaskCard(props: Omit<CardProps, 'rootRef' | 'style' | 'handleRef' | 'handleProps' | 'dragging' | 'overlay'> & { listKey: string }) {
  const { attributes, listeners, setNodeRef, setActivatorNodeRef, transform, transition, isDragging } = useSortable({ id: props.task.id, data: { type: 'task', listKey: props.listKey } })
  return (
    <TaskCard
      {...props}
      rootRef={setNodeRef}
      style={{ transform: CSS.Translate.toString(transform), transition }}
      handleRef={setActivatorNodeRef}
      handleProps={{ ...attributes, ...listeners }}
      dragging={isDragging}
    />
  )
}
