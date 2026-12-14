/** Calendar day in local time, written 'YYYY-MM-DD'. */
export type ISODate = string

/** The two halves of life the app keeps apart. Everything can be shown for one of them or for both. */
export type Space = 'work' | 'private'

export type ProjectStatus = 'active' | 'paused' | 'done'

/** An optional label that groups tasks and gives them a colour. */
export interface Project {
  id: string
  title: string
  description: string
  color: string
  status: ProjectStatus
  space: Space
  createdAt: number
  /** Set when the status changed to done; listed in the weekly review. */
  doneAt: number | null
}

export interface Task {
  id: string
  projectId: string | null
  space: Space
  title: string
  /** Free text: details, or the text read from a pasted screenshot. */
  note: string
  estimateMin: number | null
  status: 'open' | 'done'
  /** Position inside its day (or inside the inbox). Lower comes first. */
  sortIndex: number
  /** The day the task is planned for; null means it waits in the inbox. */
  plannedFor: ISODate | null
  doneAt: number | null
  createdAt: number
}

/** A stretch of tracked time. `end: null` is the one entry that is running. */
export interface TimeEntry {
  id: string
  taskId: string
  start: number
  end: number | null
}

/** A block on the timeline: a task given a time (timeboxing), or an appointment. */
export interface CalendarBlock {
  id: string
  taskId: string | null
  title: string
  start: number
  end: number
  type: 'planned' | 'external'
  /** null: shown in both spaces, like appointments that take time either way. */
  space: Space | null
  /** Where the block comes from. Blocks from Google are replaced on every sync. */
  source: 'local' | 'google'
  /** The id of the event at its source, to recognise it on the next sync. */
  externalId: string | null
}

/** An image pasted into the app and kept with the task made from it. */
export interface Attachment {
  id: string
  taskId: string
  blob: Blob
  createdAt: number
}

export type Language = 'de' | 'en'
export type Theme = 'system' | 'light' | 'dark'

export interface Settings {
  /** null: follow the browser language. */
  language: Language | null
  theme: Theme
  /** 1 = Monday, 0 = Sunday. */
  weekStart: 0 | 1
  /** Where the quick-add field puts new tasks. */
  insertAt: 'top' | 'bottom'
  /** Which half of life is on screen. */
  space: Space | 'all'
  /** How the day is worked: ticking off a list, or giving tasks a time on the timeline. */
  dayMode: 'list' | 'timebox'
  /** OAuth client id for the Google Calendar sync; empty while not set up. */
  googleClientId: string
  googleSyncedAt: number | null
}

export const DEFAULT_SETTINGS: Settings = {
  language: null,
  theme: 'dark',
  weekStart: 1,
  insertAt: 'bottom',
  space: 'work',
  dayMode: 'list',
  googleClientId: '',
  googleSyncedAt: null,
}

/** Muted, earthy colours for projects; they sit calmly on both the light and the dark theme. */
export const PROJECT_COLORS = ['#c9755f', '#d39a4a', '#a8a352', '#6f9a6a', '#5f9aa0', '#7b8fc0', '#a67fb5', '#9a948a']
