'use client'

import { useLocale, useTranslations } from 'next-intl'
import { useState } from 'react'
import { useAppUI } from '@/components/app-ui'
import { IconLeft, IconRight } from '@/components/icons'
import { Button, cx, Dot, IconButton } from '@/components/ui'
import { useData, useNow } from '@/lib/data'
import { addDays, dayEnd, dayOfMonth, dayStart, fmtClock, fmtDate, fmtHours, isoWeek, rangeDays, startOfWeek, weekdayLong, weekdayShort } from '@/lib/dates'
import { hourTicks, reviewDays, timeSplit, trackedByTask, type DayReview } from '@/lib/logic'
import type { Space } from '@/lib/types'

const HOUR_MS = 3_600_000
const PLOT_H = 200
const SERIES: Record<Space, string> = { work: 'var(--series-work)', private: 'var(--series-private)' }

const signed = (n: number, text: string) => (n > 0 ? `+${text}` : n < 0 ? `−${text}` : `±${text}`)

function Stat({ label, value, unit, delta }: { label: string; value: string; unit?: string; delta?: string }) {
  return (
    <div className="rounded-2xl border border-line bg-surface px-5 py-4">
      <dt className="text-sm text-muted">{label}</dt>
      <dd className="mt-1 text-3xl font-semibold tracking-tight">
        {value}
        {unit && <span className="text-lg font-normal text-muted"> {unit}</span>}
      </dd>
      <dd className="tnum mt-1 h-5 text-xs text-muted">{delta}</dd>
    </div>
  )
}

/** Tracked hours per day as columns, stacked by space. Every column answers to hover and focus
    with its numbers; the same numbers are in the table below the chart. */
function WeekChart({ days, spaces }: { days: DayReview[]; spaces: Space[] }) {
  const t = useTranslations('review')
  const c = useTranslations('common')
  const locale = useLocale()
  const { today } = useData()
  const [hover, setHover] = useState<number | null>(null)
  const totalOf = (d: DayReview) => spaces.reduce((sum, s) => sum + d[s], 0)
  const ticks = hourTicks(Math.max(...days.map(totalOf)) / HOUR_MS)
  const top = ticks[ticks.length - 1]
  const hours = (n: number) => new Intl.NumberFormat(locale, { maximumFractionDigits: 2 }).format(n)
  const shown = hover === null ? null : days[hover]

  return (
    <figure>
      {spaces.length > 1 && (
        <ul className="mb-4 flex gap-5 text-sm text-muted" aria-label={t('legend')}>
          {spaces.map((s) => (
            <li key={s} className="flex items-center gap-2">
              <span aria-hidden="true" className="size-2.5 rounded-[3px]" style={{ background: SERIES[s] }} />
              {c(s)}
            </li>
          ))}
        </ul>
      )}
      <div className="flex">
        <div aria-hidden="true" className="tnum relative w-10 shrink-0 text-xs text-muted" style={{ height: PLOT_H }}>
          {ticks.map((tick) => (
            <span key={tick} className="absolute right-2 -translate-y-1/2" style={{ top: PLOT_H * (1 - tick / top) }}>
              {hours(tick)}
            </span>
          ))}
        </div>
        <div className="relative min-w-0 flex-1" onPointerLeave={() => setHover(null)}>
          <div aria-hidden="true" className="absolute inset-0">
            {ticks.map((tick) => (
              <span key={tick} className={cx('absolute inset-x-0 h-px', tick === 0 ? 'bg-line-strong' : 'bg-line')} style={{ top: PLOT_H * (1 - tick / top) }} />
            ))}
          </div>
          <ol className="relative flex" style={{ height: PLOT_H }}>
            {days.map((d, i) => {
              const parts = spaces.filter((s) => d[s] > 0)
              const label = `${weekdayLong(d.day, locale)}: ${spaces.map((s) => `${c(s)} ${fmtHours(d[s], locale)} h`).join(', ')}`
              return (
                <li key={d.day} className="min-w-0 flex-1">
                  <button type="button" aria-label={label} onPointerEnter={() => setHover(i)} onFocus={() => setHover(i)} onBlur={() => setHover(null)} className={cx('flex size-full flex-col-reverse items-center rounded-md outline-offset-[-2px]', hover === i && 'bg-surface-2/70')}>
                    {parts.map((s, k) => (
                      <span
                        key={s}
                        className={cx('w-3/5 max-w-6', k === parts.length - 1 && 'rounded-t-[4px]')}
                        style={{ height: Math.max(2, (d[s] / HOUR_MS / top) * PLOT_H - (k > 0 ? 2 : 0)), marginBottom: k > 0 ? 2 : 0, background: SERIES[s] }}
                      />
                    ))}
                  </button>
                </li>
              )
            })}
          </ol>
          <ol aria-hidden="true" className="flex pt-2 text-center text-xs text-muted">
            {days.map((d) => (
              <li key={d.day} className={cx('min-w-0 flex-1', d.day === today && 'font-semibold text-accent-ink')}>
                {weekdayShort(d.day, locale)} <span className="tnum max-sm:hidden">{dayOfMonth(d.day)}</span>
              </li>
            ))}
          </ol>
          {shown && hover !== null && (
            <div
              role="status"
              className="pointer-events-none absolute top-0 z-10 w-max min-w-36 rounded-xl border border-line bg-surface px-3 py-2 text-sm shadow-pop"
              // Beside the column, on the side with more room, so the column itself stays visible.
              style={hover < days.length / 2 ? { left: `${((hover + 1) / days.length) * 100}%` } : { right: `${((days.length - hover) / days.length) * 100}%` }}
            >
              <p className="text-xs text-muted">{fmtDate(shown.day, locale, { weekday: 'long', day: 'numeric', month: 'long' })}</p>
              <p className="tnum mt-0.5 font-semibold">{fmtHours(totalOf(shown), locale)} h</p>
              {spaces.length > 1 &&
                spaces.map((s) => (
                  <p key={s} className="tnum mt-0.5 flex items-center gap-2">
                    <span aria-hidden="true" className="h-0.5 w-3 rounded-full" style={{ background: SERIES[s] }} />
                    <span className="font-medium">{fmtHours(shown[s], locale)} h</span>
                    <span className="text-muted">{c(s)}</span>
                  </p>
                ))}
              <p className="mt-0.5 text-xs text-muted">{t('doneCount', { count: shown.done.length })}</p>
            </div>
          )}
        </div>
      </div>
      <figcaption className="sr-only">{t('chartCaption')}</figcaption>
      <details className="mt-4 text-sm">
        <summary className="cursor-pointer text-muted">{t('asTable')}</summary>
        <table className="tnum mt-2 w-full max-w-lg text-left">
          <thead className="text-xs text-muted">
            <tr>
              <th className="py-1 font-medium">{t('colDay')}</th>
              {spaces.map((s) => (
                <th key={s} className="py-1 text-right font-medium">
                  {c(s)}
                </th>
              ))}
              <th className="py-1 text-right font-medium">{t('colDone')}</th>
            </tr>
          </thead>
          <tbody>
            {days.map((d) => (
              <tr key={d.day} className="border-t border-line">
                <th scope="row" className="py-1.5 font-normal">
                  {fmtDate(d.day, locale, { weekday: 'short', day: 'numeric', month: 'short' })}
                </th>
                {spaces.map((s) => (
                  <td key={s} className="py-1.5 text-right">
                    {fmtHours(d[s], locale)} h
                  </td>
                ))}
                <td className="py-1.5 text-right">{d.done.length}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </details>
    </figure>
  )
}

/** Looking back on a week: what got done, where the time went, what is left. */
export function ReviewView() {
  const t = useTranslations('review')
  const c = useTranslations('common')
  const locale = useLocale()
  const { today, tasks, entries, blocks, projectById, settings } = useData()
  const ui = useAppUI()
  const now = useNow(30_000)
  const [offset, setOffset] = useState(0)
  const weekStart = addDays(startOfWeek(today, settings.weekStart), offset * 7)
  const dayList = rangeDays(weekStart, 7)
  const from = dayStart(weekStart)
  const to = dayEnd(dayList[6])
  const spaces: Space[] = settings.space === 'all' ? ['work', 'private'] : [settings.space]

  const days = reviewDays(tasks, entries, dayList, now)
  const before = reviewDays(tasks, entries, rangeDays(addDays(weekStart, -7), 7), now)
  const sum = (list: DayReview[]) => list.reduce((acc, d) => ({ ms: acc.ms + d.work + d.private, done: acc.done + d.done.length }), { ms: 0, done: 0 })
  const week = sum(days)
  const prev = sum(before)
  const split = timeSplit(entries, tasks, from, to, now)
  const openLeft = tasks.filter((x) => x.status === 'open' && x.plannedFor !== null && x.plannedFor >= dayList[0] && x.plannedFor <= dayList[6]).length
  const meetingMs = blocks.filter((b) => b.type === 'external').reduce((acc, b) => acc + Math.max(0, Math.min(b.end, to) - Math.max(b.start, from)), 0)
  const tracked = trackedByTask(entries, now)

  // Where the time went: projects by tracked time, then whatever had no project.
  const rows = [...split.byProject].map(([id, ms]) => ({ id, title: projectById.get(id)?.title ?? '?', color: projectById.get(id)?.color ?? null, ms })).sort((a, b) => b.ms - a.ms)
  if (split.total - split.project > 0) rows.push({ id: 'none', title: c('noProject'), color: null, ms: split.total - split.project })
  const maxRow = Math.max(1, ...rows.map((r) => r.ms))
  const sameMonth = dayList[0].slice(0, 7) === dayList[6].slice(0, 7)
  const range = `${fmtDate(dayList[0], locale, sameMonth ? { day: 'numeric' } : { day: 'numeric', month: 'short' })} – ${fmtDate(dayList[6], locale, { day: 'numeric', month: 'long' })}`
  const doneDays = days.filter((d) => d.done.length > 0)

  return (
    <div>
      <header className="mb-7 flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="text-sm text-muted">
            {t('week', { week: isoWeek(dayList[3]) })} · {range}
          </p>
          <h1 className="mt-1 text-4xl font-semibold tracking-tight lg:text-5xl">
            <span className="accent-serif text-accent-ink">{t('titleAccent')}</span> {t('title')}
          </h1>
        </div>
        <div className="flex items-center gap-2">
          <IconButton label={t('prev')} onClick={() => setOffset(offset - 1)}>
            <IconLeft />
          </IconButton>
          <Button size="sm" onClick={() => setOffset(0)} disabled={offset === 0}>
            {t('thisWeek')}
          </Button>
          <IconButton label={t('next')} onClick={() => setOffset(offset + 1)} disabled={offset >= 0}>
            <IconRight />
          </IconButton>
        </div>
      </header>

      <dl className="grid grid-cols-2 gap-3 xl:grid-cols-4">
        <Stat label={t('statDone')} value={String(week.done)} delta={t('vsLastWeek', { delta: signed(week.done - prev.done, String(Math.abs(week.done - prev.done))) })} />
        <Stat label={t('statTracked')} value={fmtHours(week.ms, locale)} unit="h" delta={t('vsLastWeek', { delta: signed(week.ms - prev.ms, `${fmtHours(Math.abs(week.ms - prev.ms), locale)} h`) })} />
        <Stat label={t('statOpen')} value={String(openLeft)} delta={t('statOpenHint')} />
        <Stat label={t('statMeetings')} value={fmtHours(meetingMs, locale)} unit="h" delta={t('statMeetingsHint')} />
      </dl>

      <div className="mt-8 grid gap-8 xl:grid-cols-[minmax(0,3fr)_minmax(0,2fr)]">
        <section aria-labelledby="chart-title" className="rounded-2xl border border-line bg-surface p-5">
          <h2 id="chart-title" className="font-semibold">
            {t('chartTitle')}
          </h2>
          <p className="mb-4 text-sm text-muted">{t('chartSub')}</p>
          {week.ms === 0 ? <p className="py-10 text-center text-sm text-muted">{t('noTime')}</p> : <WeekChart days={days} spaces={spaces} />}
        </section>

        <section aria-labelledby="projects-title" className="rounded-2xl border border-line bg-surface p-5">
          <h2 id="projects-title" className="font-semibold">
            {t('byProject')}
          </h2>
          <p className="mb-4 text-sm text-muted">{t('byProjectSub')}</p>
          {rows.length === 0 ? (
            <p className="py-10 text-center text-sm text-muted">{t('noTime')}</p>
          ) : (
            <ul className="space-y-3">
              {rows.map((r) => (
                <li key={r.id} title={`${Math.round((r.ms / split.total) * 100)} %`}>
                  <div className="flex items-baseline justify-between gap-3 text-sm">
                    <span className="flex min-w-0 items-center gap-2">
                      <Dot color={r.color} />
                      <span className="truncate">{r.title}</span>
                    </span>
                    <span className="tnum shrink-0 font-medium">{fmtHours(r.ms, locale)} h</span>
                  </div>
                  <div className="mt-1.5 h-2">
                    <div className="h-full rounded-r-[4px] bg-accent" style={{ width: `${Math.max(1, (r.ms / maxRow) * 100)}%` }} />
                  </div>
                </li>
              ))}
            </ul>
          )}
        </section>
      </div>

      <section aria-labelledby="done-title" className="mt-10">
        <h2 id="done-title" className="mb-3 text-lg font-semibold">
          {t('doneTitle')}
        </h2>
        {doneDays.length === 0 ? (
          <p className="text-sm text-muted">{t('doneEmpty')}</p>
        ) : (
          <div className="grid gap-x-10 gap-y-6 md:grid-cols-2">
            {doneDays.map((d) => (
              <div key={d.day}>
                <h3 className="mb-1.5 flex items-baseline justify-between border-b border-line pb-1.5 text-sm">
                  <span className="font-medium">{fmtDate(d.day, locale, { weekday: 'long', day: 'numeric', month: 'long' })}</span>
                  <span className="tnum text-muted">{d.done.length}</span>
                </h3>
                <ul>
                  {d.done.map((task) => {
                    const ms = tracked.get(task.id) ?? 0
                    return (
                      <li key={task.id}>
                        <button type="button" onClick={() => ui.editTask(task.id)} className="flex w-full items-center gap-2.5 rounded-lg px-1 py-1.5 text-left text-sm hover:bg-surface-2">
                          <Dot color={task.projectId ? projectById.get(task.projectId)?.color : null} />
                          <span className="min-w-0 flex-1 truncate">{task.title}</span>
                          {ms > 0 && <span className="tnum shrink-0 text-xs text-muted">{fmtClock(ms)}</span>}
                        </button>
                      </li>
                    )
                  })}
                </ul>
              </div>
            ))}
          </div>
        )}
      </section>
    </div>
  )
}
