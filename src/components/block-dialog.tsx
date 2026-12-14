'use client'

import { useTranslations } from 'next-intl'
import { useState } from 'react'
import { useData } from '@/lib/data'
import { atMinutes, fmtMinutes, fmtTime, minutesOfDay, parseTime, toISO } from '@/lib/dates'
import { repo } from '@/lib/repo'
import { PROJECT_COLORS, type CalendarBlock } from '@/lib/types'
import { DurationChips } from './duration'
import { Button, Dialog, Field, inputClass, Segmented, Swatches } from './ui'

/** Creates a block from a drawn time span, or edits an existing one. */
export function BlockDialog({ block, draft, onClose }: { block?: CalendarBlock; draft?: { start: number; end: number }; onClose: () => void }) {
  const t = useTranslations('block')
  const c = useTranslations('common')
  const task = useTranslations('task')
  const { tasks, settings } = useData()
  const [from] = useState(() => block ?? draft ?? { start: Date.now(), end: Date.now() + 3_600_000 })
  const [title, setTitle] = useState(block?.title ?? '')
  const [type, setType] = useState<CalendarBlock['type']>(block?.type ?? 'planned')
  const [taskId, setTaskId] = useState(block?.taskId ?? '')
  const [date, setDate] = useState(toISO(new Date(from.start)))
  const [start, setStart] = useState(fmtTime(minutesOfDay(from.start)))
  const [end, setEnd] = useState(fmtTime(minutesOfDay(from.end) || 1440).replace('24:00', '23:59'))
  const [error, setError] = useState(false)
  // Undefined until a colour is picked here: until then the dialog shows the one that applies.
  const [picked, setPicked] = useState<string | null | undefined>(undefined)
  const choices = tasks.filter((x) => x.status === 'open' || x.id === block?.taskId).sort((a, b) => a.title.localeCompare(b.title))
  const linked = type === 'planned' && taskId ? tasks.find((x) => x.id === taskId) : undefined

  // With a task the block wears the task's colour, so that is the one edited here; without one, its own.
  const color = picked !== undefined ? picked : linked ? (linked.color ?? null) : (block?.color ?? null)

  const startMin = parseTime(start)
  const endMin = parseTime(end)
  const length = startMin !== null && endMin !== null && endMin > startMin ? endMin - startMin : null
  const clock = (min: number) => fmtTime(Math.min(min, 1439))
  // A new start keeps the length: the end moves along.
  const changeStart = (value: string) => {
    const next = parseTime(value)
    if (next !== null && length !== null) setEnd(clock(next + length))
    setStart(value)
  }

  const save = async () => {
    const s = parseTime(start)
    const e = parseTime(end)
    if (!date || s === null || e === null || e <= s) return setError(true)
    const name = (linked?.title ?? title).trim()
    if (!name) return setError(true)
    // An appointment takes time in both halves of life; a planned block belongs to the one on screen.
    const space = type === 'external' || settings.space === 'all' ? null : settings.space
    const data = { title: name, type, taskId: linked?.id ?? null, start: atMinutes(date, s), end: atMinutes(date, e), space: block ? block.space : space, color: linked ? null : color }
    if (linked && picked !== undefined) await repo.updateTask(linked.id, { color: picked })
    if (block) await repo.updateBlock(block.id, data)
    else await repo.addBlock(data)
    onClose()
  }

  if (block?.source === 'google') {
    return (
      <Dialog title={block.title} onClose={onClose}>
        <p className="tnum text-lg">
          {start} – {end}
        </p>
        <p className="mt-3 text-sm text-muted">{t('fromGoogle')}</p>
        <div className="mt-5 flex justify-end">
          <Button variant="primary" onClick={onClose}>
            {c('close')}
          </Button>
        </div>
      </Dialog>
    )
  }

  return (
    <Dialog title={block ? t('editTitle') : t('newTitle')} onClose={onClose}>
      <form
        className="space-y-4"
        onSubmit={(e) => {
          e.preventDefault()
          void save()
        }}
      >
        <Segmented<CalendarBlock['type']>
          label={t('type')}
          value={type}
          onChange={setType}
          options={[
            { value: 'planned', label: t('planned') },
            { value: 'external', label: t('external') },
          ]}
        />
        {type === 'planned' && (
          <Field label={t('task')} hint={t('taskHint')}>
            <select className={inputClass} value={taskId} onChange={(e) => setTaskId(e.target.value)}>
              <option value="">{t('noTask')}</option>
              {choices.map((x) => (
                <option key={x.id} value={x.id}>
                  {x.title}
                </option>
              ))}
            </select>
          </Field>
        )}
        {!linked && (
          <Field label={t('title')}>
            <input className={inputClass} value={title} onChange={(e) => setTitle(e.target.value)} placeholder={type === 'external' ? t('externalPlaceholder') : t('plannedPlaceholder')} autoFocus />
          </Field>
        )}
        <Field label={t('date')}>
          <input type="date" className={inputClass} value={date} onChange={(e) => setDate(e.target.value)} required />
        </Field>
        <div className="grid grid-cols-2 gap-3">
          <Field label={t('start')}>
            <input type="time" className={inputClass} value={start} onChange={(e) => changeStart(e.target.value)} required />
          </Field>
          <Field label={t('end')}>
            <input type="time" className={inputClass} value={end} onChange={(e) => setEnd(e.target.value)} required />
          </Field>
        </div>
        <div>
          <p className="mb-1.5 text-sm font-medium text-muted">
            {t('duration')}
            {length !== null && <span className="tnum ml-2 font-normal">{fmtMinutes(length)}</span>}
          </p>
          <DurationChips label={t('duration')} value={length} onPick={(min) => startMin !== null && setEnd(clock(startMin + min))} />
        </div>
        <div>
          <Swatches legend={t('color')} name="block-color" colors={PROJECT_COLORS} value={color} onChange={setPicked} noneLabel={linked ? (linked.projectId ? task('colorOfProject') : task('colorNone')) : t('colorNone')} />
          {linked && <p className="mt-1.5 text-xs text-muted">{t('colorTask')}</p>}
        </div>
        {error && (
          <p role="alert" className="text-sm text-danger">
            {t('error')}
          </p>
        )}
        <div className="flex items-center justify-between gap-3 pt-1">
          {block ? (
            <Button variant="danger" onClick={() => void repo.deleteBlock(block.id).then(onClose)}>
              {c('delete')}
            </Button>
          ) : (
            <span />
          )}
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
