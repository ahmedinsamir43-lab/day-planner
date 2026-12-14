'use client'

import type { DragEndEvent, DragMoveEvent, DragOverEvent } from '@dnd-kit/core'
import { useState } from 'react'
import { useData } from '@/lib/data'
import { atMinutes } from '@/lib/dates'
import { freeSlot } from '@/lib/logic'
import { repo } from '@/lib/repo'
import type { CalendarBlock, ISODate, Task } from '@/lib/types'

/** The working day that automatic planning fills, in minutes after midnight. */
export const PLAN_FROM = 8 * 60
export const PLAN_TO = 20 * 60
/** How long a task without an estimate is taken to be. */
export const DEFAULT_BOX_MIN = 30

export interface Slot {
  day: ISODate
  startMin: number
  endMin: number
}

/** Where a dragged task would land, shown on the timeline while it is still in the hand. */
export interface DropPreview extends Slot {
  title: string
}

/** The time box a task already has: the one on the given day, else any other. */
export const ownBlock = (blocks: CalendarBlock[], taskId: string, day: ISODate): CalendarBlock | undefined => {
  const own = blocks.filter((b) => b.taskId === taskId && b.source === 'local')
  return own.find((b) => b.start >= atMinutes(day, 0) && b.start < atMinutes(day, 1440)) ?? own[0]
}

/** Gives a task its time: the task moves to that day, and its time box is moved there or made. */
export async function boxTask(task: Task, blocks: CalendarBlock[], slot: Slot): Promise<void> {
  if (task.plannedFor !== slot.day) await repo.sendTask(task.id, slot.day)
  const span = { start: atMinutes(slot.day, slot.startMin), end: atMinutes(slot.day, slot.endMin) }
  const old = ownBlock(blocks, task.id, slot.day)
  if (old) await repo.updateBlock(old.id, span)
  else await repo.addBlock({ taskId: task.id, title: task.title, type: 'planned', ...span })
}

const pointerY = (e: Event): number | null => {
  if ('clientY' in e && typeof e.clientY === 'number') return e.clientY
  const touch = 'touches' in e ? (e as TouchEvent).touches[0] : undefined
  return touch ? touch.clientY : null
}

/** Dropping tasks on a time grid. The task lands at the time under the pointer, on the quarter hour and for
    as long as its estimate says; where that time is taken, it moves to the nearest gap. The preview shows
    the result before the task is let go. Needs a grid with `droppable` inside the same drag context. */
export function useTimelineDrop(hourHeight: number) {
  // Everything, the hidden space included: its tasks can be dragged too, and its blocks take their time.
  const { allTasks: tasks, allBlocks: blocks } = useData()
  const [preview, setPreview] = useState<DropPreview | null>(null)

  const slotOf = (e: DragMoveEvent | DragOverEvent | DragEndEvent): { task: Task; slot: Slot } | null => {
    const over = e.over?.data.current
    if (over?.type !== 'timeline') return null
    const task = tasks.find((x) => x.id === e.active.id)
    const day = over.day as ISODate
    const column = document.querySelector(`[data-timeline-day="${day}"]`)
    const card = e.active.rect.current.translated
    const initial = e.active.rect.current.initial
    if (!task || !column || !card) return null
    // The time is the one under the pointer: where the card was grabbed, carried along with it.
    const grabbedAt = e.activatorEvent ? pointerY(e.activatorEvent) : null
    const y = card.top + (grabbedAt !== null && initial ? Math.max(0, Math.min(grabbedAt - initial.top, card.height)) : 0)
    const want = ((y - column.getBoundingClientRect().top) / hourHeight) * 60
    const length = task.estimateMin ?? DEFAULT_BOX_MIN
    return { task, slot: { day, ...freeSlot(blocks, day, want, length, ownBlock(blocks, task.id, day)?.id) } }
  }

  // Called on every move and on every change of column: a move still reports the column it came from.
  const show = (e: DragMoveEvent | DragOverEvent) => {
    const found = slotOf(e)
    setPreview((old) => {
      if (!found) return null
      const next = { ...found.slot, title: found.task.title }
      return old && old.day === next.day && old.startMin === next.startMin && old.endMin === next.endMin ? old : next
    })
  }

  return {
    preview,
    onDragMove: show,
    onDragOver: show,
    cancel() {
      setPreview(null)
    },
    /** True when the task was let go over a time grid and has been given its time. */
    onDragEnd(e: DragEndEvent): boolean {
      setPreview(null)
      const found = slotOf(e)
      if (!found) return false
      void boxTask(found.task, blocks, found.slot)
      return true
    },
  }
}
