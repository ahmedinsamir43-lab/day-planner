'use client'

import { useLiveQuery } from 'dexie-react-hooks'
import { createContext, useContext, useEffect, useMemo, useState, useSyncExternalStore, type ReactNode } from 'react'
import { todayISO } from './dates'
import { db } from './db'
import { inSpace } from './logic'
import { repo } from './repo'
import { DEFAULT_SETTINGS, type CalendarBlock, type Collection, type ISODate, type Item, type Language, type Project, type Settings, type Space, type Task, type TimeEntry } from './types'

export interface Data {
  /** False until the first read from IndexedDB has come back. */
  ready: boolean
  /** What belongs to the space on screen (work, private or both). Screens show these. */
  projects: Project[]
  tasks: Task[]
  entries: TimeEntry[]
  blocks: CalendarBlock[]
  /** What belongs to the hidden space. It stays on screen, faded, and counts for nothing. Empty while both are shown. */
  fadedTasks: Task[]
  fadedBlocks: CalendarBlock[]
  /** Everything, whatever the space. For what must not disappear on a switch: the running timer, lookups. */
  allTasks: Task[]
  allEntries: TimeEntry[]
  allProjects: Project[]
  allBlocks: CalendarBlock[]
  projectById: Map<string, Project>
  /** The user's own lists that belong to the space on screen, in their order, and all of them. */
  collections: Collection[]
  allCollections: Collection[]
  /** The entries of every collection; screens pick theirs by collectionId. */
  items: Item[]
  settings: Settings
  /** The space new things are created in: the one on screen, or work while both are shown. */
  defaultSpace: Space
  /** The language in use: the stored choice, or the browser's. */
  locale: Language
  today: ISODate
}

const DataContext = createContext<Data | null>(null)
const EMPTY: never[] = []
const noSubscribe = () => () => {}

const browserLanguage = (): Language => (typeof navigator !== 'undefined' && !navigator.language.toLowerCase().startsWith('de') ? 'en' : 'de')

/** Reads everything once and keeps it live. The data of one person fits in memory with room to
    spare, and having plain arrays lets every screen derive what it shows with pure functions. */
export function DataProvider({ children }: { children: ReactNode }) {
  const projects = useLiveQuery(() => db.projects.orderBy('createdAt').toArray(), [])
  const tasks = useLiveQuery(() => db.tasks.toArray(), [])
  const entries = useLiveQuery(() => db.timeEntries.toArray(), [])
  const blocks = useLiveQuery(() => db.blocks.toArray(), [])
  const collections = useLiveQuery(() => db.collections.toArray(), [])
  const items = useLiveQuery(() => db.items.toArray(), [])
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

  const ready = projects !== undefined && tasks !== undefined && entries !== undefined && blocks !== undefined && collections !== undefined && items !== undefined && settingsRow !== undefined

  useEffect(() => {
    if (ready) void repo.rollover(today)
  }, [ready, today])

  // Everything lives in this browser alone. Once there is something to lose, ask the browser to keep it:
  // without that it may empty the storage of a site on its own, for instance when space runs short.
  const worthKeeping = ready && ((tasks?.length ?? 0) > 0 || (blocks?.length ?? 0) > 0 || (projects?.length ?? 0) > 0)
  useEffect(() => {
    if (worthKeeping) void navigator.storage?.persist?.().catch(() => {})
  }, [worthKeeping])

  const data = useMemo<Data>(() => {
    const settings: Settings = settingsRow ? { ...DEFAULT_SETTINGS, ...settingsRow } : DEFAULT_SETTINGS
    const allCollections = [...(collections ?? EMPTY)].sort((a, b) => a.sortIndex - b.sortIndex)
    const allProjects = projects ?? EMPTY
    const allTasks = tasks ?? EMPTY
    const allEntries = entries ?? EMPTY
    const visible = inSpace(settings.space)
    const shownTasks = settings.space === 'all' ? allTasks : allTasks.filter(visible)
    const shownIds = new Set(shownTasks.map((t) => t.id))
    // A block planned for a task follows that task; any other block follows its own space.
    const onScreen = (b: CalendarBlock) => (b.taskId ? shownIds.has(b.taskId) : visible(b))
    const allBlocks = blocks ?? EMPTY
    return {
      ready,
      projects: allProjects.filter(visible),
      tasks: shownTasks,
      entries: settings.space === 'all' ? allEntries : allEntries.filter((e) => shownIds.has(e.taskId)),
      blocks: allBlocks.filter(onScreen),
      fadedTasks: settings.space === 'all' ? EMPTY : allTasks.filter((t) => !visible(t)),
      fadedBlocks: settings.space === 'all' ? EMPTY : allBlocks.filter((b) => !onScreen(b)),
      allTasks,
      allEntries,
      allProjects,
      allBlocks,
      projectById: new Map(allProjects.map((p) => [p.id, p])),
      collections: allCollections.filter(visible),
      allCollections,
      items: items ?? EMPTY,
      settings,
      defaultSpace: settings.space === 'all' ? 'work' : settings.space,
      locale: !mounted ? 'de' : (settings.language ?? browserLanguage()),
      today,
    }
  }, [ready, projects, tasks, entries, blocks, collections, items, settingsRow, mounted, today])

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
