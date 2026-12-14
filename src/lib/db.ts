import Dexie, { type EntityTable } from 'dexie'
import { DEFAULT_SETTINGS, type Attachment, type CalendarBlock, type Project, type Settings, type Task, type TimeEntry } from './types'

/** The settings live in one row so they travel with the rest of the data. */
export interface SettingsRow extends Settings {
  id: 'settings'
}

/** IndexedDB on this device is the source of truth; nothing leaves the browser. */
export class PlannerDB extends Dexie {
  projects!: EntityTable<Project, 'id'>
  tasks!: EntityTable<Task, 'id'>
  timeEntries!: EntityTable<TimeEntry, 'id'>
  blocks!: EntityTable<CalendarBlock, 'id'>
  attachments!: EntityTable<Attachment, 'id'>
  settings!: EntityTable<SettingsRow, 'id'>

  constructor(name = 'dayplanner') {
    super(name)
    this.version(1).stores({
      projects: 'id, status, createdAt',
      tasks: 'id, projectId, plannedFor, status',
      timeEntries: 'id, taskId, start',
      blocks: 'id, taskId, start, source',
      attachments: 'id, taskId',
      settings: 'id',
    })
  }
}

export const db = new PlannerDB()

export async function readSettings(database: PlannerDB = db): Promise<Settings> {
  const row = await database.settings.get('settings')
  if (!row) return DEFAULT_SETTINGS
  const { id: _id, ...settings } = row
  return { ...DEFAULT_SETTINGS, ...settings }
}
