'use client'

import { useTranslations } from 'next-intl'
import { useEffect } from 'react'
import { useData } from '@/lib/data'
import { dayStart } from '@/lib/dates'
import { syncGoogle } from '@/lib/google-sync'
import { isDemo, isDirty } from '@/lib/repo'

/** How often a connected calendar is read again while the app is open. */
const EVERY = 5 * 60_000

/** Keeps a connected Google Calendar in step without a click: a change here goes to Google a few
    seconds later, and Google's changes come in every few minutes. It works on the token of the last
    manual sync only, so it never opens Google's window; once that token runs out it waits for the next click. */
export function GoogleAutoSync() {
  const { settings, allBlocks, today } = useData()
  const t = useTranslations('calendar')
  const clientId = settings.googleClientId
  const connected = !!clientId && settings.googleSyncedAt !== null
  const from = dayStart(today)
  const pending = (settings.googleDeleted ?? []).length + allBlocks.filter((b) => (b.source === 'local' && !b.externalId && !isDemo(b) && b.end > from) || (!!b.externalId && isDirty(b))).length
  const untitled = t('untitled')

  useEffect(() => {
    if (!connected || pending === 0) return
    const timer = setTimeout(() => void syncGoogle(clientId, untitled, { silent: true }).catch(() => {}), 3000)
    return () => clearTimeout(timer)
  }, [connected, pending, clientId, untitled])

  useEffect(() => {
    if (!connected) return
    const timer = setInterval(() => void syncGoogle(clientId, untitled, { silent: true }).catch(() => {}), EVERY)
    return () => clearInterval(timer)
  }, [connected, clientId, untitled])

  return null
}
