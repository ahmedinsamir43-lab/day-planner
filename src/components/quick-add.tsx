'use client'

import { useTranslations } from 'next-intl'
import { useState } from 'react'
import { useData } from '@/lib/data'
import { parseQuickAdd } from '@/lib/logic'
import { repo } from '@/lib/repo'
import type { ISODate } from '@/lib/types'
import { IconInsertBottom, IconInsertTop, IconPlus } from './icons'
import { cx } from './ui'

/** One line to add a task. "45m" or "1,5h" at the end sets the estimate, "#name" picks a mission. */
export function QuickAdd({ plannedFor, missionId = null, showInsertToggle, placeholder, compact }: { plannedFor: ISODate | null; missionId?: string | null; showInsertToggle?: boolean; placeholder?: string; compact?: boolean }) {
  const t = useTranslations('home')
  const { missions, settings } = useData()
  const [text, setText] = useState('')
  const top = settings.insertAt === 'top'

  const submit = async () => {
    const parsed = parseQuickAdd(text, missions.filter((m) => m.status !== 'achieved'))
    if (!parsed.title) return
    setText('')
    await repo.addTask({ title: parsed.title, plannedFor, missionId: parsed.missionId ?? missionId, estimateMin: parsed.estimateMin, at: showInsertToggle ? settings.insertAt : 'bottom' })
  }

  return (
    <form
      onSubmit={(e) => {
        e.preventDefault()
        void submit()
      }}
      className={cx('flex items-center gap-1 rounded-xl border border-dashed border-line-strong bg-transparent pl-3 pr-1.5 focus-within:border-solid focus-within:border-accent-ink focus-within:bg-surface', compact ? 'h-9' : 'h-12')}
    >
      <IconPlus size={16} className="shrink-0 text-muted" />
      <input
        value={text}
        onChange={(e) => setText(e.target.value)}
        placeholder={placeholder ?? t('addPlaceholder')}
        aria-label={placeholder ?? t('addPlaceholder')}
        data-quick-add={compact ? undefined : ''}
        className={cx('min-w-0 flex-1 bg-transparent outline-none placeholder:text-muted', compact && 'text-sm')}
        autoComplete="off"
        enterKeyHint="done"
      />
      {showInsertToggle && (
        <button
          type="button"
          onClick={() => void repo.updateSettings({ insertAt: top ? 'bottom' : 'top' })}
          aria-label={top ? t('insertTop') : t('insertBottom')}
          title={top ? t('insertTop') : t('insertBottom')}
          className="grid size-8 shrink-0 place-items-center rounded-lg text-muted hover:bg-surface-2 hover:text-ink"
        >
          {top ? <IconInsertTop size={16} /> : <IconInsertBottom size={16} />}
        </button>
      )}
    </form>
  )
}
