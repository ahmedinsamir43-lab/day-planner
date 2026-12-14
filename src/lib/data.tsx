'use client'

import { useLiveQuery } from 'dexie-react-hooks'
import { createContext, useContext, useEffect, useMemo, useState, useSyncExternalStore, type ReactNode } from 'react'
import { todayISO } from './dates'
import { db } from './db'
import { repo } from './repo'
import { DEFAULT_SETTINGS, type CalendarBlock, type ISODate, type Language, type Mission, type Settings, type Task, type TimeEntry } from './types'

export interface Data {
  /** False until the first read from IndexedDB has come back. */
  ready: boolean
  missions: Mission[]
  tasks: Task[]
  entries: TimeEntry[]
  blocks: CalendarBlock[]
  settings: Settings
  /** The language in use: the stored choice, or the browser's. */
  locale: Language
  today: ISODate
  missionById: Map<string, Mission>
}

const DataContext = createContext<Data | null>(null)
const EMPTY: never[] = []
const noSubscribe = () => () => {}

const browserLanguage = (): Language => (typeof navigator !== 'undefined' && !navigator.language.toLowerCase().startsWith('de') ? 'en' : 'de')

/** Reads everything once and keeps it live. The data of one person fits in memory with room to
    spare, and having plain arrays lets every screen derive what it shows with pure functions. */
export function DataProvider({ children }: { children: ReactNode }) {
  const missions = useLiveQuery(() => db.missions.orderBy('createdAt').toArray(), [])
  const tasks = useLiveQuery(() => db.tasks.toArray(), [])
  const entries = useLiveQuery(() => db.timeEntries.toArray(), [])
  const blocks = useLiveQuery(() => db.blocks.toArray(), [])
  const settingsRow = useLiveQuery(async () => (await db.settings.get('settings')) ?? null, [])
  // Server and first client render agree on German; the real language follows after mount.
  const mounted = useSyncExternalStore(noSubscribe, () => true, () => false)
  const [today, setToday] = useState<ISODate>(() => todayISO())

  // Notice midnight, also after the tab slept through it.
  useEffect(() => {
    const check = () => setToday(todayISO())
    const id = setInterval(check, 30_000)
    document.addEventListener('visibilitychange', check)
    return () => {
      clearInterval(id)
      document.removeEventListener('visibilitychange', check)
    }
  }, [])

  const ready = missions !== undefined && tasks !== undefined && entries !== undefined && blocks !== undefined && settingsRow !== undefined

  useEffect(() => {
    if (ready) void repo.rollover(today)
  }, [ready, today])

  const data = useMemo<Data>(() => {
    const settings: Settings = settingsRow ? { ...DEFAULT_SETTINGS, ...settingsRow } : DEFAULT_SETTINGS
    const list = missions ?? EMPTY
    return {
      ready,
      missions: list,
      tasks: tasks ?? EMPTY,
      entries: entries ?? EMPTY,
      blocks: blocks ?? EMPTY,
      settings,
      locale: !mounted ? 'de' : (settings.language ?? browserLanguage()),
      today,
      missionById: new Map(list.map((m) => [m.id, m])),
    }
  }, [ready, missions, tasks, entries, blocks, settingsRow, mounted, today])

  return <DataContext.Provider value={data}>{children}</DataContext.Provider>
}

export function useData(): Data {
  const data = useContext(DataContext)
  if (!data) throw new Error('useData outside of DataProvider')
  return data
}

/** The current time, refreshed on an interval, for stopwatches and the "now" line. */
export function useNow(intervalMs = 1000): number {
  const [now, setNow] = useState(() => Date.now())
  useEffect(() => {
    const tick = () => setNow(Date.now())
    const id = setInterval(tick, intervalMs)
    document.addEventListener('visibilitychange', tick)
    return () => {
      clearInterval(id)
      document.removeEventListener('visibilitychange', tick)
    }
  }, [intervalMs])
  return now
}
