'use client'

import Link from 'next/link'
import { useTranslations } from 'next-intl'
import { useAppUI } from '@/components/app-ui'
import { IconCheck, IconClose, IconPause, IconPlay, Wordmark } from '@/components/icons'
import { Kbd, ModKey } from '@/components/kbd'
import { Dot } from '@/components/ui'
import { useData, useNow } from '@/lib/data'
import { fmtClock, fmtMinutes } from '@/lib/dates'
import { pickFocusTask, runningEntry, trackedByTask } from '@/lib/logic'
import { repo } from '@/lib/repo'

/** Full window, one task, one timer, one way out: finishing it. */
export function FocusView() {
  const t = useTranslations('focus')
  const s = useTranslations('shortcuts')
  const c = useTranslations('common')
  const { tasks, entries, today, projectById } = useData()
  const ui = useAppUI()
  const now = useNow(250)
  const task = pickFocusTask(tasks, entries, today, ui.selectedId)
  const running = task !== undefined && runningEntry(entries)?.taskId === task.id
  const project = task?.projectId ? projectById.get(task.projectId) : undefined
  const tracked = task ? (trackedByTask(entries, now).get(task.id) ?? 0) : 0

  return (
    <div className="flex min-h-screen flex-col">
      <div className="flex items-center justify-between px-5 py-4 text-muted">
        <span className="flex items-baseline gap-3 text-sm">
          <Wordmark className="text-base text-ink" />
          {t('label')}
        </span>
        <Link href="/app/" aria-label={t('leave')} title={t('leave')} className="flex items-center gap-2 rounded-lg px-2 py-1 text-sm hover:text-ink">
          <Kbd>Esc</Kbd>
          <IconClose />
        </Link>
      </div>

      {task ? (
        <div key={task.id} className="rise mx-auto flex w-full max-w-3xl flex-1 flex-col items-center justify-center px-6 pb-24 text-center">
          <p className="flex items-center gap-2 text-muted">
            <Dot color={project?.color} size={10} />
            {project ? project.title : c('noProject')}
          </p>
          <h1 className="mt-4 text-4xl leading-tight font-semibold tracking-tight text-balance md:text-5xl">{task.title}</h1>
          <p role="timer" aria-live="off" aria-label={t('timer')} className="tnum mt-10 text-7xl font-semibold tracking-tight md:text-9xl">
            {fmtClock(tracked)}
          </p>
          <p className="tnum mt-3 h-6 text-muted">{task.estimateMin !== null && t('estimate', { time: fmtMinutes(task.estimateMin) })}</p>
          <div className="mt-10 flex flex-wrap items-center justify-center gap-3">
            <button
              type="button"
              onClick={() => void repo.toggleTimer(task.id)}
              aria-pressed={running}
              className="inline-flex h-14 min-w-44 items-center justify-center gap-3 rounded-full bg-accent px-7 text-lg font-semibold text-on-accent hover:brightness-95"
            >
              {running ? <IconPause size={20} /> : <IconPlay size={20} />}
              {running ? t('pause') : tracked > 0 ? t('resume') : t('start')}
            </button>
            <button
              type="button"
              onClick={() => {
                void repo.toggleTask(task.id)
                if (ui.selectedId === task.id) ui.setSelectedId(null)
              }}
              className="inline-flex h-14 items-center justify-center gap-3 rounded-full border border-line-strong bg-surface px-7 text-lg font-semibold hover:bg-surface-2"
            >
              <IconCheck size={20} />
              {t('complete')}
            </button>
          </div>
          <p className="mt-6 flex items-center gap-1.5 text-sm text-muted">
            <Kbd>{s('space')}</Kbd>
            <span className="mr-3">{t('hintTimer')}</span>
            <ModKey ctrl={s('ctrl')} />
            <Kbd>↵</Kbd>
            <span>{t('hintComplete')}</span>
          </p>
        </div>
      ) : (
        <div className="mx-auto flex max-w-md flex-1 flex-col items-center justify-center px-6 pb-24 text-center">
          <h1 className="text-3xl font-semibold tracking-tight">
            <span className="accent-serif text-accent-ink">{t('emptyAccent')}</span> {t('emptyTitle')}
          </h1>
          <p className="mt-3 text-muted">{t('emptyText')}</p>
          <Link href="/app/" className="mt-6 inline-flex h-10 items-center rounded-lg bg-accent px-4 font-medium text-on-accent">
            {t('back')}
          </Link>
        </div>
      )}
    </div>
  )
}
