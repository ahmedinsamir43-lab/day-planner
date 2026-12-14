'use client'

import Link from 'next/link'
import { useRouter, useSearchParams } from 'next/navigation'
import { useLocale, useTranslations } from 'next-intl'
import { useState } from 'react'
import { useAppUI } from '@/components/app-ui'
import { IconLeft } from '@/components/icons'
import { ProjectDialog } from '@/components/project-dialog'
import { QuickAdd } from '@/components/quick-add'
import { TaskCard } from '@/components/task-card'
import { Button } from '@/components/ui'
import { useData, useNow } from '@/lib/data'
import { addDays, dayEnd, dayStart, fmtClock, fmtDate, fmtHours, startOfWeek } from '@/lib/dates'
import { msByDay, runningEntry, trackedByTask } from '@/lib/logic'
import type { Task } from '@/lib/types'

export function ProjectDetailView() {
  const t = useTranslations('projectDetail')
  const m = useTranslations('projects')
  const locale = useLocale()
  const router = useRouter()
  const id = useSearchParams().get('id')
  const { projectById, tasks, entries, today, settings } = useData()
  const ui = useAppUI()
  const now = useNow()
  const [editing, setEditing] = useState(false)
  const project = id ? projectById.get(id) : undefined

  if (!project) {
    return (
      <div>
        <p className="text-muted">{t('notFound')}</p>
        <Link href="/app/projects/" className="mt-3 inline-block text-accent-ink underline underline-offset-2">
          {t('back')}
        </Link>
      </div>
    )
  }

  const own = tasks.filter((x) => x.projectId === project.id)
  const ownIds = new Set(own.map((x) => x.id))
  const ownEntries = entries.filter((e) => ownIds.has(e.taskId))
  const tracked = trackedByTask(ownEntries, now)
  const runningId = runningEntry(entries)?.taskId
  const days = [...msByDay(ownEntries, now)].sort((a, b) => b[0].localeCompare(a[0]))
  const totalMs = days.reduce((sum, [, ms]) => sum + ms, 0)
  const weekStart = startOfWeek(today, settings.weekStart)
  const weekMs = ownEntries.reduce((sum, e) => sum + Math.max(0, Math.min(e.end ?? now, dayEnd(addDays(weekStart, 6))) - Math.max(e.start, dayStart(weekStart))), 0)
  const maxDay = Math.max(1, ...days.map(([, ms]) => ms))

  // Planned tasks first, by day; then the backlog.
  const open = own.filter((x) => x.status === 'open').sort((a, b) => (a.plannedFor ?? '9999').localeCompare(b.plannedFor ?? '9999') || a.sortIndex - b.sortIndex)
  const done = own.filter((x) => x.status === 'done').sort((a, b) => (b.doneAt ?? 0) - (a.doneAt ?? 0))
  const note = (task: Task) => (task.plannedFor === null ? t('inbox') : task.plannedFor === today ? t('today') : fmtDate(task.plannedFor, locale, { weekday: 'short', day: 'numeric', month: 'short' }))
  const card = (task: Task) => ({ task, trackedMs: tracked.get(task.id) ?? 0, running: runningId === task.id, selected: ui.selectedId === task.id })

  return (
    <div>
      <Link href="/app/projects/" className="inline-flex items-center gap-1 text-sm text-muted hover:text-ink">
        <IconLeft size={16} />
        {t('back')}
      </Link>

      <header className="mt-4 mb-8 flex flex-wrap items-start justify-between gap-4">
        <div className="min-w-0 border-l-4 pl-4" style={{ borderColor: project.color }}>
          <div className="flex flex-wrap items-center gap-3">
            <h1 className="text-4xl font-semibold tracking-tight">{project.title}</h1>
            {project.status !== 'active' && <span className="rounded-full border border-line px-2.5 py-0.5 text-sm text-muted">{m(`status.${project.status}`)}</span>}
          </div>
          {project.description && <p className="mt-2 max-w-2xl text-muted">{project.description}</p>}
          {project.doneAt && <p className="mt-2 text-sm text-muted">{t('doneOn', { date: new Intl.DateTimeFormat(locale, { dateStyle: 'long' }).format(project.doneAt) })}</p>}
        </div>
        <Button onClick={() => setEditing(true)}>{t('edit')}</Button>
      </header>

      <dl className="mb-10 grid max-w-2xl grid-cols-3 gap-x-8 gap-y-5">
        <div>
          <dd className="tnum text-3xl font-semibold tracking-tight">{fmtHours(totalMs, locale)} h</dd>
          <dt className="text-sm text-muted">{m('hoursTotal')}</dt>
        </div>
        <div>
          <dd className="tnum text-3xl font-semibold tracking-tight">{fmtHours(weekMs, locale)} h</dd>
          <dt className="text-sm text-muted">{m('hoursWeek')}</dt>
        </div>
        <div>
          <dd className="tnum text-3xl font-semibold tracking-tight">
            {done.length}
            <span className="text-lg font-normal text-muted"> / {own.length}</span>
          </dd>
          <dt className="text-sm text-muted">{m('tasksDone')}</dt>
        </div>
      </dl>

      <div className="grid grid-cols-[minmax(0,1fr)] gap-10 lg:grid-cols-[minmax(0,1fr)_22rem]">
        <section aria-labelledby="open-title" className="min-w-0">
          <h2 id="open-title" className="mb-3 text-lg font-semibold">
            {t('openTasks')}
          </h2>
          <QuickAdd plannedFor={null} projectId={project.id} placeholder={t('addPlaceholder')} />
          <p className="mt-1.5 mb-4 text-xs text-muted">{t('addHint')}</p>
          {open.length === 0 ? (
            <p className="text-sm text-muted">{t('noOpen')}</p>
          ) : (
            <ul className="space-y-2">
              {open.map((task) => (
                <TaskCard key={task.id} {...card(task)} note={note(task)} />
              ))}
            </ul>
          )}
          {done.length > 0 && (
            <details className="mt-8">
              <summary className="cursor-pointer text-sm font-medium text-muted">{t('doneTasks', { count: done.length })}</summary>
              <ul className="mt-3 space-y-2">
                {done.map((task) => (
                  <TaskCard key={task.id} {...card(task)} />
                ))}
              </ul>
            </details>
          )}
        </section>

        <section aria-labelledby="history-title">
          <h2 id="history-title" className="mb-3 text-lg font-semibold">
            {t('history')}
          </h2>
          {days.length === 0 ? (
            <p className="text-sm text-muted">{t('historyEmpty')}</p>
          ) : (
            <ul className="space-y-2.5">
              {days.slice(0, 21).map(([day, ms]) => (
                <li key={day}>
                  <div className="flex items-baseline justify-between gap-3 text-sm">
                    <span>{fmtDate(day, locale, { weekday: 'short', day: 'numeric', month: 'short' })}</span>
                    <span className="tnum text-muted">{fmtClock(ms)}</span>
                  </div>
                  <div className="mt-1 h-1.5 rounded-full bg-surface-2">
                    <div className="h-full rounded-full" style={{ width: `${Math.max(2, (ms / maxDay) * 100)}%`, background: project.color }} />
                  </div>
                </li>
              ))}
            </ul>
          )}
        </section>
      </div>

      {editing && <ProjectDialog project={project} onClose={() => setEditing(false)} onDeleted={() => router.push('/app/projects/')} />}
    </div>
  )
}
