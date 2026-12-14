import Dexie, { type EntityTable } from 'dexie'
import { DEFAULT_SETTINGS, type CalendarBlock, type Mission, type Settings, type Task, type TimeEntry } from './types'

/** The settings live in one row so they travel with the rest of the data. */
export interface SettingsRow extends Settings {
  id: 'settings'
}

/** IndexedDB on this device is the source of truth; nothing leaves the browser. */
export class KompassDB extends Dexie {
  missions!: EntityTable<Mission, 'id'>
  tasks!: EntityTable<Task, 'id'>
  timeEntries!: EntityTable<TimeEntry, 'id'>
  blocks!: EntityTable<CalendarBlock, 'id'>
  settings!: EntityTable<SettingsRow, 'id'>

  constructor(name = 'kompass') {
    super(name)
    this.version(1).stores({
      missions: 'id, status, createdAt',
      tasks: 'id, missionId, plannedFor, status',
      timeEntries: 'id, taskId, start',
      blocks: 'id, taskId, start',
      settings: 'id',
    })
  }
}

export const db = new KompassDB()

export async function readSettings(database: KompassDB = db): Promise<Settings> {
  const row = await database.settings.get('settings')
  if (!row) return DEFAULT_SETTINGS
  const { id: _id, ...settings } = row
  return { ...DEFAULT_SETTINGS, ...settings }
}
