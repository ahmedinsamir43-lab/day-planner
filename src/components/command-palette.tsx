'use client'

import { useRouter } from 'next/navigation'
import { useTranslations } from 'next-intl'
import { useEffect, useMemo, useRef, useState } from 'react'
import { useData } from '@/lib/data'
import { runningEntry } from '@/lib/logic'
import { repo } from '@/lib/repo'
import { useAppUI } from './app-ui'
import { IconSearch } from './icons'
import { NAV } from './nav'
import { cx, Dot } from './ui'

interface Command {
  id: string
  group: 'actions' | 'views' | 'missions' | 'tasks'
  label: string
  hint?: string
  color?: string | null
  run: () => void
}

const GROUPS: Command['group'][] = ['actions', 'views', 'missions', 'tasks']

/** Search and run: jump to a screen, a mission or a task, or trigger an action. */
export function CommandPalette({ onClose, onNewMission }: { onClose: () => void; onNewMission: () => void }) {
  const t = useTranslations('palette')
  const n = useTranslations('nav')
  const router = useRouter()
  const ui = useAppUI()
  const { missions, tasks, entries, missionById, settings, locale } = useData()
  const [query, setQuery] = useState('')
  const [cursor, setCursor] = useState(0)
  const dialog = useRef<HTMLDialogElement>(null)
  const list = useRef<HTMLUListElement>(null)

  useEffect(() => {
    const d = dialog.current
    if (d && !d.open) d.showModal()
  }, [])

  const commands = useMemo<Command[]>(() => {
    const running = runningEntry(entries)
    const out: Command[] = [
      { id: 'new-task', group: 'actions', label: t('newTask'), hint: 'N', run: () => ui.newTask() },
      { id: 'new-mission', group: 'actions', label: t('newMission'), run: onNewMission },
    ]
    if (running) out.push({ id: 'stop', group: 'actions', label: t('stopTimer'), run: () => void repo.stopTimer() })
    for (const theme of ['light', 'dark', 'system'] as const) {
      if (settings.theme !== theme) out.push({ id: `theme-${theme}`, group: 'actions', label: t(`theme.${theme}`), run: () => void repo.updateSettings({ theme }) })
    }
    out.push(
      locale === 'de'
        ? { id: 'lang-en', group: 'actions', label: 'Switch to English', run: () => void repo.updateSettings({ language: 'en' }) }
        : { id: 'lang-de', group: 'actions', label: 'Auf Deutsch umstellen', run: () => void repo.updateSettings({ language: 'de' }) },
    )
    out.push({ id: 'shortcuts', group: 'actions', label: t('shortcuts'), hint: '?', run: () => ui.openShortcuts() })
    NAV.forEach((item, i) => out.push({ id: `view-${item.key}`, group: 'views', label: n(item.key), hint: String(i + 1), run: () => router.push(item.href) }))
    for (const m of missions) out.push({ id: `m-${m.id}`, group: 'missions', label: m.title, color: m.color, run: () => router.push(`/app/mission/?id=${m.id}`) })
    for (const task of tasks) {
      if (task.status !== 'open') continue
      out.push({ id: `t-${task.id}`, group: 'tasks', label: task.title, color: task.missionId ? missionById.get(task.missionId)?.color : null, hint: t('taskHint'), run: () => ui.editTask(task.id) })
    }
    return out
  }, [entries, missions, tasks, missionById, settings.theme, locale, t, n, router, ui, onNewMission])

  const words = query.toLowerCase().split(/\s+/).filter(Boolean)
  const shown = commands
    .filter((c) => (words.length === 0 ? c.group === 'actions' || c.group === 'views' : words.every((w) => c.label.toLowerCase().includes(w))))
    .sort((a, b) => GROUPS.indexOf(a.group) - GROUPS.indexOf(b.group))
    .slice(0, 40)
  const at = Math.min(cursor, Math.max(0, shown.length - 1))

  const run = (c: Command | undefined) => {
    if (!c) return
    onClose()
    c.run()
  }

  useEffect(() => {
    list.current?.querySelector('[aria-selected="true"]')?.scrollIntoView({ block: 'nearest' })
  }, [at, query])

  return (
    <dialog
      ref={dialog}
      onClose={onClose}
      onClick={(e) => {
        if (e.target === dialog.current) onClose()
      }}
      aria-label={t('title')}
      className="rise mx-auto mt-[12vh] w-[calc(100vw-2rem)] max-w-xl rounded-2xl border border-line bg-surface p-0 text-ink shadow-pop"
    >
      <div className="flex items-center gap-3 border-b border-line px-4">
        <IconSearch className="shrink-0 text-muted" />
        <input
          autoFocus
          role="combobox"
          aria-expanded="true"
          aria-controls="palette-list"
          aria-activedescendant={shown[at] ? `cmd-${shown[at].id}` : undefined}
          aria-label={t('title')}
          value={query}
          onChange={(e) => {
            setQuery(e.target.value)
            setCursor(0)
          }}
          onKeyDown={(e) => {
            if (e.key === 'ArrowDown') {
              e.preventDefault()
              setCursor(Math.min(at + 1, shown.length - 1))
            } else if (e.key === 'ArrowUp') {
              e.preventDefault()
              setCursor(Math.max(at - 1, 0))
            } else if (e.key === 'Enter') {
              e.preventDefault()
              run(shown[at])
            }
          }}
          placeholder={t('placeholder')}
          className="h-13 min-w-0 flex-1 bg-transparent py-4 outline-none placeholder:text-muted"
        />
      </div>
      <ul ref={list} id="palette-list" role="listbox" aria-label={t('title')} className="max-h-[50vh] overflow-y-auto p-1.5">
        {shown.length === 0 && <li className="px-3 py-6 text-center text-sm text-muted">{t('empty')}</li>}
        {shown.map((c, i) => (
          <li key={c.id} role="presentation">
            {(i === 0 || shown[i - 1].group !== c.group) && <p className="px-2.5 pt-2.5 pb-1 text-xs font-medium text-muted">{t(`group.${c.group}`)}</p>}
            <div
              id={`cmd-${c.id}`}
              role="option"
              aria-selected={i === at}
              onClick={() => run(c)}
              onMouseMove={() => setCursor(i)}
              className={cx('flex cursor-pointer items-center gap-2.5 rounded-lg px-2.5 py-2 text-sm', i === at && 'bg-surface-2')}
            >
              {(c.group === 'missions' || c.group === 'tasks') && <Dot color={c.color} />}
              <span className="min-w-0 flex-1 truncate">{c.label}</span>
              {c.hint && <span className="shrink-0 text-xs text-muted">{c.hint}</span>}
            </div>
          </li>
        ))}
      </ul>
    </dialog>
  )
}
