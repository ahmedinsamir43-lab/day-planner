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
  /** Its own colour, one of PROJECT_COLORS. Without one the task shows the colour of its project. */
  color?: string | null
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
  /** Its own colour, one of PROJECT_COLORS. Only used while the block belongs to no task: with a task it shows the task's colour. */
  color?: string | null
  /** null: shown in both spaces, like appointments that take time either way. */
  space: Space | null
  /** Where the block comes from. Blocks from Google are replaced on every sync. */
  source: 'local' | 'google'
  /** The id of the event at its source, to recognise it on the next sync. Local blocks get one once written to Google. */
  externalId: string | null
  /** When the block was last changed here, for blocks that live at Google too. */
  modifiedAt?: number
  /** When the block was last written to Google. Changed later than that: Google still has to hear of it. */
  pushedAt?: number
}

/** An image pasted into the app and kept with the task made from it. */
export interface Attachment {
  id: string
  taskId: string
  blob: Blob
  createdAt: number
}

/* ----- collections: lists of one's own, like recipes, books or films ----- */

export type FieldType = 'text' | 'select' | 'checkbox' | 'rating' | 'number' | 'date'

/** A column of a collection, added and named by the user. */
export interface CollectionField {
  id: string
  name: string
  type: FieldType
}

/** A list of the user's own making: its name, its columns and how it is shown. */
export interface Collection {
  id: string
  name: string
  color: string
  /** null: shown whatever space is on screen. */
  space: Space | null
  fields: CollectionField[]
  view: 'table' | 'cards'
  sortIndex: number
  createdAt: number
}

export type FieldValue = string | number | boolean

/** One row of a collection: a recipe, a book, a film. */
export interface Item {
  id: string
  collectionId: string
  title: string
  note: string
  /** A web address that belongs to the entry; empty when there is none. */
  link: string
  /** By field id. A field without a value is simply missing. */
  values: Record<string, FieldValue>
  sortIndex: number
  createdAt: number
}

/** A file kept with an entry: a PDF, a photo. Stays on this device like everything else. */
export interface ItemFile {
  id: string
  itemId: string
  name: string
  blob: Blob
  createdAt: number
}

/* ----- the day screen as the user arranged it ----- */

/** What the day screen shows where. Entries are widget ids: 'tasks', 'timeline', 'agenda', 'inbox' or 'collection:<id>'. */
export interface DayLayout {
  main: string[]
  side: string[]
  /** The row of weekdays under the date. */
  strip: boolean
  /** The three numbers beside it. */
  stats: boolean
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
  /** Whether the week calendar shows the tasks that still have no time, to drag them in. */
  calendarShelf: boolean
  /** The arrangement of the day screen, one for each way of working. */
  dashboard: Record<'list' | 'timebox', DayLayout>
  /** OAuth client id for the Google Calendar sync; empty while not set up. */
  googleClientId: string
  googleSyncedAt: number | null
  /** Colours given to Google events by their title; events that arrive later wear them too. */
  googleColors: Record<string, string>
  /** Events deleted here that still have to be deleted at Google. */
  googleDeleted: string[]
}

export const DEFAULT_DASHBOARD: Settings['dashboard'] = {
  list: { main: ['tasks'], side: ['agenda', 'inbox'], strip: true, stats: true },
  timebox: { main: ['tasks'], side: ['timeline'], strip: true, stats: true },
}

export const DEFAULT_SETTINGS: Settings = {
  language: null,
  theme: 'dark',
  weekStart: 1,
  insertAt: 'bottom',
  space: 'work',
  dayMode: 'list',
  calendarShelf: true,
  dashboard: DEFAULT_DASHBOARD,
  googleClientId: '',
  googleSyncedAt: null,
  googleColors: {},
  googleDeleted: [],
}

/** The durations offered for picking with one click, in minutes. */
export const DURATIONS = [15, 30, 45, 60, 90, 120, 180]

/** Muted, earthy colours for projects, tasks and appointments; they sit calmly on both the light and the dark theme.
    The second eight came later: new ones go to the end, so stored colours and the tags' colours keep their place. */
export const PROJECT_COLORS = ['#c9755f', '#d39a4a', '#a8a352', '#6f9a6a', '#5f9aa0', '#7b8fc0', '#a67fb5', '#9a948a', '#b5524a', '#cf7f9a', '#a9744f', '#86a84f', '#4f9a80', '#5b86b5', '#6f6fb8', '#8f5f8f']
