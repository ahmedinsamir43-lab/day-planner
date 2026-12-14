'use client'

import { useSortable } from '@dnd-kit/sortable'
import { CSS } from '@dnd-kit/utilities'
import { useTranslations } from 'next-intl'
import { useEffect, useRef, useState, type CSSProperties, type HTMLAttributes, type Ref } from 'react'
import { fmtClock, fmtMinutes } from '@/lib/dates'
import { repo } from '@/lib/repo'
import type { Mission, Task } from '@/lib/types'
import { useAppUI } from './app-ui'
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
    <button type="button" role="checkbox" aria-checked={done} aria-label={done ? t('reopen') : t('complete')} title={done ? t('reopen') : t('complete')} onClick={toggle} className="relative grid size-8 shrink-0 place-items-center rounded-full">
      <span className="check-ring pointer-events-none absolute size-5 rounded-full border-2 border-accent opacity-0" />
      <span className="check-circle grid size-5 place-items-center rounded-full border-[1.5px] border-line-strong bg-surface [.is-completing_&]:border-accent [.is-completing_&]:bg-accent [.is-done_&]:border-accent [.is-done_&]:bg-accent">
        <svg width="12" height="12" viewBox="0 0 12 12" fill="none" aria-hidden="true">
          <path className="check-mark" d="M2.5 6.3 5 8.7l4.5-5.2" stroke="var(--on-accent)" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" />
        </svg>
      </span>
    </button>
  )
}

interface CardProps {
  task: Task
  mission?: Mission
  trackedMs: number
  running: boolean
  selected?: boolean
  /** Narrow variant for the columns of the plan screen. */
  compact?: boolean
  /** Small text next to the title, e.g. the day the task is planned for. */
  note?: string
  /** Rendered inside the drag overlay: looks lifted, takes no input. */
  overlay?: boolean
  rootRef?: Ref<HTMLLIElement>
  style?: CSSProperties
  rootProps?: HTMLAttributes<HTMLLIElement>
  handleRef?: Ref<HTMLButtonElement>
  handleProps?: HTMLAttributes<HTMLButtonElement>
  dragging?: boolean
}

export function TaskCard({ task, mission, trackedMs, running, selected, compact, note, overlay, rootRef, style, rootProps, handleRef, handleProps, dragging }: CardProps) {
  const t = useTranslations('task')
  const ui = useAppUI()
  const [completing, setCompleting] = useState(false)
  const done = task.status === 'done'
  const showTime = running || trackedMs > 0
  return (
    <li
      ref={rootRef}
      style={style}
      data-task-id={task.id}
      aria-current={selected ? 'true' : undefined}
      className={cx(
        'group relative flex items-center gap-1.5 overflow-hidden rounded-xl border py-1.5 pl-3 pr-1.5 transition-[border-color,background-color,box-shadow,opacity]',
        running ? 'border-accent bg-accent-soft' : selected ? 'border-line-strong bg-surface' : 'border-line bg-surface',
        selected && 'shadow-[0_0_0_3px_var(--accent-soft)]',
        done && !completing && 'opacity-60',
        done && 'is-done',
        completing && 'is-completing',
        dragging && 'opacity-30',
        overlay && 'shadow-pop',
      )}
      {...rootProps}
    >
      <span aria-hidden="true" className="absolute inset-y-0 left-0 w-1" style={{ background: mission?.color ?? 'var(--line-strong)' }} />
      <CheckButton task={task} onCompleting={setCompleting} />
      <button type="button" onClick={() => ui.editTask(task.id)} title={t('edit')} className={cx('min-w-0 flex-1 rounded py-1 text-left', compact ? 'text-sm leading-snug' : 'truncate')}>
        <span className="strike">{task.title}</span>
        {compact && mission && (
          <span className="mt-0.5 flex items-center gap-1.5 text-xs text-muted">
            <Dot color={mission.color} size={6} />
            <span className="truncate">{mission.title}</span>
          </span>
        )}
      </button>
      {note && <span className="shrink-0 text-xs text-muted">{note}</span>}
      {!compact && mission && (
        <span className="hidden max-w-44 items-center gap-1.5 rounded-full border border-line px-2 py-0.5 text-xs text-muted sm:inline-flex">
          <Dot color={mission.color} size={6} />
          <span className="truncate">{mission.title}</span>
        </span>
      )}
      {!compact && task.estimateMin !== null && !showTime && <span className="tnum hidden text-xs text-muted sm:inline">{fmtMinutes(task.estimateMin)}</span>}
      {showTime && (
        <span role="timer" aria-label={t('tracked')} className={cx('tnum min-w-12 text-right text-sm', running ? 'font-semibold text-ink' : 'text-muted')}>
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
          className={cx('grid size-8 shrink-0 place-items-center rounded-full transition-colors', running ? 'bg-accent text-on-accent' : 'text-muted hover:bg-surface-2 hover:text-ink')}
        >
          {running ? <IconPause size={16} /> : <IconPlay size={16} />}
        </button>
      )}
      {!done && (
        <button type="button" ref={handleRef} aria-label={t('drag')} title={t('drag')} className="grid h-8 w-6 shrink-0 cursor-grab touch-none place-items-center rounded text-line-strong hover:text-muted active:cursor-grabbing" {...handleProps}>
          <IconGrip size={16} />
        </button>
      )}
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
