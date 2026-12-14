'use client'

import { DndContext, DragOverlay, KeyboardSensor, MouseSensor, pointerWithin, rectIntersection, TouchSensor, useDroppable, useSensor, useSensors, type CollisionDetection, type DragEndEvent } from '@dnd-kit/core'
import { SortableContext, sortableKeyboardCoordinates, verticalListSortingStrategy } from '@dnd-kit/sortable'
import { useLocale, useTranslations } from 'next-intl'
import { useState, type ReactNode } from 'react'
import { useAppUI } from '@/components/app-ui'
import { QuickAdd } from '@/components/quick-add'
import { SortableTaskCard, TaskCard } from '@/components/task-card'
import { cx, Dot } from '@/components/ui'
import { useData, useNow } from '@/lib/data'
import { dayMonthShort, fmtMinutes, rangeDays, weekdayLong } from '@/lib/dates'
import { BACKLOG, doneTasksOf, openTasksOf, runningEntry, trackedByTask } from '@/lib/logic'
import { repo } from '@/lib/repo'
import type { ISODate, Task } from '@/lib/types'

const NONE = 'none'
/** Drop targets: a day ("2026-12-14") or the backlog of a project ("backlog:<project id | none>"). */
const backlogId = (projectId: string | null) => `backlog:${projectId ?? NONE}`

/** Under the pointer a task card beats the list around it; between lists the nearest list wins. */
const collision: CollisionDetection = (args) => {
  const hits = pointerWithin(args)
  if (hits.length === 0) return rectIntersection(args)
  const card = hits.find((h) => h.data?.droppableContainer.data.current?.type === 'task')
  return [card ?? hits[0]]
}

function DropList({ id, children, className }: { id: string; children: ReactNode; className?: string }) {
  const { setNodeRef, isOver } = useDroppable({ id, data: { type: 'list', listKey: id } })
  return (
    <div ref={setNodeRef} className={cx('rounded-xl transition-colors', isOver && 'bg-accent-soft', className)}>
      {children}
    </div>
  )
}

/** The coming days side by side, and below them what is not planned yet, per project. */
export function PlanView() {
  const t = useTranslations('plan')
  const c = useTranslations('common')
  const locale = useLocale()
  const { today, tasks, entries, projects, projectById } = useData()
  const ui = useAppUI()
  const now = useNow()
  const [dragId, setDragId] = useState<string | null>(null)
  const days = rangeDays(today, 7)
  const tracked = trackedByTask(entries, now)
  const runningId = runningEntry(entries)?.taskId
  const backlog = openTasksOf(tasks, BACKLOG)
  const groups: Array<{ id: string | null; title: string; color: string | null }> = [...projects.filter((m) => m.status !== 'done').map((m) => ({ id: m.id, title: m.title, color: m.color })), { id: null, title: c('noProject'), color: null }]
  const dragTask = dragId ? tasks.find((x) => x.id === dragId) : undefined

  const sensors = useSensors(
    useSensor(MouseSensor, { activationConstraint: { distance: 4 } }),
    useSensor(TouchSensor, { activationConstraint: { delay: 150, tolerance: 6 } }),
    useSensor(KeyboardSensor, { coordinateGetter: sortableKeyboardCoordinates }),
  )

  const onDragEnd = ({ active, over }: DragEndEvent) => {
    setDragId(null)
    if (!over || active.id === over.id) return
    const task = tasks.find((x) => x.id === active.id)
    const target = over.data.current?.listKey as string | undefined
    if (!task || !target) return
    const overTask = over.data.current?.type === 'task' ? String(over.id) : null
    if (target.startsWith('backlog:')) {
      const projectId = target === backlogId(null) ? null : target.slice('backlog:'.length)
      void (async () => {
        if (task.projectId !== projectId) await repo.updateTask(task.id, { projectId })
        await repo.moveTaskOver(task.id, BACKLOG, overTask)
      })()
      return
    }
    void repo.moveTaskOver(task.id, target, overTask)
  }

  const card = (task: Task) => ({ task, project: task.projectId ? projectById.get(task.projectId) : undefined, trackedMs: tracked.get(task.id) ?? 0, running: runningId === task.id, selected: ui.selectedId === task.id })

  const column = (day: ISODate, i: number) => {
    const open = openTasksOf(tasks, day)
    const done = doneTasksOf(tasks, day)
    const estimate = open.reduce((sum, x) => sum + (x.estimateMin ?? 0), 0)
    return (
      <section key={day} aria-label={`${weekdayLong(day, locale)}, ${dayMonthShort(day, locale)}`} className="flex w-64 shrink-0 flex-col">
        <header className="mb-2 flex items-baseline justify-between gap-2 px-1">
          <h2 className="font-semibold">
            {i === 0 ? <span className="accent-serif text-lg text-accent-ink">{t('today')}</span> : i === 1 ? t('tomorrow') : weekdayLong(day, locale)}
            <span className="ml-2 text-sm font-normal text-muted">{dayMonthShort(day, locale)}</span>
          </h2>
          {estimate > 0 && <span className="tnum text-xs text-muted">{fmtMinutes(estimate)}</span>}
        </header>
        <DropList id={day} className="flex min-h-32 flex-1 flex-col gap-2 border border-line bg-surface-2/60 p-2">
          <SortableContext items={open.map((x) => x.id)} strategy={verticalListSortingStrategy}>
            <ul className="space-y-2">
              {open.map((task) => (
                <SortableTaskCard key={task.id} listKey={day} compact {...card(task)} />
              ))}
            </ul>
          </SortableContext>
          {done.length > 0 && (
            <ul className="space-y-2">
              {done.map((task) => (
                <TaskCard key={task.id} compact {...card(task)} />
              ))}
            </ul>
          )}
          <div className="mt-auto pt-1">
            <QuickAdd plannedFor={day} compact placeholder={t('add')} />
          </div>
        </DropList>
      </section>
    )
  }

  return (
    <div>
      <header className="mb-6">
        <h1 className="text-4xl font-semibold tracking-tight lg:text-5xl">
          <span className="accent-serif text-accent-ink">{t('titleAccent')}</span> {t('title')}
        </h1>
        <p className="mt-2 max-w-2xl text-muted">{t('intro')}</p>
      </header>
      <DndContext sensors={sensors} collisionDetection={collision} onDragStart={(e) => setDragId(String(e.active.id))} onDragEnd={onDragEnd} onDragCancel={() => setDragId(null)}>
        <div className="-mx-4 overflow-x-auto px-4 pb-4 sm:-mx-6 sm:px-6 lg:-mx-10 lg:px-10">
          <div className="flex gap-4">{days.map(column)}</div>
        </div>

        <section aria-labelledby="backlog-title" className="mt-8">
          <h2 id="backlog-title" className="text-lg font-semibold">
            {t('inbox')}
          </h2>
          <p className="mt-1 mb-4 text-sm text-muted">{t('inboxHint')}</p>
          <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
            {groups.map((g) => {
              const list = backlog.filter((x) => x.projectId === g.id)
              return (
                <DropList key={g.id ?? NONE} id={backlogId(g.id)} className="border border-line bg-surface p-3">
                  <h3 className="mb-2 flex items-center gap-2 px-1 text-sm font-semibold">
                    <Dot color={g.color} />
                    <span className="truncate">{g.title}</span>
                    <span className="tnum font-normal text-muted">{list.length}</span>
                  </h3>
                  <SortableContext items={list.map((x) => x.id)} strategy={verticalListSortingStrategy}>
                    <ul className="space-y-2">
                      {list.map((task) => (
                        <SortableTaskCard key={task.id} listKey={backlogId(g.id)} compact {...card(task)} project={undefined} />
                      ))}
                    </ul>
                  </SortableContext>
                  <div className="mt-2">
                    <QuickAdd plannedFor={null} projectId={g.id} compact placeholder={t('add')} />
                  </div>
                </DropList>
              )
            })}
          </div>
        </section>
        <DragOverlay>{dragTask && <ul className="w-60"><TaskCard compact {...card(dragTask)} overlay /></ul>}</DragOverlay>
      </DndContext>
    </div>
  )
}
