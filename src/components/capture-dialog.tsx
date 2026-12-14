'use client'

import { useTranslations } from 'next-intl'
import { useEffect, useRef, useState } from 'react'
import { entriesFromText, type FoundEntry } from '@/lib/capture'
import { useData } from '@/lib/data'
import { atMinutes, fmtTime, parseTime } from '@/lib/dates'
import { entriesFromIcs } from '@/lib/ics'
import { readText } from '@/lib/ocr'
import { repo } from '@/lib/repo'
import type { CalendarBlock, ISODate, Space } from '@/lib/types'
import { IconCalendar, IconImage, IconPlus } from './icons'
import { BlobImage } from './task-dialog'
import { Button, cx, Dialog, inputClass, Segmented } from './ui'

/** What is taken over: a screenshot (its text is read on this device), text, or a calendar file. */
export type ImportSource = { kind: 'image'; blob: Blob } | { kind: 'text'; text: string } | { kind: 'ics'; text: string; name: string }

/** Sorts files that were pasted, dropped or picked into something the dialog can read. */
export async function sourceOfFiles(files: FileList | File[] | null | undefined): Promise<ImportSource | null> {
  const list = [...(files ?? [])]
  const ics = list.find((f) => /\.ics$/i.test(f.name) || f.type === 'text/calendar')
  if (ics) return { kind: 'ics', text: await ics.text(), name: ics.name }
  const image = list.find((f) => f.type.startsWith('image/'))
  return image ? { kind: 'image', blob: image } : null
}

interface Row {
  on: boolean
  title: string
  date: string
  start: string
  end: string
  kind: 'event' | 'task'
  /** An appointment with this title and start is already in the calendar. */
  known: boolean
}

const EMPTY_ROW = (today: ISODate): Row => ({ on: true, title: '', date: today, start: '', end: '', kind: 'task', known: false })

function toRows(found: FoundEntry[], today: ISODate, blocks: CalendarBlock[]): Row[] {
  return found.map((e) => {
    const date = e.date ?? today
    const known = e.startMin !== null && blocks.some((b) => b.title === e.title && b.start === atMinutes(date, e.startMin as number))
    return {
      on: !known && e.title !== '',
      title: e.title,
      date,
      start: e.startMin === null ? '' : fmtTime(e.startMin),
      end: e.endMin === null ? '' : fmtTime(e.endMin),
      // A time span, or a whole list of times, reads like a calendar; one line with a time is a to-do.
      kind: e.startMin !== null && (e.endMin !== null || found.length > 1) ? 'event' : 'task',
      known,
    }
  })
}

/** Takes entries over from somewhere else: a screenshot of a calendar, copied text or an .ics file
    become rows that can be checked, changed and saved in one go as appointments and tasks. */
export function CaptureDialog({ initial, onClose }: { initial: ImportSource | null; onClose: () => void }) {
  const t = useTranslations('capture')
  const c = useTranslations('common')
  const { today, allBlocks, defaultSpace } = useData()
  const parse = (s: ImportSource | null): Row[] => (s?.kind === 'text' ? toRows(entriesFromText(s.text, today), today, allBlocks) : s?.kind === 'ics' ? toRows(entriesFromIcs(s.text, today), today, allBlocks) : [])
  const [source, setSource] = useState(initial)
  const [rows, setRows] = useState<Row[]>(() => parse(initial))
  const [text, setText] = useState(initial?.kind === 'text' ? initial.text : '')
  const [status, setStatus] = useState<'reading' | 'done' | 'failed'>(initial?.kind === 'image' ? 'reading' : 'done')
  const [space, setSpace] = useState<Space>(defaultSpace)
  const [draft, setDraft] = useState('')
  const [saving, setSaving] = useState(false)
  const picker = useRef<HTMLInputElement>(null)
  const image = source?.kind === 'image' ? source.blob : null
  // The newest data without making the reading effect start over when it changes.
  const latest = useRef({ today, allBlocks })
  useEffect(() => {
    latest.current = { today, allBlocks }
  })

  useEffect(() => {
    if (!image) return
    let live = true
    readText(image)
      .then((found) => {
        if (!live) return
        setText(found.trim())
        setRows(toRows(entriesFromText(found, latest.current.today), latest.current.today, latest.current.allBlocks))
        setStatus('done')
      })
      .catch(() => {
        if (!live) return
        setRows([EMPTY_ROW(latest.current.today)])
        setStatus('failed')
      })
    return () => {
      live = false
    }
  }, [image])

  const open = (s: ImportSource | null) => {
    if (!s) return
    setSource(s)
    setRows(parse(s))
    setText(s.kind === 'text' ? s.text : '')
    setStatus(s.kind === 'image' ? 'reading' : 'done')
  }
  const patch = (i: number, p: Partial<Row>) => setRows((rs) => rs.map((r, k) => (k === i ? { ...r, ...p } : r)))
  const chosen = rows.filter((r) => r.on && r.title.trim())

  const save = async () => {
    if (chosen.length === 0 || saving) return
    setSaving(true)
    let imageKept = false
    for (const r of chosen) {
      const title = r.title.trim()
      const start = r.date ? parseTime(r.start) : null
      const end = parseTime(r.end)
      const span = (fallback: number) => ({ start: atMinutes(r.date, start as number), end: atMinutes(r.date, end !== null && end > (start as number) ? end : Math.min((start as number) + fallback, 1440)) })
      if (r.kind === 'event' && start !== null) {
        await repo.addBlock({ title, type: 'external', space, ...span(60) })
        continue
      }
      // One single task keeps the text it was read from as its note, like a clipping.
      const id = await repo.addTask({ title, plannedFor: r.date || null, space, note: chosen.length === 1 && source?.kind !== 'ics' ? text : '' })
      if (!id) continue
      if (image && !imageKept) {
        await repo.addAttachment(id, image)
        imageKept = true
      }
      if (start !== null) await repo.addBlock({ taskId: id, title, type: 'planned', space, ...span(30) })
    }
    onClose()
  }

  const pasteImage = (e: React.ClipboardEvent) => {
    if (!e.clipboardData.files.length) return
    e.preventDefault()
    void sourceOfFiles(e.clipboardData.files).then(open)
  }

  const fileInput = (
    <input
      ref={picker}
      type="file"
      accept="image/*,.ics,text/calendar"
      className="sr-only"
      tabIndex={-1}
      aria-hidden="true"
      onChange={(e) => {
        void sourceOfFiles(e.target.files).then(open)
        e.target.value = ''
      }}
    />
  )

  if (!source) {
    return (
      <Dialog title={t('title')} onClose={onClose} wide>
        <div className="space-y-4" onPaste={pasteImage}>
          <p className="text-sm text-muted">{t('intro')}</p>
          <label className="block">
            <span className="mb-1 block text-sm font-medium text-muted">{t('pasteLabel')}</span>
            <textarea className={cx(inputClass, 'h-40 resize-y py-2 text-sm')} value={draft} onChange={(e) => setDraft(e.target.value)} placeholder={t('pastePlaceholder')} autoFocus />
          </label>
          <div className="flex flex-wrap items-center gap-2">
            <Button variant="primary" disabled={!draft.trim()} onClick={() => open({ kind: 'text', text: draft })}>
              {t('readPasted')}
            </Button>
            <span className="flex-1" />
            <Button
              onClick={() => {
                if (picker.current) picker.current.accept = 'image/*'
                picker.current?.click()
              }}
            >
              <IconImage size={17} />
              {t('pickImage')}
            </Button>
            <Button
              onClick={() => {
                if (picker.current) picker.current.accept = '.ics,text/calendar'
                picker.current?.click()
              }}
            >
              <IconCalendar size={17} />
              {t('pickIcs')}
            </Button>
          </div>
          <p className="text-xs leading-relaxed text-muted">{t('tips')}</p>
          {fileInput}
        </div>
      </Dialog>
    )
  }

  const cell = 'h-9 w-full min-w-0 rounded-lg border border-line-strong bg-surface px-2 text-sm text-ink placeholder:text-muted'
  return (
    <Dialog title={t('title')} onClose={onClose} wide="xl">
      <form
        className="space-y-4"
        onPaste={pasteImage}
        onSubmit={(e) => {
          e.preventDefault()
          void save()
        }}
      >
        <div className="flex items-start gap-4">
          {image && <BlobImage blob={image} alt={t('imageAlt')} className="h-24 w-36 shrink-0 rounded-lg border border-line object-cover object-left-top max-sm:w-24" />}
          <div className="min-w-0 flex-1">
            <p role="status" className={cx('text-sm', status === 'failed' ? 'text-danger' : 'text-ink')}>
              {status === 'reading' && t('reading')}
              {status === 'failed' && t('failed')}
              {status === 'done' && t('found', { count: rows.filter((r) => r.title).length })}
            </p>
            {source.kind === 'ics' && <p className="mt-0.5 truncate text-xs text-muted">{source.name}</p>}
            {status === 'done' && source.kind === 'image' && <p className="mt-1 text-xs leading-relaxed text-muted">{t('imageHint')}</p>}
            {status === 'done' && rows.some((r) => r.known) && <p className="mt-1 text-xs text-muted">{t('knownHint')}</p>}
          </div>
        </div>

        {status !== 'reading' && (
          <ul className="max-h-[46vh] space-y-2 overflow-y-auto pr-1" aria-label={t('rows')}>
            {rows.map((r, i) => (
              <li key={i} className={cx('grid grid-cols-[auto_minmax(0,1fr)] items-center gap-2 rounded-xl border border-line p-2 sm:grid-cols-[auto_minmax(0,1fr)_8.75rem_7.5rem_7.5rem_6.5rem]', !r.on && 'opacity-55')}>
                <input type="checkbox" className="size-4 accent-[var(--accent)]" checked={r.on} onChange={(e) => patch(i, { on: e.target.checked })} aria-label={t('rowOn')} />
                <input className={cell} value={r.title} onChange={(e) => patch(i, { title: e.target.value, on: true })} placeholder={t('rowTitle')} aria-label={t('rowTitle')} />
                <input type="date" className={cx(cell, 'max-sm:col-start-2')} value={r.date} onChange={(e) => patch(i, { date: e.target.value })} aria-label={t('rowDay')} />
                <input type="time" className={cx(cell, 'max-sm:col-start-2')} value={r.start} onChange={(e) => patch(i, { start: e.target.value })} aria-label={t('rowStart')} />
                <input type="time" className={cx(cell, 'max-sm:col-start-2')} value={r.end} onChange={(e) => patch(i, { end: e.target.value })} aria-label={t('rowEnd')} />
                <select className={cx(cell, 'max-sm:col-start-2')} value={r.kind} onChange={(e) => patch(i, { kind: e.target.value as Row['kind'] })} aria-label={t('rowKind')}>
                  <option value="event">{t('kindEvent')}</option>
                  <option value="task">{t('kindTask')}</option>
                </select>
              </li>
            ))}
          </ul>
        )}

        {status !== 'reading' && (
          <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
            <Button variant="ghost" size="sm" onClick={() => setRows((rs) => [...rs, EMPTY_ROW(today)])}>
              <IconPlus size={16} />
              {t('addRow')}
            </Button>
            {source.kind !== 'ics' && text && (
              <details className="min-w-0 basis-full text-sm">
                <summary className="cursor-pointer text-muted hover:text-ink">{t('textLabel')}</summary>
                <textarea className={cx(inputClass, 'mt-2 h-28 resize-y py-2 text-sm')} value={text} onChange={(e) => setText(e.target.value)} aria-label={t('textLabel')} />
                <Button size="sm" className="mt-2" onClick={() => setRows(toRows(entriesFromText(text, today), today, allBlocks))}>
                  {t('reparse')}
                </Button>
              </details>
            )}
          </div>
        )}

        <div className="flex flex-wrap items-center justify-between gap-3 border-t border-line pt-4">
          <Segmented<Space>
            label={t('space')}
            value={space}
            onChange={setSpace}
            options={[
              { value: 'work', label: c('work') },
              { value: 'private', label: c('private') },
            ]}
          />
          <div className="flex gap-2">
            <Button variant="ghost" onClick={onClose}>
              {c('cancel')}
            </Button>
            <Button variant="primary" type="submit" disabled={chosen.length === 0 || saving || status === 'reading'}>
              {t('save', { count: chosen.length })}
            </Button>
          </div>
        </div>
        {fileInput}
      </form>
    </Dialog>
  )
}
