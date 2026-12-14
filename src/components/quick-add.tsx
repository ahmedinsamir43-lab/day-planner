'use client'

import { useTranslations } from 'next-intl'
import { useState } from 'react'
import { useData } from '@/lib/data'
import { parseQuickAdd } from '@/lib/logic'
import { repo } from '@/lib/repo'
import type { ISODate } from '@/lib/types'
import { IconInsertBottom, IconInsertTop } from './icons'
import { cx } from './ui'

/** One line to add a task. "45m" or "1,5h" at the end sets the estimate, "#name" picks a project. */
export function QuickAdd({ plannedFor, projectId = null, showInsertToggle, placeholder, compact, primary }: { plannedFor: ISODate | null; projectId?: string | null; showInsertToggle?: boolean; placeholder?: string; compact?: boolean; /** The field the N key jumps to. */ primary?: boolean }) {
  const t = useTranslations('day')
  const { projects, projectById, settings, defaultSpace } = useData()
  const [text, setText] = useState('')
  const top = settings.insertAt === 'top'

  const submit = async () => {
    const parsed = parseQuickAdd(text, projects.filter((p) => p.status === 'active'))
    if (!parsed.title) return
    setText('')
    const project = projectById.get(parsed.projectId ?? projectId ?? '')
    await repo.addTask({ title: parsed.title, plannedFor, projectId: project?.id ?? null, space: project?.space ?? parsed.space ?? defaultSpace, estimateMin: parsed.estimateMin, at: showInsertToggle ? settings.insertAt : 'bottom' })
  }

  const toggle = (at: 'top' | 'bottom', label: string, Icon: typeof IconInsertTop) => (
    <button type="button" aria-pressed={settings.insertAt === at} onClick={() => void repo.updateSettings({ insertAt: at })} title={t(at === 'top' ? 'insertTop' : 'insertBottom')} className={cx('inline-flex h-7 items-center gap-1 rounded-md px-2 text-xs', top === (at === 'top') ? 'bg-surface-2 font-medium text-ink' : 'text-muted hover:text-ink')}>
      <Icon size={13} />
      {label}
    </button>
  )

  return (
    <form
      onSubmit={(e) => {
        e.preventDefault()
        void submit()
      }}
      className={cx('flex items-center gap-1 rounded-xl border border-dashed border-line-strong pr-1.5 pl-3.5 focus-within:border-solid focus-within:border-accent-ink focus-within:bg-surface', compact ? 'h-9' : 'h-11')}
    >
      <input
        value={text}
        onChange={(e) => setText(e.target.value)}
        placeholder={placeholder ?? t('addPlaceholder')}
        aria-label={placeholder ?? t('addPlaceholder')}
        data-quick-add={primary ? '' : undefined}
        className={cx('min-w-0 flex-1 bg-transparent outline-none placeholder:text-muted', compact && 'text-sm')}
        autoComplete="off"
        enterKeyHint="done"
      />
      {showInsertToggle && (
        <span role="group" aria-label={t('insertWhere')} className="hidden shrink-0 items-center rounded-lg border border-line p-0.5 sm:flex">
          {toggle('top', t('top'), IconInsertTop)}
          {toggle('bottom', t('bottom'), IconInsertBottom)}
        </span>
      )}
    </form>
  )
}
