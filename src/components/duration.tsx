'use client'

import { useTranslations } from 'next-intl'
import { fmtMinutes } from '@/lib/dates'
import { repo } from '@/lib/repo'
import { DURATIONS, type Task } from '@/lib/types'
import { cx } from './ui'

/** The duration of a task as a small picker: one click opens the steps, one more sets it.
    A time box the task already has takes the new length. */
export function DurationSelect({ task, className }: { task: Task; className?: string }) {
  const t = useTranslations('task')
  const value = task.estimateMin
  // A duration that is not one of the steps (typed in the dialog, or drawn in the grid) stays on offer.
  const steps = value !== null && !DURATIONS.includes(value) ? [...DURATIONS, value].sort((a, b) => a - b) : DURATIONS
  return (
    <select
      aria-label={t('duration')}
      title={t('duration')}
      value={value ?? ''}
      onChange={(e) => void repo.setDuration(task.id, e.target.value ? Number(e.target.value) : null)}
      // Inside something draggable, picking must not start a drag.
      onMouseDown={(e) => e.stopPropagation()}
      onTouchStart={(e) => e.stopPropagation()}
      onKeyDown={(e) => e.stopPropagation()}
      className={cx(
        'tnum h-6 shrink-0 cursor-pointer appearance-none rounded-full border bg-transparent px-2 text-center text-xs whitespace-nowrap [field-sizing:content] hover:border-line-strong hover:text-ink',
        value === null ? 'border-dashed border-line-strong text-muted' : 'border-line text-muted',
        className,
      )}
    >
      <option value="">{value === null ? t('durationAdd') : t('durationNone')}</option>
      {steps.map((min) => (
        <option key={min} value={min}>
          {fmtMinutes(min)}
        </option>
      ))}
    </select>
  )
}

/** The same steps as a row of buttons, for forms that keep the value themselves. */
export function DurationChips({ value, onPick, label }: { value: number | null; onPick: (minutes: number) => void; label: string }) {
  return (
    <div role="group" aria-label={label} className="flex flex-wrap gap-1">
      {DURATIONS.map((min) => (
        <button
          key={min}
          type="button"
          aria-pressed={value === min}
          onClick={() => onPick(min)}
          className={cx('tnum h-7 rounded-full border px-2 text-xs', value === min ? 'border-ink bg-ink font-medium text-bg' : 'border-line-strong text-muted hover:text-ink')}
        >
          {fmtMinutes(min)}
        </button>
      ))}
    </div>
  )
}
