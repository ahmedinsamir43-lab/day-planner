'use client'

import Link from 'next/link'
import { usePathname, useRouter } from 'next/navigation'
import { useTranslations } from 'next-intl'
import { useEffect, useLayoutEffect, useState, type ReactNode } from 'react'
import { useData, useNow } from '@/lib/data'
import { fmtClock } from '@/lib/dates'
import { pickFocusTask, runningEntry, trackedByTask } from '@/lib/logic'
import { repo } from '@/lib/repo'
import type { Language, Theme } from '@/lib/types'
import { AppUIContext, type AppUI } from './app-ui'
import { CommandPalette } from './command-palette'
import { IconPause, IconSearch, IconSettings, Logo } from './icons'
import { ModKey } from './kbd'
import { MissionDialog } from './mission-dialog'
import { NAV } from './nav'
import { ShortcutsDialog } from './shortcuts-dialog'
import { TaskDialog } from './task-dialog'
import { cx, Dot, IconButton, Popover, Segmented } from './ui'

const norm = (p: string) => (p.endsWith('/') ? p : p + '/')
const focusQuickAdd = () => document.querySelector<HTMLInputElement>('[data-quick-add]')?.focus()

/** The running timer, visible on every screen. Leads to the focus screen. */
function TimerChip() {
  const t = useTranslations('task')
  const { entries, tasks, missionById } = useData()
  const now = useNow()
  const running = runningEntry(entries)
  const task = running ? tasks.find((x) => x.id === running.taskId) : undefined
  if (!running || !task) return null
  const mission = task.missionId ? missionById.get(task.missionId) : undefined
  return (
    <div className="flex h-9 min-w-0 items-center gap-1 rounded-full border border-accent bg-accent-soft pr-1">
      <Link href="/app/focus/" className="flex min-w-0 items-center gap-2 rounded-full py-1 pl-3 pr-1">
        <Dot color={mission?.color} />
        <span className="hidden max-w-40 truncate text-sm md:inline">{task.title}</span>
        <span role="timer" aria-label={t('running')} className="tnum text-sm font-semibold">
          {fmtClock(trackedByTask(entries, now).get(task.id) ?? 0)}
        </span>
      </Link>
      <button type="button" onClick={() => void repo.stopTimer()} aria-label={t('pause')} title={t('pause')} className="grid size-7 shrink-0 place-items-center rounded-full bg-accent text-on-accent">
        <IconPause size={14} />
      </button>
    </div>
  )
}

function SettingsMenu({ onShortcuts }: { onShortcuts: () => void }) {
  const t = useTranslations('settings')
  const { settings, locale } = useData()
  return (
    <Popover
      trigger={(p) => (
        <IconButton label={t('title')} {...p}>
          <IconSettings />
        </IconButton>
      )}
    >
      {(close) => (
        <div className="w-72 space-y-4 p-2.5">
          <div>
            <p className="mb-1.5 text-sm font-medium text-muted">{t('theme')}</p>
            <Segmented<Theme>
              label={t('theme')}
              value={settings.theme}
              onChange={(theme) => void repo.updateSettings({ theme })}
              options={[
                { value: 'system', label: t('themeSystem') },
                { value: 'light', label: t('themeLight') },
                { value: 'dark', label: t('themeDark') },
              ]}
            />
          </div>
          <div>
            <p className="mb-1.5 text-sm font-medium text-muted">{t('language')}</p>
            <Segmented<Language>
              label={t('language')}
              value={locale}
              onChange={(language) => void repo.updateSettings({ language })}
              options={[
                { value: 'de', label: 'Deutsch' },
                { value: 'en', label: 'English' },
              ]}
            />
          </div>
          <div>
            <p className="mb-1.5 text-sm font-medium text-muted">{t('weekStart')}</p>
            <Segmented<'1' | '0'>
              label={t('weekStart')}
              value={String(settings.weekStart) as '1' | '0'}
              onChange={(v) => void repo.updateSettings({ weekStart: v === '1' ? 1 : 0 })}
              options={[
                { value: '1', label: t('monday') },
                { value: '0', label: t('sunday') },
              ]}
            />
          </div>
          <label className="block">
            <span className="mb-1.5 block text-sm font-medium text-muted">{t('weeklyGoal')}</span>
            <input
              type="number"
              min={1}
              max={100}
              className="h-9 w-24 rounded-lg border border-line-strong bg-surface px-2.5"
              value={settings.weeklyGoalHours}
              onChange={(e) => {
                const n = Number(e.target.value)
                if (Number.isFinite(n) && n >= 1) void repo.updateSettings({ weeklyGoalHours: Math.min(100, Math.round(n)) })
              }}
            />
          </label>
          <button
            type="button"
            className="text-sm text-accent-ink underline underline-offset-2"
            onClick={() => {
              close()
              onShortcuts()
            }}
          >
            {t('shortcuts')}
          </button>
        </div>
      )}
    </Popover>
  )
}

export function AppShell({ children }: { children: ReactNode }) {
  const t = useTranslations('nav')
  const c = useTranslations('common')
  const p = useTranslations('palette')
  const s = useTranslations('shortcuts')
  const router = useRouter()
  const pathname = norm(usePathname())
  const { ready, tasks, entries, today } = useData()
  const [editId, setEditId] = useState<string | null>(null)
  const [selectedId, setSelectedId] = useState<string | null>(null)
  const [palette, setPalette] = useState(false)
  const [shortcuts, setShortcuts] = useState(false)
  const [newMission, setNewMission] = useState(false)
  const [wantQuickAdd, setWantQuickAdd] = useState(false)
  const editing = editId ? tasks.find((x) => x.id === editId) : undefined
  const inFocus = pathname.startsWith('/app/focus/')

  const newTask = () => {
    if (pathname === '/app/') {
      focusQuickAdd()
    } else {
      setWantQuickAdd(true)
      router.push('/app/')
    }
  }

  // After "new task" from another screen: put the cursor into the field once Home is there.
  useEffect(() => {
    if (!wantQuickAdd || pathname !== '/app/' || !ready) return
    const id = requestAnimationFrame(() => {
      focusQuickAdd()
      setWantQuickAdd(false)
    })
    return () => cancelAnimationFrame(id)
  }, [wantQuickAdd, pathname, ready])

  // Re-registered after every render on purpose, and before the browser handles the next key:
  // the handler then always reads the current selection and data.
  useLayoutEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const mod = e.metaKey || e.ctrlKey
      if (mod && e.key.toLowerCase() === 'k') {
        e.preventDefault()
        setPalette(true)
        return
      }
      if (document.querySelector('dialog[open]')) return
      const el = e.target as HTMLElement
      if (el.closest('input, textarea, select, [contenteditable="true"]')) {
        if (e.key === 'Escape') el.blur()
        return
      }
      // The task the keys act on: the one in focus on the focus screen, else the keyboard cursor.
      const currentId = inFocus ? pickFocusTask(tasks, entries, today, selectedId)?.id : selectedId
      const current = currentId ? tasks.find((x) => x.id === currentId) : undefined
      if (mod && e.key === 'Enter') {
        if (current?.status === 'open') {
          e.preventDefault()
          void repo.toggleTask(current.id)
          if (current.id === selectedId) setSelectedId(null)
        }
        return
      }
      if (mod || e.altKey) return
      const onControl = el.closest('button, a, [role="button"], summary') !== null
      switch (e.key) {
        case 'n':
        case 'N':
          e.preventDefault()
          newTask()
          break
        case 'f':
        case 'F':
          router.push('/app/focus/')
          break
        case '?':
          setShortcuts(true)
          break
        case 'ArrowDown':
        case 'ArrowUp': {
          if (inFocus) break
          const ids = [...document.querySelectorAll<HTMLElement>('main [data-task-id]')].map((x) => x.dataset.taskId as string)
          if (ids.length === 0) break
          e.preventDefault()
          const i = selectedId ? ids.indexOf(selectedId) : -1
          const next = e.key === 'ArrowDown' ? (i === -1 ? 0 : Math.min(i + 1, ids.length - 1)) : i === -1 ? ids.length - 1 : Math.max(i - 1, 0)
          setSelectedId(ids[next])
          document.querySelector(`main [data-task-id="${ids[next]}"]`)?.scrollIntoView({ block: 'nearest' })
          break
        }
        case ' ':
          if (onControl || current?.status !== 'open') break
          e.preventDefault()
          void repo.toggleTimer(current.id)
          break
        case 'Enter':
          if (onControl || inFocus || !current) break
          e.preventDefault()
          setEditId(current.id)
          break
        case 'Escape':
          if (inFocus) router.push('/app/')
          else setSelectedId(null)
          break
        default: {
          const item = /^[1-9]$/.test(e.key) ? NAV[Number(e.key) - 1] : undefined
          if (item) router.push(item.href)
        }
      }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  })

  const ui: AppUI = { editTask: setEditId, selectedId, setSelectedId, newTask, openPalette: () => setPalette(true), openShortcuts: () => setShortcuts(true) }

  return (
    <AppUIContext.Provider value={ui}>
      {inFocus ? (
        <main className="min-h-full">{ready ? children : null}</main>
      ) : (
        <div className="flex min-h-full flex-col">
          <header className="sticky top-0 z-20 border-b border-line bg-bg/90 backdrop-blur">
            <div className="mx-auto flex h-14 max-w-7xl items-center gap-3 px-4 lg:px-8">
              <Link href="/app/" className="flex items-center gap-2 font-semibold tracking-tight">
                <Logo />
                <span className="hidden sm:inline">Kompass</span>
              </Link>
              <nav aria-label={t('main')} className="flex min-w-0 flex-1 items-center gap-0.5 overflow-x-auto">
                {NAV.map((item) => {
                  const active = item.href === '/app/' ? pathname === '/app/' : pathname.startsWith(item.href) || (item.key === 'missions' && pathname.startsWith('/app/mission/'))
                  return (
                    <Link key={item.key} href={item.href} aria-current={active ? 'page' : undefined} className={cx('rounded-lg px-3 py-1.5 text-sm whitespace-nowrap transition-colors', active ? 'bg-surface-2 font-semibold text-ink' : 'text-muted hover:text-ink')}>
                      {t(item.key)}
                    </Link>
                  )
                })}
              </nav>
              <TimerChip />
              <button type="button" onClick={() => setPalette(true)} aria-label={p('title')} title={p('title')} className="hidden h-9 items-center gap-2 rounded-lg border border-line px-2.5 text-sm text-muted hover:text-ink lg:inline-flex">
                <IconSearch size={15} />
                <span>{p('button')}</span>
                <span className="flex items-center gap-0.5">
                  <ModKey ctrl={s('ctrl')} />
                  <kbd className="inline-grid h-6 min-w-6 place-items-center rounded-md border border-line-strong bg-surface px-1.5 font-sans text-xs">K</kbd>
                </span>
              </button>
              <SettingsMenu onShortcuts={() => setShortcuts(true)} />
            </div>
          </header>
          <main className="mx-auto w-full max-w-7xl flex-1 px-4 py-8 lg:px-8">{ready ? children : <p className="text-muted">{c('loading')}</p>}</main>
        </div>
      )}
      {editing && <TaskDialog key={editing.id} task={editing} onClose={() => setEditId(null)} />}
      {palette && <CommandPalette onClose={() => setPalette(false)} onNewMission={() => setNewMission(true)} />}
      {shortcuts && <ShortcutsDialog onClose={() => setShortcuts(false)} />}
      {newMission && <MissionDialog onClose={() => setNewMission(false)} />}
    </AppUIContext.Provider>
  )
}
