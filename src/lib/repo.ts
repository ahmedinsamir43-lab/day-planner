/* Every write to the database goes through here, so the rules that span tables
   (one timer at a time, ticking a task stops its timer) hold wherever they are triggered. */
import { db as defaultDb, type KompassDB } from './db'
import { BACKLOG, movePatches, rolloverPatches, sortIndexFor, type ListKey } from './logic'
import { DEFAULT_SETTINGS, MISSION_COLORS, type CalendarBlock, type ISODate, type Mission, type Settings, type Task } from './types'

export const uid = (): string => crypto.randomUUID()

/** Timer runs shorter than this are a slip of the finger and are not kept. */
export const MIN_ENTRY_MS = 1000

export interface NewTask {
  title: string
  plannedFor: ISODate | null
  missionId?: string | null
  estimateMin?: number | null
  at?: 'top' | 'bottom'
}

export function makeRepo(db: KompassDB) {
  /** Ends the running entry, if any. Call inside a transaction on timeEntries. */
  async function stopRunning(now: number, onlyTaskId?: string): Promise<void> {
    const running = await db.timeEntries.filter((e) => e.end === null).toArray()
    for (const e of running) {
      if (onlyTaskId && e.taskId !== onlyTaskId) continue
      if (now - e.start < MIN_ENTRY_MS) await db.timeEntries.delete(e.id)
      else await db.timeEntries.update(e.id, { end: now })
    }
  }

  return {
    /* ----- missions ----- */

    async createMission(input: { title: string; description?: string; color?: string; targetHours?: number | null }, now = Date.now()): Promise<string | null> {
      const title = input.title.trim()
      if (!title) return null
      const count = await db.missions.count()
      const mission: Mission = {
        id: uid(),
        title,
        description: input.description?.trim() ?? '',
        color: input.color ?? MISSION_COLORS[count % MISSION_COLORS.length],
        status: 'active',
        targetHours: input.targetHours ?? null,
        createdAt: now,
        achievedAt: null,
      }
      await db.missions.add(mission)
      return mission.id
    },

    async updateMission(id: string, patch: Partial<Omit<Mission, 'id' | 'createdAt' | 'achievedAt'>>, now = Date.now()): Promise<void> {
      await db.transaction('rw', db.missions, async () => {
        const mission = await db.missions.get(id)
        if (!mission) return
        const next: Partial<Mission> = { ...patch }
        if (patch.status && patch.status !== mission.status) next.achievedAt = patch.status === 'achieved' ? now : null
        await db.missions.update(id, next)
      })
    },

    /** Deletes a mission. Its tasks and their tracked time stay, without a mission. */
    async deleteMission(id: string): Promise<void> {
      await db.transaction('rw', db.missions, db.tasks, async () => {
        await db.tasks.where('missionId').equals(id).modify({ missionId: null })
        await db.missions.delete(id)
      })
    },

    /* ----- tasks ----- */

    async addTask(input: NewTask, now = Date.now()): Promise<string | null> {
      const title = input.title.trim()
      if (!title) return null
      const id = uid()
      await db.transaction('rw', db.tasks, async () => {
        const key: ListKey = input.plannedFor ?? BACKLOG
        const all = await db.tasks.toArray()
        const task: Task = {
          id,
          missionId: input.missionId ?? null,
          title,
          estimateMin: input.estimateMin ?? null,
          status: 'open',
          sortIndex: sortIndexFor(all, key, input.at ?? 'bottom'),
          plannedFor: input.plannedFor,
          doneAt: null,
          createdAt: now,
        }
        await db.tasks.add(task)
      })
      return id
    },

    async updateTask(id: string, patch: Partial<Pick<Task, 'title' | 'missionId' | 'estimateMin'>>): Promise<void> {
      await db.tasks.update(id, patch)
    },

    /** Ticks or reopens a task. Ticking stops its running timer. */
    async toggleTask(id: string, now = Date.now()): Promise<void> {
      await db.transaction('rw', db.tasks, db.timeEntries, async () => {
        const task = await db.tasks.get(id)
        if (!task) return
        if (task.status === 'done') {
          const all = await db.tasks.toArray()
          await db.tasks.update(id, { status: 'open', doneAt: null, sortIndex: sortIndexFor(all, task.plannedFor ?? BACKLOG, 'bottom') })
          return
        }
        await stopRunning(now, id)
        await db.tasks.update(id, { status: 'done', doneAt: now })
      })
    },

    /** Deletes a task with its tracked time. Blocks planned for it stay as plain blocks. */
    async deleteTask(id: string): Promise<void> {
      await db.transaction('rw', db.tasks, db.timeEntries, db.blocks, async () => {
        await db.timeEntries.where('taskId').equals(id).delete()
        await db.blocks.where('taskId').equals(id).modify({ taskId: null })
        await db.tasks.delete(id)
      })
    },

    /** Puts an open task at a position of a day or of the backlog. */
    async moveTask(id: string, key: ListKey, index: number): Promise<void> {
      await db.transaction('rw', db.tasks, async () => {
        for (const { id: taskId, ...patch } of movePatches(await db.tasks.toArray(), id, key, index)) {
          await db.tasks.update(taskId, patch)
        }
      })
    },

    /** Moves a task to the end of a day or of the backlog. */
    async sendTask(id: string, key: ListKey): Promise<void> {
      await this.moveTask(id, key, Number.MAX_SAFE_INTEGER)
    },

    /** Carries unfinished tasks of past days over to today. */
    async rollover(today: ISODate): Promise<void> {
      await db.transaction('rw', db.tasks, async () => {
        for (const { id, ...patch } of rolloverPatches(await db.tasks.toArray(), today)) {
          await db.tasks.update(id, patch)
        }
      })
    },

    /* ----- timer ----- */

    /** Starts the timer on a task. Only one runs at a time: any other is stopped first.
        The start timestamp is stored, so the timer survives a reload or a closed tab. */
    async startTimer(taskId: string, now = Date.now()): Promise<void> {
      await db.transaction('rw', db.tasks, db.timeEntries, async () => {
        const task = await db.tasks.get(taskId)
        if (!task || task.status === 'done') return
        const running = await db.timeEntries.filter((e) => e.end === null).first()
        if (running?.taskId === taskId) return
        await stopRunning(now)
        await db.timeEntries.add({ id: uid(), taskId, start: now, end: null })
      })
    },

    async stopTimer(now = Date.now()): Promise<void> {
      await db.transaction('rw', db.timeEntries, () => stopRunning(now))
    },

    /** Starts the task's timer, or stops it if it is the one running. */
    async toggleTimer(taskId: string, now = Date.now()): Promise<void> {
      const running = await db.timeEntries.filter((e) => e.end === null).first()
      if (running?.taskId === taskId) await this.stopTimer(now)
      else await this.startTimer(taskId, now)
    },

    async updateEntry(id: string, patch: { start?: number; end?: number }): Promise<void> {
      await db.timeEntries.update(id, patch)
    },

    async deleteEntry(id: string): Promise<void> {
      await db.timeEntries.delete(id)
    },

    /* ----- calendar blocks ----- */

    async addBlock(block: Omit<CalendarBlock, 'id'>): Promise<string | null> {
      if (block.end <= block.start) return null
      const id = uid()
      await db.blocks.add({ ...block, id })
      return id
    },

    async updateBlock(id: string, patch: Partial<Omit<CalendarBlock, 'id'>>): Promise<void> {
      await db.blocks.update(id, patch)
    },

    async deleteBlock(id: string): Promise<void> {
      await db.blocks.delete(id)
    },

    /* ----- settings and backup ----- */

    async updateSettings(patch: Partial<Settings>): Promise<void> {
      await db.transaction('rw', db.settings, async () => {
        const row = await db.settings.get('settings')
        if (row) await db.settings.update('settings', patch)
        else await db.settings.add({ id: 'settings', ...DEFAULT_SETTINGS, ...patch })
      })
    },
  }
}

export const repo = makeRepo(defaultDb)
