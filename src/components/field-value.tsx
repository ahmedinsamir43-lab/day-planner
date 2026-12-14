'use client'

import { useLocale, useTranslations } from 'next-intl'
import { tagColor } from '@/lib/collections'
import { fmtDate } from '@/lib/dates'
import type { CollectionField, FieldValue } from '@/lib/types'
import { IconCheck, IconStar } from './icons'
import { cx, inputClass } from './ui'

/** A value of a select column: a pill tinted in the tag's own colour, the text in the normal ink. */
export function Tag({ value }: { value: string }) {
  const color = tagColor(value)
  return (
    <span className="inline-flex max-w-full items-center gap-1.5 rounded-md px-2 py-0.5 text-[13px] leading-5" style={{ backgroundColor: `color-mix(in srgb, ${color} 22%, var(--surface))` }}>
      <span aria-hidden="true" className="size-1.5 shrink-0 rounded-full" style={{ background: color }} />
      <span className="truncate">{value}</span>
    </span>
  )
}

/** One to five stars. With `onChange` they are buttons; a click on the current value clears it. */
export function Stars({ value, onChange, label, size = 16 }: { value: number; onChange?: (v: number | null) => void; label: string; size?: number }) {
  const t = useTranslations('collections')
  if (!onChange) {
    if (!value) return null
    return (
      <span role="img" aria-label={`${label}: ${t('stars', { count: value })}`} className="inline-flex text-accent-ink">
        {[1, 2, 3, 4, 5].map((n) => (
          <IconStar key={n} size={size} filled={n <= value} className={n <= value ? undefined : 'text-line-strong'} />
        ))}
      </span>
    )
  }
  return (
    <span role="group" aria-label={label} className="inline-flex">
      {[1, 2, 3, 4, 5].map((n) => (
        <button key={n} type="button" aria-label={t('stars', { count: n })} aria-pressed={n === value} onClick={() => onChange(n === value ? null : n)} className={cx('grid size-6 place-items-center rounded hover:text-accent-ink', n <= value ? 'text-accent-ink' : 'text-line-strong')}>
          <IconStar size={size} filled={n <= value} />
        </button>
      ))}
    </span>
  )
}

/** A round tick box in the look of the task cards. */
export function Tick({ checked, onChange, label }: { checked: boolean; onChange: (v: boolean) => void; label: string }) {
  return (
    <button type="button" role="checkbox" aria-checked={checked} aria-label={label} onClick={() => onChange(!checked)} className={cx('grid size-5 place-items-center rounded-md border transition-colors', checked ? 'border-accent bg-accent text-on-accent' : 'border-line-strong hover:border-ink')}>
      {checked && <IconCheck size={13} />}
    </button>
  )
}

/** A value as it is shown in a table cell or on a card. Ticks and stars can be changed right there. */
export function FieldCell({ field, value, onChange }: { field: CollectionField; value: FieldValue | undefined; onChange: (v: FieldValue | null) => void }) {
  const locale = useLocale()
  switch (field.type) {
    case 'checkbox':
      return <Tick checked={value === true} onChange={(v) => onChange(v)} label={field.name} />
    case 'rating':
      return <Stars value={typeof value === 'number' ? value : 0} onChange={onChange} label={field.name} />
    case 'select':
      return typeof value === 'string' ? <Tag value={value} /> : null
    case 'date':
      return typeof value === 'string' ? <span className="tnum whitespace-nowrap">{fmtDate(value, locale, { day: 'numeric', month: 'short', year: 'numeric' })}</span> : null
    case 'number':
      return typeof value === 'number' ? <span className="tnum">{new Intl.NumberFormat(locale).format(value)}</span> : null
    default:
      return typeof value === 'string' ? <span className="line-clamp-2">{value}</span> : null
  }
}

/** The control to edit one value in the entry dialog. `options` are the choices a select column already has. */
export function FieldInput({ field, value, onChange, options }: { field: CollectionField; value: FieldValue | undefined; onChange: (v: FieldValue | null) => void; options: string[] }) {
  const listId = `options-${field.id}`
  switch (field.type) {
    case 'checkbox':
      return (
        <div className="flex h-10 items-center">
          <Tick checked={value === true} onChange={(v) => onChange(v)} label={field.name} />
        </div>
      )
    case 'rating':
      return (
        <div className="flex h-10 items-center">
          <Stars value={typeof value === 'number' ? value : 0} onChange={onChange} label={field.name} size={19} />
        </div>
      )
    case 'select':
      return (
        <>
          <input className={inputClass} list={listId} value={typeof value === 'string' ? value : ''} onChange={(e) => onChange(e.target.value)} aria-label={field.name} />
          <datalist id={listId}>
            {options.map((o) => (
              <option key={o} value={o} />
            ))}
          </datalist>
        </>
      )
    case 'date':
      return <input type="date" className={inputClass} value={typeof value === 'string' ? value : ''} onChange={(e) => onChange(e.target.value)} aria-label={field.name} />
    case 'number':
      return <input type="number" step="any" inputMode="decimal" className={inputClass} value={typeof value === 'number' ? value : ''} onChange={(e) => onChange(e.target.value === '' ? null : Number(e.target.value))} aria-label={field.name} />
    default:
      return <input className={inputClass} value={typeof value === 'string' ? value : ''} onChange={(e) => onChange(e.target.value)} aria-label={field.name} />
  }
}
