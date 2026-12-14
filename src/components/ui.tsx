'use client'

import { useTranslations } from 'next-intl'
import { useEffect, useId, useRef, useState, type ButtonHTMLAttributes, type ReactNode } from 'react'
import { IconClose } from './icons'

export const cx = (...parts: Array<string | false | null | undefined>): string => parts.filter(Boolean).join(' ')

type ButtonProps = ButtonHTMLAttributes<HTMLButtonElement> & { variant?: 'primary' | 'secondary' | 'ghost' | 'danger'; size?: 'sm' | 'md' }

export function Button({ variant = 'secondary', size = 'md', className, type = 'button', ...rest }: ButtonProps) {
  return (
    <button
      type={type}
      className={cx(
        'inline-flex items-center justify-center gap-2 rounded-lg font-medium transition-colors disabled:opacity-50',
        size === 'sm' ? 'h-8 px-3 text-sm' : 'h-10 px-4',
        variant === 'primary' && 'bg-accent text-on-accent hover:brightness-95',
        variant === 'secondary' && 'border border-line-strong bg-surface text-ink hover:bg-surface-2',
        variant === 'ghost' && 'text-muted hover:bg-surface-2 hover:text-ink',
        variant === 'danger' && 'border border-line-strong text-danger hover:bg-surface-2',
        className,
      )}
      {...rest}
    />
  )
}

/** A square button that shows only an icon; `label` names it for screen readers and as a tooltip. */
export function IconButton({ label, className, type = 'button', ...rest }: ButtonHTMLAttributes<HTMLButtonElement> & { label: string }) {
  return (
    <button
      type={type}
      aria-label={label}
      title={label}
      className={cx('inline-grid size-8 shrink-0 place-items-center rounded-lg text-muted transition-colors hover:bg-surface-2 hover:text-ink disabled:opacity-40', className)}
      {...rest}
    />
  )
}

/** A modal on the native <dialog>, so focus trapping and Escape come from the browser. */
export function Dialog({ title, onClose, children, wide }: { title: string; onClose: () => void; children: ReactNode; wide?: boolean | 'xl' }) {
  const t = useTranslations('common')
  const ref = useRef<HTMLDialogElement>(null)
  const titleId = useId()
  useEffect(() => {
    const d = ref.current
    if (d && !d.open) d.showModal()
  }, [])
  return (
    <dialog
      ref={ref}
      aria-labelledby={titleId}
      onClose={onClose}
      onClick={(e) => {
        if (e.target === ref.current) onClose()
      }}
      className={cx('rise m-auto w-[calc(100vw-2rem)] rounded-2xl border border-line bg-surface p-0 text-ink shadow-pop', wide === 'xl' ? 'max-w-4xl' : wide ? 'max-w-2xl' : 'max-w-md')}
    >
      <div className="flex items-center justify-between gap-4 px-6 pt-5">
        <h2 id={titleId} className="text-lg font-semibold">
          {title}
        </h2>
        <IconButton label={t('close')} onClick={onClose}>
          <IconClose />
        </IconButton>
      </div>
      <div className="px-6 pb-6 pt-4">{children}</div>
    </dialog>
  )
}

export function Field({ label, children, hint }: { label: string; children: ReactNode; hint?: string }) {
  return (
    <label className="block">
      <span className="mb-1 block text-sm font-medium text-muted">{label}</span>
      {children}
      {hint && <span className="mt-1 block text-xs text-muted">{hint}</span>}
    </label>
  )
}

export const inputClass = 'h-10 w-full rounded-lg border border-line-strong bg-surface px-3 text-ink placeholder:text-muted'

/** A button with a small panel under it. Closes on Escape, on a click outside, and after a choice. */
export function Popover({ trigger, children, align = 'right' }: { trigger: (props: { onClick: () => void; 'aria-expanded': boolean }) => ReactNode; children: (close: () => void) => ReactNode; align?: 'left' | 'right' }) {
  const [open, setOpen] = useState(false)
  const ref = useRef<HTMLDivElement>(null)
  useEffect(() => {
    if (!open) return
    const onDown = (e: PointerEvent) => {
      if (!ref.current?.contains(e.target as Node)) setOpen(false)
    }
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpen(false)
    }
    document.addEventListener('pointerdown', onDown)
    document.addEventListener('keydown', onKey)
    return () => {
      document.removeEventListener('pointerdown', onDown)
      document.removeEventListener('keydown', onKey)
    }
  }, [open])
  return (
    <div ref={ref} className="relative">
      {trigger({ onClick: () => setOpen((o) => !o), 'aria-expanded': open })}
      {open && (
        <div className={cx('rise absolute top-full z-30 mt-2 min-w-56 rounded-xl border border-line bg-surface p-1.5 shadow-pop', align === 'right' ? 'right-0' : 'left-0')}>
          {children(() => setOpen(false))}
        </div>
      )}
    </div>
  )
}

export function MenuItem({ children, onClick, active }: { children: ReactNode; onClick: () => void; active?: boolean }) {
  return (
    <button type="button" onClick={onClick} aria-pressed={active} className={cx('flex w-full items-center gap-2.5 rounded-lg px-2.5 py-2 text-left text-sm hover:bg-surface-2', active && 'bg-surface-2 font-medium')}>
      {children}
    </button>
  )
}

/** The coloured dot that stands for a project. Grey when there is none. */
export function Dot({ color, size = 8 }: { color?: string | null; size?: number }) {
  return <span aria-hidden="true" className="inline-block shrink-0 rounded-full" style={{ width: size, height: size, background: color ?? 'var(--line-strong)' }} />
}

/** A row of colour swatches to pick one from. With `noneLabel` the first choice is "no colour of its own". */
export function Swatches({ legend, name, colors, value, onChange, noneLabel }: { legend: string; name: string; colors: string[]; value: string | null; onChange: (color: string | null) => void; noneLabel?: string }) {
  const ring = 'grid size-6 place-items-center rounded-full ring-offset-2 ring-offset-surface peer-checked:ring-2 peer-checked:ring-ink'
  const label = 'relative grid size-8 cursor-pointer place-items-center rounded-full has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-offset-2 has-[:focus-visible]:outline-accent-ink'
  return (
    <fieldset>
      <legend className="mb-1.5 text-sm font-medium text-muted">{legend}</legend>
      <div className="flex flex-wrap gap-2">
        {noneLabel && (
          <label className={label} title={noneLabel}>
            <input type="radio" name={name} checked={value === null} onChange={() => onChange(null)} className="peer sr-only" aria-label={noneLabel} />
            <span className={cx(ring, 'border border-dashed border-line-strong')}>
              <span aria-hidden="true" className="h-px w-3.5 rotate-45 bg-muted" />
            </span>
          </label>
        )}
        {colors.map((col, i) => (
          <label key={col} className={label}>
            <input type="radio" name={name} value={col} checked={value === col} onChange={() => onChange(col)} className="peer sr-only" aria-label={`${legend} ${i + 1}`} />
            <span className={ring} style={{ background: col }} />
          </label>
        ))}
      </div>
    </fieldset>
  )
}

export function Segmented<T extends string>({ value, options, onChange, label }: { value: T; options: Array<{ value: T; label: string }>; onChange: (v: T) => void; label: string }) {
  return (
    <div role="group" aria-label={label} className="inline-flex rounded-lg border border-line-strong bg-surface p-0.5">
      {options.map((o) => (
        <button key={o.value} type="button" aria-pressed={o.value === value} onClick={() => onChange(o.value)} className={cx('h-8 rounded-md px-3 text-sm', o.value === value ? 'bg-ink text-bg' : 'text-muted hover:text-ink')}>
          {o.label}
        </button>
      ))}
    </div>
  )
}
