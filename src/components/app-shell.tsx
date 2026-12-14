'use client'

import Link from 'next/link'
import { usePathname, useRouter } from 'next/navigation'
import { useTranslations } from 'next-intl'
import { useEffect, useLayoutEffect, useRef, useState, type ReactNode } from 'react'
import { useData, useNow } from '@/lib/data'
import { fmtClock } from '@/lib/dates'
import { pickFocusTask, runningEntry, trackedByTask } from '@/lib/logic'
import { repo } from '@/lib/repo'
import type { Space } from '@/lib/types'
import { AppUIContext, type AppUI } from './app-ui'
import { CaptureDialog } from './capture-dialog'
import { CommandPalette } from './command-palette'
import { IconImage, IconKeyboard, IconPause, IconPlus, IconSearch, IconSettings, Wordmark } from './icons'
import { Kbd, ModKey } from './kbd'
import { NAV } from './nav'
import { ProjectDialog } from './project-dialog'
import { SettingsDialog } from './settings-dialog'
import { ShortcutsDialog } from './shortcuts-dialog'
import { TaskDialog } from './task-dialog'
import { cx, Dot, IconButton } from './ui'

const norm = (p: string) => (p.endsWith('/') ? p : p + '/')
const focusQuickAdd = () => document.querySelector<HTMLInputElement>('[data-quick-add]')?.focus()
const imageOf = (files: FileList | undefined | null): File | undefined => [...(files ?? [])].find((f) => f.type.startsWith('image/'))

/** Work, private, or both: decides what every screen shows and where new things go. */
function SpaceSwitch({ className }: { className?: string }) {
  const c = useTranslations('common')
  const { settings } = useData()
  const options: Array<{ value: Space | 'all'; label: string }> = [
    { value: 'work', label: c('work') },
    { value: 'private', label: c('private') },
    { value: 'all', label: c('all') },
  ]
  return (
    <div role="group" aria-label={c('space')} className={cx('grid grid-cols-3 rounded-lg bg-surface-2 p-0.5', className)}>
      {options.map((o) => (
        <button key={o.value} type="button" aria-pressed={settings.space === o.value} onClick={() => void repo.updateSettings({ space: o.value })} className={cx('h-7 rounded-md px-2 text-sm transition-colors', settings.space === o.value ? 'bg-surface font-medium text-ink shadow-sm' : 'text-muted hover:text-ink')}>
          {o.label}
        </button>
      ))}
    </div>
  )
}

/** The running timer, visible on every screen, whatever the space. Leads to the focus screen. */
function TimerChip({ wide }: { wide?: boolean }) {
  const t = useTranslations('task')
  const { allEntries, allTasks, projectById } = useData()
  const now = useNow()
  const running = runningEntry(allEntries)
  const task = running ? allTasks.find((x) => x.id === running.taskId) : undefined
  if (!running || !task) return null
  const project = task.projectId ? projectById.get(task.projectId) : undefined
  return (
    <div className={cx('flex min-w-0 items-center gap-1 border border-accent bg-accent-soft pr-1', wide ? 'h-11 rounded-xl' : 'h-9 rounded-full')}>
      <Link href="/app/focus/" className="flex min-w-0 flex-1 items-center gap-2 rounded-full py-1 pr-1 pl-3">
        <Dot color={project?.color} />
        {wide && <span className="min-w-0 flex-1 truncate text-sm">{task.title}</span>}
        <span role="timer" aria-label={t('running')} className="tnum text-sm font-semibold">
          {fmtClock(trackedByTask(allEntries, now).get(task.id) ?? 0)}
        </span>
      </Link>
      <button type="button" onClick={() => void repo.stopTimer()} aria-label={t('pause')} title={t('pause')} className="grid size-7 shrink-0 place-items-center rounded-full bg-accent text-on-accent">
        <IconPause size={14} />
      </button>
    </div>
  )
}

export function AppShell({ children }: { children: ReactNode }) {
  const t = useTranslations('nav')
  const c = useTranslations('common')
  const s = useTranslations('shortcuts')
  const router = useRouter()
  const pathname = norm(usePathname())
  const { ready, tasks, allTasks, entries, projects, settings, today } = useData()
  const [editId, setEditId] = useState<string | null>(null)
  const [selectedId, setSelectedId] = useState<string | null>(null)
  const [palette, setPalette] = useState(false)
  const [shortcuts, setShortcuts] = useState(false)
  const [settingsOpen, setSettingsOpen] = useState(false)
  const [newProject, setNewProject] = useState(false)
  const [capture, setCapture] = useState<Blob | null>(null)
  const [wantQuickAdd, setWantQuickAdd] = useState(false)
  const picker = useRef<HTMLInputElement>(null)
  const editing = editId ? allTasks.find((x) => x.id === editId) : undefined
  const inFocus = pathname.startsWith('/app/focus/')
  const activeProjects = projects.filter((p) => p.status === 'active')

  const newTask = () => {
    if (pathname === '/app/') {
      focusQuickAdd()
    } else {
      setWantQuickAdd(true)
      router.push('/app/')
    }
  }

  // After "new task" from another screen: put the cursor into the field once the day is there.
  useEffect(() => {
    if (!wantQuickAdd || pathname !== '/app/' || !ready) return
    const id = requestAnimationFrame(() => {
      focusQuickAdd()
      setWantQuickAdd(false)
    })
    return () => cancelAnimationFrame(id)
  }, [wantQuickAdd, pathname, ready])

  // A screenshot pasted or dropped anywhere becomes the draft of a task.
  useEffect(() => {
    const busy = () => document.querySelector('dialog[open]') !== null
    const onPaste = (e: ClipboardEvent) => {
      const image = imageOf(e.clipboardData?.files)
      if (!image || busy()) return
      e.preventDefault()
      setCapture(image)
    }
    const hasFiles = (e: DragEvent) => e.dataTransfer?.types.includes('Files') ?? false
    const onDragOver = (e: DragEvent) => {
      if (hasFiles(e)) e.preventDefault()
    }
    const onDrop = (e: DragEvent) => {
      if (!hasFiles(e)) return
      e.preventDefault()
      const image = imageOf(e.dataTransfer?.files)
      if (image && !busy()) setCapture(image)
    }
    window.addEventListener('paste', onPaste)
    window.addEventListener('dragover', onDragOver)
    window.addEventListener('drop', onDrop)
    return () => {
      window.removeEventListener('paste', onPaste)
      window.removeEventListener('dragover', onDragOver)
      window.removeEventListener('drop', onDrop)
    }
  }, [])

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
        case 't':
        case 'T':
          void repo.updateSettings({ dayMode: settings.dayMode === 'list' ? 'timebox' : 'list' })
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

  const ui: AppUI = {
    editTask: setEditId,
    selectedId,
    setSelectedId,
    newTask,
    newProject: () => setNewProject(true),
    openPalette: () => setPalette(true),
    openShortcuts: () => setShortcuts(true),
    openSettings: () => setSettingsOpen(true),
  }

  const isActive = (item: (typeof NAV)[number]) => (item.href === '/app/' ? pathname === '/app/' : pathname.startsWith(item.href) || (item.key === 'projects' && pathname.startsWith('/app/project/')))
  const railButton = 'flex h-9 w-full items-center gap-3 rounded-lg px-2.5 text-left text-sm text-muted transition-colors hover:bg-surface-2 hover:text-ink'

  return (
    <AppUIContext.Provider value={ui}>
      {inFocus ? (
        <main className="min-h-full">{ready ? children : null}</main>
      ) : (
        <div className="min-h-full lg:pl-60">
          <aside className="fixed inset-y-0 left-0 z-20 hidden w-60 flex-col border-r border-line bg-sidebar lg:flex">
            <div className="px-4 pt-5 pb-4">
              <Link href="/app/" className="inline-block rounded text-xl">
                <Wordmark />
              </Link>
            </div>
            <div className="space-y-2 px-3">
              <SpaceSwitch />
              <button type="button" onClick={() => setPalette(true)} className="flex h-9 w-full items-center gap-2.5 rounded-lg border border-line px-2.5 text-sm text-muted hover:text-ink">
                <IconSearch size={15} />
                <span className="flex-1 text-left">{t('search')}</span>
                <span className="flex items-center gap-0.5">
                  <ModKey ctrl={s('ctrl')} />
                  <Kbd>K</Kbd>
                </span>
              </button>
            </div>
            <nav aria-label={t('main')} className="mt-4 space-y-0.5 px-3">
              {NAV.map((item) => {
                const active = isActive(item)
                return (
                  <Link key={item.key} href={item.href} aria-current={active ? 'page' : undefined} className={cx('flex h-9 items-center gap-3 rounded-lg px-2.5 text-sm transition-colors', active ? 'bg-surface-2 font-semibold text-ink' : 'text-muted hover:bg-surface-2 hover:text-ink')}>
                    <item.Icon size={17} className={active ? 'text-accent-ink' : undefined} />
                    {t(item.key)}
                  </Link>
                )
              })}
            </nav>
            <div className="mt-6 flex min-h-0 flex-1 flex-col px-3">
              <div className="flex items-center justify-between pr-0.5 pl-2.5">
                <h2 className="text-xs font-medium text-muted">{t('projects')}</h2>
                <IconButton label={t('newProject')} onClick={() => setNewProject(true)} className="size-7">
                  <IconPlus size={15} />
                </IconButton>
              </div>
              <ul className="mt-1 min-h-0 flex-1 space-y-0.5 overflow-y-auto">
                {activeProjects.map((p) => {
                  const open = tasks.filter((x) => x.projectId === p.id && x.status === 'open').length
                  return (
                    <li key={p.id}>
                      <Link href={`/app/project/?id=${p.id}`} className="flex h-8 items-center gap-3 rounded-lg px-2.5 text-sm text-muted transition-colors hover:bg-surface-2 hover:text-ink">
                        <span className="grid w-[17px] place-items-center">
                          <Dot color={p.color} />
                        </span>
                        <span className="min-w-0 flex-1 truncate">{p.title}</span>
                        {open > 0 && <span className="tnum text-xs">{open}</span>}
                      </Link>
                    </li>
                  )
                })}
                {activeProjects.length === 0 && <li className="px-2.5 py-1 text-xs text-muted">{t('noProjects')}</li>}
              </ul>
            </div>
            <div className="space-y-0.5 border-t border-line p-3">
              <div className="pb-1.5 empty:hidden">
                <TimerChip wide />
              </div>
              <button type="button" className={railButton} onClick={() => picker.current?.click()} title={t('captureHint')}>
                <IconImage size={17} />
                {t('capture')}
              </button>
              <button type="button" className={railButton} onClick={() => setShortcuts(true)}>
                <IconKeyboard size={17} />
                <span className="flex-1">{t('shortcuts')}</span>
                <Kbd>?</Kbd>
              </button>
              <button type="button" className={railButton} onClick={() => setSettingsOpen(true)}>
                <IconSettings size={17} />
                {t('settings')}
              </button>
            </div>
          </aside>

          <header className="sticky top-0 z-20 flex h-14 items-center gap-2 border-b border-line bg-bg/90 px-4 backdrop-blur lg:hidden">
            <Link href="/app/" className="rounded text-lg">
              <Wordmark />
            </Link>
            <span className="flex-1" />
            <TimerChip />
            <SpaceSwitch className="w-44 shrink-0 max-[380px]:w-36" />
            <IconButton label={t('search')} onClick={() => setPalette(true)} className="max-sm:hidden">
              <IconSearch />
            </IconButton>
            <IconButton label={t('settings')} onClick={() => setSettingsOpen(true)}>
              <IconSettings />
            </IconButton>
          </header>

          <main className="mx-auto w-full max-w-[82rem] px-4 pt-6 pb-24 sm:px-6 lg:px-10 lg:pt-9 lg:pb-12">{ready ? children : <p className="text-muted">{c('loading')}</p>}</main>

          <nav aria-label={t('main')} className="fixed inset-x-0 bottom-0 z-20 flex border-t border-line bg-bg/95 pb-[env(safe-area-inset-bottom)] backdrop-blur lg:hidden">
            {NAV.map((item) => {
              const active = isActive(item)
              return (
                <Link key={item.key} href={item.href} aria-current={active ? 'page' : undefined} className={cx('flex min-w-0 flex-1 flex-col items-center gap-0.5 py-2 text-[11px]', active ? 'font-semibold text-ink' : 'text-muted')}>
                  <item.Icon size={20} className={active ? 'text-accent-ink' : undefined} />
                  <span className="max-w-full truncate px-0.5">{t(item.key)}</span>
                </Link>
              )
            })}
          </nav>
        </div>
      )}
      <input
        ref={picker}
        type="file"
        accept="image/*"
        className="sr-only"
        tabIndex={-1}
        aria-hidden="true"
        onChange={(e) => {
          const image = imageOf(e.target.files)
          if (image) setCapture(image)
          e.target.value = ''
        }}
      />
      {editing && <TaskDialog key={editing.id} task={editing} onClose={() => setEditId(null)} />}
      {palette && <CommandPalette onClose={() => setPalette(false)} onCapture={() => picker.current?.click()} />}
      {shortcuts && <ShortcutsDialog onClose={() => setShortcuts(false)} />}
      {settingsOpen && <SettingsDialog onClose={() => setSettingsOpen(false)} />}
      {newProject && <ProjectDialog onClose={() => setNewProject(false)} />}
      {capture && <CaptureDialog image={capture} onClose={() => setCapture(null)} />}
    </AppUIContext.Provider>
  )
}
