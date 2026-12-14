'use client'

import { useLocale, useTranslations } from 'next-intl'
import { useState } from 'react'
import { BlockDialog } from '@/components/block-dialog'
import { useAppUI } from '@/components/app-ui'
import { IconLeft, IconPlus, IconRight, IconSync } from '@/components/icons'
import { TimeGrid } from '@/components/time-grid'
import { Button, IconButton } from '@/components/ui'
import { useData } from '@/lib/data'
import { syncGoogle } from '@/lib/google-sync'
import { addDays, atMinutes, fmtDate, isoWeek, minutesOfDay, rangeDays, startOfWeek } from '@/lib/dates'

/** The week as an hour grid: plan blocks, enter appointments, see where the time went. */
export function CalendarView() {
  const t = useTranslations('calendar')
  const locale = useLocale()
  const { today, settings } = useData()
  const [offset, setOffset] = useState(0)
  const [adding, setAdding] = useState<{ start: number; end: number } | null>(null)
  const [syncing, setSyncing] = useState<'idle' | 'busy' | 'failed'>('idle')
  const ui = useAppUI()
  // Without a client id there is nothing to sync yet: the button then leads to the settings.
  const sync = () => {
    if (!settings.googleClientId) return ui.openSettings()
    setSyncing('busy')
    syncGoogle(settings.googleClientId, t('untitled')).then(
      () => setSyncing('idle'),
      () => setSyncing('failed'),
    )
  }
  const weekStart = addDays(startOfWeek(today, settings.weekStart), offset * 7)
  const days = rangeDays(weekStart, 7)
  const sameMonth = days[0].slice(0, 7) === days[6].slice(0, 7)
  const range = `${fmtDate(days[0], locale, sameMonth ? { day: 'numeric' } : { day: 'numeric', month: 'short' })} – ${fmtDate(days[6], locale, { day: 'numeric', month: 'long', year: 'numeric' })}`
  const addAtNextHour = () => {
    const hour = Math.min(Math.ceil((minutesOfDay(Date.now()) + 1) / 60) * 60, 1380)
    setAdding({ start: atMinutes(today, hour), end: atMinutes(today, hour + 60) })
  }

  return (
    <div className="flex h-[calc(100vh-11rem)] min-h-[32rem] flex-col lg:h-[calc(100vh-5.5rem)]">
      <header className="mb-5 flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="text-sm text-muted">{t('week', { week: isoWeek(days[3]) })}</p>
          <h1 className="text-3xl font-semibold tracking-tight">{range}</h1>
        </div>
        <div className="flex items-center gap-2">
          <IconButton label={t('prev')} onClick={() => setOffset(offset - 1)}>
            <IconLeft />
          </IconButton>
          <Button size="sm" onClick={() => setOffset(0)} disabled={offset === 0}>
            {t('thisWeek')}
          </Button>
          <IconButton label={t('next')} onClick={() => setOffset(offset + 1)}>
            <IconRight />
          </IconButton>
          <Button size="sm" className="ml-2" onClick={sync} disabled={syncing === 'busy'} title={syncing === 'failed' ? t('googleFailed') : t('googleHint')}>
            <IconSync size={15} />
            {syncing === 'busy' ? t('googleBusy') : syncing === 'failed' ? t('googleRetry') : 'Google'}
          </Button>
          <Button variant="primary" size="sm" onClick={addAtNextHour}>
            <IconPlus size={15} />
            {t('add')}
          </Button>
        </div>
      </header>
      <p className="mb-3 flex flex-wrap items-center gap-x-5 gap-y-1 text-xs text-muted">
        <span className="flex items-center gap-1.5">
          <span className="h-3 w-5 rounded-sm border-l-[3px] border-accent-ink bg-accent-soft" />
          {t('legendPlanned')}
        </span>
        <span className="flex items-center gap-1.5">
          <span className="h-3 w-5 rounded-sm border-l-[3px] border-line-strong bg-surface-2" />
          {t('legendExternal')}
        </span>
        <span className="flex items-center gap-1.5">
          <span className="hatch-done h-3 w-5 rounded-sm border-l-[3px] border-accent-ink" style={{ ['--hatch' as string]: 'var(--accent-ink)' }} />
          {t('legendDone')}
        </span>
        <span className="flex items-center gap-1.5">
          <span className="h-3 w-1.5 rounded-full bg-muted" />
          {t('legendTracked')}
        </span>
        <span className="hidden md:inline">{t('hint')}</span>
      </p>
      <div className="min-h-0 flex-1 overflow-x-auto rounded-xl border border-line bg-surface pt-3">
        <TimeGrid days={days} header className="h-full min-w-[44rem]" />
      </div>
      {adding && <BlockDialog draft={adding} onClose={() => setAdding(null)} />}
    </div>
  )
}
