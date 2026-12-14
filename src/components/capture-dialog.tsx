'use client'

import { useTranslations } from 'next-intl'
import { useEffect, useRef, useState } from 'react'
import { suggestFromText } from '@/lib/capture'
import { useData } from '@/lib/data'
import { atMinutes, fmtTime, parseTime } from '@/lib/dates'
import { readText } from '@/lib/ocr'
import { repo } from '@/lib/repo'
import { BlobImage } from './task-dialog'
import { Button, cx, Dialog, Field, inputClass } from './ui'

/** A pasted screenshot becomes a task: the text in it is read on this device and offered as
    title, day and time. Nothing is saved until the user confirms, and everything can be changed. */
export function CaptureDialog({ image, onClose }: { image: Blob; onClose: () => void }) {
  const t = useTranslations('capture')
  const c = useTranslations('common')
  const { today, projects, projectById, defaultSpace } = useData()
  const [status, setStatus] = useState<'reading' | 'read' | 'failed'>('reading')
  const [title, setTitle] = useState('')
  const [date, setDate] = useState(today)
  const [time, setTime] = useState('')
  const [projectId, setProjectId] = useState('')
  const [text, setText] = useState('')
  // What the user typed while the text was still being read must not be overwritten.
  const touched = useRef(false)

  useEffect(() => {
    let live = true
    readText(image)
      .then((found) => {
        if (!live) return
        const s = suggestFromText(found, today)
        setText(found.trim())
        if (!touched.current) {
          setTitle(s.title)
          if (s.date) setDate(s.date)
          if (s.startMin !== null) setTime(fmtTime(s.startMin))
        }
        setStatus('read')
      })
      .catch(() => live && setStatus('failed'))
    return () => {
      live = false
    }
  }, [image, today])

  const save = async () => {
    const name = title.trim()
    if (!name) return
    const project = projectById.get(projectId)
    const id = await repo.addTask({ title: name, plannedFor: date || null, projectId: project?.id ?? null, space: project?.space ?? defaultSpace, note: text })
    if (!id) return
    await repo.addAttachment(id, image)
    const start = parseTime(time)
    if (date && start !== null) await repo.addBlock({ taskId: id, title: name, type: 'planned', start: atMinutes(date, start), end: atMinutes(date, Math.min(start + 30, 1440)) })
    onClose()
  }

  const edit = <T,>(set: (v: T) => void) => (v: T) => {
    touched.current = true
    set(v)
  }

  return (
    <Dialog title={t('title')} onClose={onClose} wide>
      <form
        className="grid gap-5 sm:grid-cols-[minmax(0,1fr)_minmax(0,1.1fr)]"
        onSubmit={(e) => {
          e.preventDefault()
          void save()
        }}
      >
        <div>
          <BlobImage blob={image} alt={t('imageAlt')} className="max-h-72 w-full rounded-lg border border-line object-contain" />
          <p role="status" className={cx('mt-2 text-sm', status === 'failed' ? 'text-danger' : 'text-muted')}>
            {status === 'reading' && t('reading')}
            {status === 'read' && (text ? t('read') : t('noText'))}
            {status === 'failed' && t('failed')}
          </p>
        </div>
        <div className="space-y-4">
          <Field label={t('fieldTitle')}>
            <input className={inputClass} value={title} onChange={(e) => edit(setTitle)(e.target.value)} placeholder={status === 'reading' ? t('reading') : ''} required autoFocus />
          </Field>
          <div className="grid grid-cols-2 gap-3">
            <Field label={t('fieldDay')} hint={t('dayHint')}>
              <input type="date" className={inputClass} value={date} onChange={(e) => edit(setDate)(e.target.value)} />
            </Field>
            <Field label={t('fieldTime')} hint={t('timeHint')}>
              <input type="time" className={inputClass} value={time} onChange={(e) => edit(setTime)(e.target.value)} />
            </Field>
          </div>
          <Field label={t('fieldProject')}>
            <select className={inputClass} value={projectId} onChange={(e) => setProjectId(e.target.value)}>
              <option value="">{c('noProject')}</option>
              {projects
                .filter((p) => p.status === 'active')
                .map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.title}
                  </option>
                ))}
            </select>
          </Field>
          {text && (
            <Field label={t('fieldNote')}>
              <textarea className={cx(inputClass, 'h-24 resize-y py-2 text-sm')} value={text} onChange={(e) => setText(e.target.value)} />
            </Field>
          )}
          <div className="flex justify-end gap-2 pt-1">
            <Button variant="ghost" onClick={onClose}>
              {c('cancel')}
            </Button>
            <Button variant="primary" type="submit">
              {t('save')}
            </Button>
          </div>
        </div>
      </form>
    </Dialog>
  )
}
