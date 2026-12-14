/** Calendar day in local time, written 'YYYY-MM-DD'. */
export type ISODate = string

export type MissionStatus = 'active' | 'paused' | 'achieved'

/** A long-term goal. Time tracked on its tasks counts as mission hours. */
export interface Mission {
  id: string
  title: string
  description: string
  color: string
  status: MissionStatus
  /** Hours the user wants to put into the mission in total. */
  targetHours: number | null
  createdAt: number
  /** Set when the status changed to achieved; shown as a milestone in the review. */
  achievedAt: number | null
}

export interface Task {
  id: string
  /** null: a task without a mission. Allowed, but its time is not mission time. */
  missionId: string | null
  title: string
  estimateMin: number | null
  status: 'open' | 'done'
  /** Position inside its day (or inside the backlog). Lower comes first. */
  sortIndex: number
  /** The day the task is planned for; null means backlog. */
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

/** A block on the timeline: a task planned for a time, or an appointment from outside. */
export interface CalendarBlock {
  id: string
  taskId: string | null
  title: string
  start: number
  end: number
  type: 'planned' | 'external'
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
  /** Mission hours the user aims for per week; the bar on the home screen fills towards it. */
  weeklyGoalHours: number
}

export const DEFAULT_SETTINGS: Settings = { language: null, theme: 'system', weekStart: 1, insertAt: 'bottom', weeklyGoalHours: 20 }

export const MISSION_COLORS = ['#e07a1f', '#d1495b', '#7b5ea7', '#3d7dca', '#1f9d8a', '#5a9a3c', '#c2578f', '#7a7265']
