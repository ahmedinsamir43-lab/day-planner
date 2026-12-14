'use client'

import { useLocale, useTranslations } from 'next-intl'
import { useState } from 'react'
import { IconPlus } from '@/components/icons'
import { MissionDialog } from '@/components/mission-dialog'
import { Button, cx } from '@/components/ui'
import { useData, useNow } from '@/lib/data'
import { addDays, dayEnd, dayStart, fmtHours, startOfWeek } from '@/lib/dates'
import { timeSplit } from '@/lib/logic'
import type { Mission } from '@/lib/types'

export function MissionsView() {
  const t = useTranslations('missions')
  const locale = useLocale()
  const { missions, tasks, entries, today, settings } = useData()
  const now = useNow(10_000)
  const [creating, setCreating] = useState(false)
  const [editing, setEditing] = useState<Mission | null>(null)

  const weekStart = startOfWeek(today, settings.weekStart)
  const total = timeSplit(entries, tasks, 0, Number.MAX_SAFE_INTEGER, now).byMission
  const week = timeSplit(entries, tasks, dayStart(weekStart), dayEnd(addDays(weekStart, 6)), now).byMission
  const order = { active: 0, paused: 1, achieved: 2 }
  const sorted = [...missions].sort((a, b) => order[a.status] - order[b.status] || a.createdAt - b.createdAt)

  return (
    <div>
      <header className="mb-8 flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-4xl font-semibold tracking-tight">{t('title')}</h1>
          <p className="mt-2 max-w-xl text-muted">{t('intro')}</p>
        </div>
        <Button variant="primary" onClick={() => setCreating(true)}>
          <IconPlus size={16} />
          {t('new')}
        </Button>
      </header>

      {sorted.length === 0 ? (
        <div className="rounded-2xl border border-line bg-surface px-6 py-14 text-center">
          <p className="text-lg font-medium">{t('emptyTitle')}</p>
          <p className="mx-auto mt-1 max-w-md text-muted">{t('emptyText')}</p>
          <Button variant="primary" className="mt-5" onClick={() => setCreating(true)}>
            {t('new')}
          </Button>
        </div>
      ) : (
        <ul className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
          {sorted.map((m) => {
            const own = tasks.filter((x) => x.missionId === m.id)
            const doneCount = own.filter((x) => x.status === 'done').length
            const ms = total.get(m.id) ?? 0
            const pct = m.targetHours ? Math.min(100, Math.round((ms / (m.targetHours * 3_600_000)) * 100)) : null
            return (
              <li key={m.id} className={cx('relative overflow-hidden rounded-2xl border border-line bg-surface', m.status !== 'active' && 'opacity-75')}>
                <span aria-hidden="true" className="absolute inset-y-0 left-0 w-1.5" style={{ background: m.color }} />
                <button type="button" onClick={() => setEditing(m)} className="block w-full p-5 pl-6 text-left">
                  <div className="flex items-start justify-between gap-3">
                    <h2 className="text-lg leading-snug font-semibold">{m.title}</h2>
                    {m.status !== 'active' && <span className="shrink-0 rounded-full border border-line px-2 py-0.5 text-xs text-muted">{t(`status.${m.status}`)}</span>}
                  </div>
                  {m.description && <p className="mt-1 line-clamp-2 text-sm text-muted">{m.description}</p>}
                  <dl className="mt-5 grid grid-cols-3 gap-3">
                    <div>
                      <dd className="tnum text-xl font-semibold">{fmtHours(ms, locale)} h</dd>
                      <dt className="text-xs text-muted">{t('hoursTotal')}</dt>
                    </div>
                    <div>
                      <dd className="tnum text-xl font-semibold">{fmtHours(week.get(m.id) ?? 0, locale)} h</dd>
                      <dt className="text-xs text-muted">{t('hoursWeek')}</dt>
                    </div>
                    <div>
                      <dd className="tnum text-xl font-semibold">
                        {doneCount}
                        <span className="text-sm font-normal text-muted"> / {own.length}</span>
                      </dd>
                      <dt className="text-xs text-muted">{t('tasksDone')}</dt>
                    </div>
                  </dl>
                  {pct !== null && (
                    <div className="mt-4">
                      <div role="progressbar" aria-valuemin={0} aria-valuemax={100} aria-valuenow={pct} aria-label={t('targetProgress')} className="h-1.5 overflow-hidden rounded-full bg-surface-2">
                        <div className="h-full rounded-full" style={{ width: `${pct}%`, background: m.color }} />
                      </div>
                      <p className="tnum mt-1 text-xs text-muted">{t('targetOf', { pct, hours: m.targetHours ?? 0 })}</p>
                    </div>
                  )}
                </button>
              </li>
            )
          })}
        </ul>
      )}

      {creating && <MissionDialog onClose={() => setCreating(false)} />}
      {editing && <MissionDialog key={editing.id} mission={editing} onClose={() => setEditing(null)} />}
    </div>
  )
}
