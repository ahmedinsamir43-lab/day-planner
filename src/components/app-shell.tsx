'use client'

import Link from 'next/link'
import { usePathname } from 'next/navigation'
import { useTranslations } from 'next-intl'
import { useState, type ReactNode } from 'react'
import { useData, useNow } from '@/lib/data'
import { fmtClock } from '@/lib/dates'
import { runningEntry, trackedByTask } from '@/lib/logic'
import { repo } from '@/lib/repo'
import type { Language, Theme } from '@/lib/types'
import { AppUIContext, type AppUI } from './app-ui'
import { IconPause, IconSettings, Logo } from './icons'
import { NAV } from './nav'
import { TaskDialog } from './task-dialog'
import { cx, Dot, IconButton, Popover, Segmented } from './ui'

const norm = (p: string) => (p.endsWith('/') ? p : p + '/')

/** The running timer, visible on every screen. */
function TimerChip() {
  const t = useTranslations('task')
  const { entries, tasks, missionById } = useData()
  const now = useNow()
  const running = runningEntry(entries)
  const task = running ? tasks.find((x) => x.id === running.taskId) : undefined
  if (!running || !task) return null
  const mission = task.missionId ? missionById.get(task.missionId) : undefined
  return (
    <div className="flex h-9 min-w-0 items-center gap-2 rounded-full border border-accent bg-accent-soft pl-3 pr-1">
      <Dot color={mission?.color} />
      <span className="hidden max-w-40 truncate text-sm md:inline">{task.title}</span>
      <span role="timer" aria-label={t('running')} className="tnum text-sm font-semibold">
        {fmtClock(trackedByTask(entries, now).get(task.id) ?? 0)}
      </span>
      <button type="button" onClick={() => void repo.stopTimer()} aria-label={t('pause')} title={t('pause')} className="grid size-7 place-items-center rounded-full bg-accent text-on-accent">
        <IconPause size={14} />
      </button>
    </div>
  )
}

function SettingsMenu() {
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
      {() => (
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
        </div>
      )}
    </Popover>
  )
}

export function AppShell({ children }: { children: ReactNode }) {
  const t = useTranslations('nav')
  const c = useTranslations('common')
  const pathname = norm(usePathname())
  const { ready, tasks } = useData()
  const [editId, setEditId] = useState<string | null>(null)
  const [selectedId, setSelectedId] = useState<string | null>(null)
  const editing = editId ? tasks.find((x) => x.id === editId) : undefined

  const ui: AppUI = { editTask: setEditId, selectedId, setSelectedId, openPalette: () => {}, openShortcuts: () => {} }

  return (
    <AppUIContext.Provider value={ui}>
      <div className="flex min-h-full flex-col">
        <header className="sticky top-0 z-20 border-b border-line bg-bg/90 backdrop-blur">
          <div className="mx-auto flex h-14 max-w-7xl items-center gap-4 px-4 lg:px-8">
            <Link href="/app/" className="flex items-center gap-2 font-semibold tracking-tight">
              <Logo />
              <span className="hidden sm:inline">Kompass</span>
            </Link>
            <nav aria-label={t('main')} className="flex min-w-0 flex-1 items-center gap-0.5 overflow-x-auto">
              {NAV.map((item) => {
                const active = item.href === '/app/' ? pathname === '/app/' : pathname.startsWith(item.href)
                return (
                  <Link key={item.key} href={item.href} aria-current={active ? 'page' : undefined} className={cx('rounded-lg px-3 py-1.5 text-sm whitespace-nowrap transition-colors', active ? 'bg-surface-2 font-semibold text-ink' : 'text-muted hover:text-ink')}>
                    {t(item.key)}
                  </Link>
                )
              })}
            </nav>
            <TimerChip />
            <SettingsMenu />
          </div>
        </header>
        <main className="mx-auto w-full max-w-7xl flex-1 px-4 py-8 lg:px-8">{ready ? children : <p className="text-muted">{c('loading')}</p>}</main>
      </div>
      {editing && <TaskDialog key={editing.id} task={editing} onClose={() => setEditId(null)} />}
    </AppUIContext.Provider>
  )
}
