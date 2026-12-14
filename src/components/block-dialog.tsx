'use client'

import { useTranslations } from 'next-intl'
import { useState } from 'react'
import { useData } from '@/lib/data'
import { atMinutes, fmtMinutes, fmtTime, minutesOfDay, parseTime, toISO } from '@/lib/dates'
import { repo } from '@/lib/repo'
import { PROJECT_COLORS, type CalendarBlock, type Space } from '@/lib/types'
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
  const [sameTitle, setSameTitle] = useState(true)
  // Undefined until a space is picked here, like the colour.
  const [spacePicked, setSpacePicked] = useState<Space | null | undefined>(undefined)
  const choices = tasks.filter((x) => x.status === 'open' || x.id === block?.taskId).sort((a, b) => a.title.localeCompare(b.title))
  const linked = type === 'planned' && taskId ? tasks.find((x) => x.id === taskId) : undefined

  // With a task the block wears the task's colour, so that is the one edited here; without one, its own.
  const color = picked !== undefined ? picked : linked ? (linked.color ?? null) : (block?.color ?? null)

  // The half of life it belongs to. With a task that is the task's (or its project's); without one the block's own,
  // where null means both: an appointment takes its time whatever is on screen.
  const ownSpace = block ? block.space : type === 'external' || settings.space === 'all' ? null : settings.space
  const lockedSpace = linked?.projectId ? linked.space : undefined
  const space = lockedSpace ?? (spacePicked !== undefined ? spacePicked : linked ? linked.space : ownSpace)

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
    // A block of a task is shown with its task, so its own space only matters without one.
    const data = { title: name, type, taskId: linked?.id ?? null, start: atMinutes(date, s), end: atMinutes(date, e), space: linked ? ownSpace : space, color: linked ? null : color }
    if (linked && picked !== undefined) await repo.updateTask(linked.id, { color: picked })
    if (linked && !lockedSpace && spacePicked) await repo.updateTask(linked.id, { space: spacePicked })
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
        {/* Time and title belong to Google; the colour is dayplanner's own and survives every sync. */}
        <form
          className="mt-5 space-y-3"
          onSubmit={(e) => {
            e.preventDefault()
            void (picked === undefined ? Promise.resolve() : repo.colorGoogleEvent(block.id, picked, sameTitle)).then(onClose)
          }}
        >
          <Swatches legend={t('color')} name="block-color" colors={PROJECT_COLORS} value={color} onChange={setPicked} noneLabel={t('colorNone')} />
          <label className="flex items-start gap-2 text-sm">
            <input type="checkbox" checked={sameTitle} onChange={(e) => setSameTitle(e.target.checked)} className="mt-0.5 size-4 accent-[var(--accent)]" />
            <span>{t('colorSameTitle', { title: block.title })}</span>
          </label>
          <div className="flex justify-end gap-2 pt-2">
            <Button variant="ghost" onClick={onClose}>
              {c('cancel')}
            </Button>
            <Button variant="primary" type="submit">
              {c('save')}
            </Button>
          </div>
        </form>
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
        <div>
          <p className="mb-1.5 text-sm font-medium text-muted">{t('space')}</p>
          <div className={lockedSpace ? 'pointer-events-none opacity-60' : undefined}>
            <Segmented<'work' | 'private' | 'both'>
              label={t('space')}
              value={space ?? 'both'}
              onChange={(v) => setSpacePicked(v === 'both' ? null : v)}
              options={[{ value: 'work' as const, label: c('work') }, { value: 'private' as const, label: c('private') }, ...(linked ? [] : [{ value: 'both' as const, label: t('spaceBoth') }])]}
            />
          </div>
          <p className="mt-1.5 text-xs text-muted">{lockedSpace ? task('spaceFromProject') : linked ? t('spaceTask') : t('spaceHint')}</p>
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
