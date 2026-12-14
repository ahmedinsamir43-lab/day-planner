'use client'

import { useLiveQuery } from 'dexie-react-hooks'
import { useLocale, useTranslations } from 'next-intl'
import { useEffect, useMemo, useState } from 'react'
import { useData, useNow } from '@/lib/data'
import { fmtClock } from '@/lib/dates'
import { db } from '@/lib/db'
import { BACKLOG, entryMs } from '@/lib/logic'
import { repo } from '@/lib/repo'
import { PROJECT_COLORS, type Space, type Task } from '@/lib/types'
import { DurationChips } from './duration'
import { IconTrash } from './icons'
import { Button, cx, Dialog, Field, IconButton, inputClass, Segmented, Swatches } from './ui'

/** A pasted image, shown from the database. */
export function BlobImage({ blob, alt, className }: { blob: Blob; alt: string; className?: string }) {
  const [url, setUrl] = useState<string>()
  useEffect(() => {
    let live = true
    const reader = new FileReader()
    reader.onload = () => live && setUrl(String(reader.result))
    reader.readAsDataURL(blob)
    return () => {
      live = false
    }
  }, [blob])
  // eslint-disable-next-line @next/next/no-img-element -- a local blob, nothing for the image optimiser to do
  return url ? <img src={url} alt={alt} className={className} /> : null
}

/** Editor for one task: its fields, its notes and images, and the time tracked on it. */
export function TaskDialog({ task, onClose }: { task: Task; onClose: () => void }) {
  const t = useTranslations('task')
  const c = useTranslations('common')
  const locale = useLocale()
  const { allProjects, projectById, allEntries } = useData()
  const now = useNow()
  const [title, setTitle] = useState(task.title)
  const [projectId, setProjectId] = useState(task.projectId ?? '')
  const [space, setSpace] = useState<Space>(task.space)
  const [estimate, setEstimate] = useState(task.estimateMin?.toString() ?? '')
  const [plannedFor, setPlannedFor] = useState(task.plannedFor ?? '')
  const [note, setNote] = useState(task.note)
  const [color, setColor] = useState<string | null>(task.color ?? null)
  const [confirm, setConfirm] = useState(false)
  const images = useLiveQuery(() => db.attachments.where('taskId').equals(task.id).toArray(), [task.id])
  const own = useMemo(() => allEntries.filter((e) => e.taskId === task.id).sort((a, b) => b.start - a.start), [allEntries, task.id])
  const total = own.reduce((sum, e) => sum + entryMs(e, now), 0)
  const stamp = new Intl.DateTimeFormat(locale, { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' })
  const time = new Intl.DateTimeFormat(locale, { hour: '2-digit', minute: '2-digit' })
  // A task of a project lives where its project lives.
  const project = projectById.get(projectId)
  const effectiveSpace = project?.space ?? space

  const save = async () => {
    const name = title.trim()
    if (!name) return
    const min = Number(estimate)
    const estimateMin = estimate.trim() && Number.isFinite(min) && min > 0 ? Math.round(min) : null
    await repo.updateTask(task.id, { title: name, projectId: project?.id ?? null, space: effectiveSpace, note: note.trim(), color })
    // Through setDuration, so a time box the task already has takes the new length.
    if (estimateMin !== task.estimateMin) await repo.setDuration(task.id, estimateMin)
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
        <div className="grid grid-cols-2 gap-3">
          <Field label={t('project')}>
            <select className={inputClass} value={projectId} onChange={(e) => setProjectId(e.target.value)}>
              <option value="">{c('noProject')}</option>
              {allProjects
                .filter((p) => p.status !== 'done' || p.id === task.projectId)
                .map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.title}
                  </option>
                ))}
            </select>
          </Field>
          <div>
            <p className="mb-1 text-sm font-medium text-muted">{t('space')}</p>
            <div className={cx(project && 'pointer-events-none opacity-60')} title={project ? t('spaceFromProject') : undefined}>
              <Segmented<Space>
                label={t('space')}
                value={effectiveSpace}
                onChange={setSpace}
                options={[
                  { value: 'work', label: c('work') },
                  { value: 'private', label: c('private') },
                ]}
              />
            </div>
          </div>
        </div>
        <div className="grid grid-cols-2 gap-3">
          <Field label={t('plannedFor')} hint={t('plannedHint')}>
            <input type="date" className={inputClass} value={plannedFor} onChange={(e) => setPlannedFor(e.target.value)} />
          </Field>
          <Field label={t('estimate')}>
            <input type="number" min={1} step={1} inputMode="numeric" className={inputClass} value={estimate} onChange={(e) => setEstimate(e.target.value)} />
          </Field>
        </div>
        <DurationChips label={t('duration')} value={estimate.trim() ? Number(estimate) : null} onPick={(min) => setEstimate(String(min))} />
        <Swatches legend={t('color')} name="task-color" colors={PROJECT_COLORS} value={color} onChange={setColor} noneLabel={project ? t('colorOfProject') : t('colorNone')} />
        <Field label={t('note')}>
          <textarea className={cx(inputClass, 'h-20 resize-y py-2')} value={note} onChange={(e) => setNote(e.target.value)} />
        </Field>
        {images && images.length > 0 && (
          <div className="flex flex-wrap gap-2">
            {images.map((a) => (
              <BlobImage key={a.id} blob={a.blob} alt={t('image')} className="max-h-40 rounded-lg border border-line" />
            ))}
          </div>
        )}

        <section aria-label={t('tracked')}>
          <div className="mb-1 flex items-baseline justify-between text-sm">
            <span className="font-medium text-muted">{t('tracked')}</span>
            <span className="tnum font-semibold">{fmtClock(total)}</span>
          </div>
          {own.length > 0 && (
            <ul className="max-h-32 divide-y divide-line overflow-y-auto rounded-lg border border-line">
              {own.map((e) => (
                <li key={e.id} className="flex items-center gap-3 py-0.5 pr-1 pl-3 text-sm">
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
