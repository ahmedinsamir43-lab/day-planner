'use client'

import { useLocale, useTranslations } from 'next-intl'
import { useMemo, useState } from 'react'
import { useData, useNow } from '@/lib/data'
import { fmtClock } from '@/lib/dates'
import { BACKLOG, entryMs } from '@/lib/logic'
import { repo } from '@/lib/repo'
import type { Task } from '@/lib/types'
import { IconTrash } from './icons'
import { Button, Dialog, Field, IconButton, inputClass } from './ui'

/** Editor for one task: its fields and the time tracked on it. */
export function TaskDialog({ task, onClose }: { task: Task; onClose: () => void }) {
  const t = useTranslations('task')
  const c = useTranslations('common')
  const locale = useLocale()
  const { missions, entries } = useData()
  const now = useNow()
  const [title, setTitle] = useState(task.title)
  const [missionId, setMissionId] = useState(task.missionId ?? '')
  const [estimate, setEstimate] = useState(task.estimateMin?.toString() ?? '')
  const [plannedFor, setPlannedFor] = useState(task.plannedFor ?? '')
  const [confirm, setConfirm] = useState(false)
  const own = useMemo(() => entries.filter((e) => e.taskId === task.id).sort((a, b) => b.start - a.start), [entries, task.id])
  const total = own.reduce((sum, e) => sum + entryMs(e, now), 0)
  const stamp = new Intl.DateTimeFormat(locale, { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' })
  const time = new Intl.DateTimeFormat(locale, { hour: '2-digit', minute: '2-digit' })

  const save = async () => {
    const name = title.trim()
    if (!name) return
    const min = Number(estimate)
    await repo.updateTask(task.id, { title: name, missionId: missionId || null, estimateMin: estimate.trim() && Number.isFinite(min) && min > 0 ? Math.round(min) : null })
    if ((task.plannedFor ?? '') !== plannedFor) await repo.sendTask(task.id, plannedFor || BACKLOG)
    onClose()
  }

  return (
    <Dialog title={t('dialogTitle')} onClose={onClose}>
      <form
        className="space-y-4"
        onSubmit={(e) => {
          e.preventDefault()
          void save()
        }}
      >
        <Field label={t('title')}>
          <input className={inputClass} value={title} onChange={(e) => setTitle(e.target.value)} required autoFocus />
        </Field>
        <Field label={t('mission')}>
          <select className={inputClass} value={missionId} onChange={(e) => setMissionId(e.target.value)}>
            <option value="">{c('noMission')}</option>
            {missions.map((m) => (
              <option key={m.id} value={m.id}>
                {m.title}
              </option>
            ))}
          </select>
        </Field>
        <div className="grid grid-cols-2 gap-3">
          <Field label={t('plannedFor')} hint={t('plannedHint')}>
            <input type="date" className={inputClass} value={plannedFor} onChange={(e) => setPlannedFor(e.target.value)} />
          </Field>
          <Field label={t('estimate')}>
            <input type="number" min={1} step={5} inputMode="numeric" className={inputClass} value={estimate} onChange={(e) => setEstimate(e.target.value)} />
          </Field>
        </div>

        <section aria-label={t('tracked')}>
          <div className="mb-1 flex items-baseline justify-between text-sm">
            <span className="font-medium text-muted">{t('tracked')}</span>
            <span className="tnum font-semibold">{fmtClock(total)}</span>
          </div>
          {own.length === 0 ? (
            <p className="text-sm text-muted">{t('noEntries')}</p>
          ) : (
            <ul className="max-h-36 divide-y divide-line overflow-y-auto rounded-lg border border-line">
              {own.map((e) => (
                <li key={e.id} className="flex items-center gap-3 py-1 pl-3 pr-1 text-sm">
                  <span className="tnum flex-1 text-muted">
                    {stamp.format(e.start)} – {e.end === null ? t('running') : time.format(e.end)}
                  </span>
                  <span className="tnum">{fmtClock(entryMs(e, now))}</span>
                  <IconButton label={t('deleteEntry')} disabled={e.end === null} onClick={() => void repo.deleteEntry(e.id)}>
                    <IconTrash size={15} />
                  </IconButton>
                </li>
              ))}
            </ul>
          )}
        </section>

        <div className="flex items-center justify-between gap-3 pt-1">
          <Button
            variant="danger"
            onClick={() => {
              if (!confirm) return setConfirm(true)
              void repo.deleteTask(task.id).then(onClose)
            }}
          >
            {confirm ? c('confirmDelete') : c('delete')}
          </Button>
          <div className="flex gap-2">
            <Button variant="ghost" onClick={onClose}>
              {c('cancel')}
            </Button>
            <Button variant="primary" type="submit">
              {c('save')}
            </Button>
          </div>
        </div>
      </form>
    </Dialog>
  )
}
