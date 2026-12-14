'use client'

import { useDroppable } from '@dnd-kit/core'
import { useLocale, useTranslations } from 'next-intl'
import { useEffect, useRef, useState, type PointerEvent as ReactPointerEvent, type ReactNode } from 'react'
import { useData, useNow } from '@/lib/data'
import { atMinutes, dayOfMonth, dayStart, fmtClock, fmtHours, fmtMinutes, fmtTime, minutesOfDay, toISO, weekdayShort } from '@/lib/dates'
import { blockColor, blocksOfDay, clipToDay, daySplit, taskColor } from '@/lib/logic'
import { repo } from '@/lib/repo'
import type { CalendarBlock, ISODate } from '@/lib/types'
import { BlockDialog } from './block-dialog'
import type { DropPreview } from './timeline-drop'
import { cx } from './ui'

const SNAP = 15
const MIN_MS = 60_000
const snap = (min: number) => Math.round(min / SNAP) * SNAP
const clamp = (n: number, lo: number, hi: number) => Math.max(lo, Math.min(hi, n))

type Drag =
  | { mode: 'create'; day: ISODate; anchor: number; startMin: number; endMin: number; moved: boolean; x: number; y: number }
  | { mode: 'move'; id: string; grab: number; start: number; end: number; moved: boolean; x: number; y: number }
  | { mode: 'resize'; id: string; start: number; end: number; moved: boolean; x: number; y: number }

type Editing = { block: CalendarBlock } | { draft: { start: number; end: number } } | null

/** Lets tasks be dropped on a day column. Only mounted where a drag-and-drop context exists. */
function DropColumn({ day, children, className }: { day: ISODate; children: ReactNode; className: string }) {
  const { setNodeRef, isOver } = useDroppable({ id: `timeline:${day}`, data: { type: 'timeline', day } })
  return (
    <div ref={setNodeRef} data-timeline-day={day} className={cx(className, isOver && 'bg-accent-soft/40')}>
      {children}
    </div>
  )
}

/** The hour grid of one or more days: planned blocks in project colour, appointments from
    outside in neutral grey, finished tasks hatched, tracked time as a narrow strip, and a line for the current time.
    Blocks are drawn, moved and resized with the mouse; every change is also possible in the dialog. */
export function TimeGrid({ days, hourHeight = 48, header, droppable, preview, className }: { days: ISODate[]; hourHeight?: number; header?: boolean; droppable?: boolean; preview?: DropPreview | null; className?: string }) {
  const t = useTranslations('block')
  const locale = useLocale()
  const { blocks: focused, fadedBlocks, entries, allTasks: tasks, projectById, today } = useData()
  // The blocks of the hidden space stay in the grid, pale: the time is taken either way.
  const blocks = fadedBlocks.length ? [...focused, ...fadedBlocks] : focused
  const pale = new Set(fadedBlocks.map((b) => b.id))
  const now = useNow(30_000)
  const scroller = useRef<HTMLDivElement>(null)
  const cols = useRef<HTMLDivElement>(null)
  const lastPointer = useRef('mouse')
  const [drag, setDrag] = useState<Drag | null>(null)
  const [editing, setEditing] = useState<Editing>(null)
  const px = (min: number) => (min / 60) * hourHeight
  const taskById = new Map(tasks.map((x) => [x.id, x]))
  const tracked = (day: ISODate) => {
    const ms = daySplit(entries, tasks, day, now).total
    return ms >= 60_000 ? `${fmtHours(ms, locale)} h` : ''
  }

  // Open at a useful hour: a little before now, or the start of a working day.
  useEffect(() => {
    const el = scroller.current
    if (el) el.scrollTop = Math.max(0, ((minutesOfDay(Date.now()) - 120) / 60) * hourHeight)
  }, [hourHeight])

  const locate = (e: { clientX: number; clientY: number }) => {
    const rect = (cols.current as HTMLDivElement).getBoundingClientRect()
    const index = clamp(Math.floor(((e.clientX - rect.left) / rect.width) * days.length), 0, days.length - 1)
    return { day: days[index], min: clamp(((e.clientY - rect.top) / hourHeight) * 60, 0, 1440) }
  }

  const onPointerDown = (e: ReactPointerEvent<HTMLDivElement>) => {
    lastPointer.current = e.pointerType
    if (e.pointerType === 'touch' || e.button !== 0) return
    const target = e.target as HTMLElement
    const el = target.closest<HTMLElement>('[data-block-id]')
    const { day, min } = locate(e)
    const base = { moved: false, x: e.clientX, y: e.clientY }
    if (el) {
      const block = blocks.find((b) => b.id === el.dataset.blockId)
      if (!block) return
      // Blocks from Google are replaced on every sync, so moving them here would not last.
      if (block.source === 'google') return setEditing({ block })
      if (target.closest('[data-resize]')) setDrag({ mode: 'resize', id: block.id, start: block.start, end: block.end, ...base })
      else setDrag({ mode: 'move', id: block.id, grab: min - (block.start - dayStart(day)) / MIN_MS, start: block.start, end: block.end, ...base })
    } else {
      const anchor = Math.min(Math.floor(min / SNAP) * SNAP, 1440 - SNAP)
      setDrag({ mode: 'create', day, anchor, startMin: anchor, endMin: anchor + SNAP, ...base })
    }
    e.currentTarget.setPointerCapture(e.pointerId)
  }

  const onPointerMove = (e: ReactPointerEvent<HTMLDivElement>) => {
    if (!drag) return
    const moved = drag.moved || Math.hypot(e.clientX - drag.x, e.clientY - drag.y) > 4
    if (!moved) return
    const { day, min } = locate(e)
    if (drag.mode === 'create') {
      const cur = snap(min)
      setDrag({ ...drag, moved, startMin: Math.min(drag.anchor, cur), endMin: Math.max(drag.anchor + SNAP, cur) })
    } else if (drag.mode === 'move') {
      const length = drag.end - drag.start
      const startMin = clamp(snap(min - drag.grab), 0, Math.max(0, 1440 - Math.round(length / MIN_MS)))
      const start = atMinutes(day, startMin)
      setDrag({ ...drag, moved, start, end: start + length })
    } else {
      const startDay = toISO(new Date(drag.start))
      const end = Math.max(drag.start + SNAP * MIN_MS, atMinutes(startDay, Math.min(snap(min), 1440)))
      setDrag({ ...drag, moved, end })
    }
  }

  const onPointerUp = () => {
    if (!drag) return
    setDrag(null)
    if (drag.mode === 'create') {
      const endMin = drag.moved ? drag.endMin : Math.min(drag.anchor + 60, 1440)
      setEditing({ draft: { start: atMinutes(drag.day, drag.startMin), end: atMinutes(drag.day, endMin) } })
      return
    }
    const block = blocks.find((b) => b.id === drag.id)
    if (!block) return
    if (drag.moved) void repo.updateBlock(block.id, { start: drag.start, end: drag.end })
    else setEditing({ block })
  }

  // Touch has no drawing: a tap opens the block, or a one-hour draft at the tapped time.
  const onClick = (e: React.MouseEvent<HTMLDivElement>) => {
    if (lastPointer.current !== 'touch') return
    const el = (e.target as HTMLElement).closest<HTMLElement>('[data-block-id]')
    const block = el ? blocks.find((b) => b.id === el.dataset.blockId) : undefined
    if (block) return setEditing({ block })
    const { day, min } = locate(e)
    const start = Math.min(Math.floor(min / 30) * 30, 1380)
    setEditing({ draft: { start: atMinutes(day, start), end: atMinutes(day, start + 60) } })
  }

  const shown = drag && drag.mode !== 'create' ? blocks.map((b) => (b.id === drag.id ? { ...b, start: drag.start, end: drag.end } : b)) : blocks

  const renderDay = (day: ISODate) => {
    const strips = []
    for (const e of entries) {
      const c = clipToDay(e.start, e.end ?? now, day)
      if (c) strips.push({ e, ...c })
    }
    return (
      <>
        {strips.map(({ e, startMin, endMin }) => {
          const task = taskById.get(e.taskId)
          const color = taskColor(task, projectById)
          return (
            <div
              key={e.id}
              title={`${task?.title ?? ''} · ${fmtClock((e.end ?? now) - e.start)}`}
              className="pointer-events-none absolute left-0.5 w-1.5 rounded-full"
              style={{ top: px(startMin), height: Math.max(3, px(endMin - startMin)), background: color ?? 'var(--muted)' }}
            />
          )
        })}
        {blocksOfDay(shown, day).map(({ item: b, startMin, endMin, col, cols: n }) => {
          const task = b.taskId ? taskById.get(b.taskId) : undefined
          const external = b.type === 'external'
          const own = blockColor(b, task, projectById)
          const color = own ?? (external ? 'var(--line-strong)' : 'var(--muted)')
          const height = Math.max(px(SNAP) - 2, px(endMin - startMin) - 2)
          const done = task?.status === 'done'
          // Over is over: what lies behind the now-line is hatched like finished work, whether ticked or not.
          const past = b.end <= now
          return (
            <div
              key={b.id}
              data-block-id={b.id}
              data-past={past ? '' : undefined}
              data-faded={pale.has(b.id) ? '' : undefined}
              role="button"
              tabIndex={0}
              aria-label={`${task?.title ?? b.title}, ${fmtTime(startMin)}–${fmtTime(endMin)}${external ? `, ${t('external')}` : ''}${done ? `, ${t('done')}` : past ? `, ${t('past')}` : ''}`}
              onKeyDown={(e) => {
                if (e.key === 'Enter' || e.key === ' ') {
                  e.preventDefault()
                  e.stopPropagation()
                  setEditing({ block: b })
                }
              }}
              className={cx('absolute overflow-hidden rounded-md border-l-[3px] px-2 select-none', height < 20 ? 'text-[10px] leading-[11px]' : 'py-1 text-xs leading-tight', b.source === 'google' ? 'cursor-pointer' : 'cursor-grab', (done || past) && 'hatch-done', pale.has(b.id) && 'faded', drag && drag.mode !== 'create' && drag.id === b.id && drag.moved && 'z-10 cursor-grabbing shadow-pop')}
              style={{
                top: px(startMin) + 1,
                height,
                left: `calc(10px + ${col / n} * (100% - 14px))`,
                width: `calc((100% - 14px) / ${n} - 2px)`,
                borderColor: color,
                backgroundColor: external && !own ? 'color-mix(in srgb, var(--muted) 16%, var(--surface))' : `color-mix(in srgb, ${color} ${done || past ? 14 : 24}%, var(--surface))`,
                ['--hatch' as string]: color,
              }}
            >
              <div className="truncate font-medium">{task?.title ?? b.title}</div>
              {height > 30 && (
                <div className="tnum mt-0.5 text-muted">
                  {fmtTime(startMin)} · {fmtMinutes(endMin - startMin)}
                </div>
              )}
              {b.source !== 'google' && <div data-resize className="absolute inset-x-0 bottom-0 h-1.5 cursor-ns-resize" />}
            </div>
          )
        })}
        {drag?.mode === 'create' && drag.day === day && drag.moved && (
          <div className="pointer-events-none absolute right-1 left-2.5 rounded-md border border-dashed border-accent-ink bg-accent-soft px-1.5 py-0.5 text-xs" style={{ top: px(drag.startMin), height: px(drag.endMin - drag.startMin) }}>
            <span className="tnum">
              {fmtTime(drag.startMin)}–{fmtTime(drag.endMin)}
            </span>
          </div>
        )}
        {preview?.day === day && (
          <div data-drop-preview className="pointer-events-none absolute right-1 left-2.5 z-20 overflow-hidden rounded-md border border-dashed border-accent-ink bg-accent-soft px-1.5 py-0.5 text-xs leading-tight" style={{ top: px(preview.startMin), height: Math.max(px(SNAP), px(preview.endMin - preview.startMin)) }}>
            <span className="tnum font-medium whitespace-nowrap">
              {fmtTime(preview.startMin)}–{fmtTime(preview.endMin)}
            </span>{' '}
            {preview.endMin - preview.startMin >= 45 && <span className="text-muted">{preview.title}</span>}
          </div>
        )}
        {day === today && (
          <div aria-hidden="true" data-now-line className="now-line pointer-events-none absolute inset-x-0 z-10" style={{ top: px(minutesOfDay(now)) }}>
            <span className="now-line-dot" />
          </div>
        )}
      </>
    )
  }

  const columnClass = 'relative min-w-0 flex-1 border-l border-line transition-colors'
  const lineColor = 'color-mix(in srgb, var(--line) 70%, transparent)'

  return (
    <div className={cx('flex min-h-0 flex-col', className)}>
      {header && (
        <div className="flex border-b border-line pl-12">
          {days.map((day) => (
            <div key={day} className="min-w-0 flex-1 border-l border-transparent px-2 pb-2">
              <p className={cx('text-xs', day === today ? 'font-semibold text-accent-ink' : 'text-muted')}>{weekdayShort(day, locale)}</p>
              <p className="flex items-baseline justify-between gap-2">
                <span className={cx('tnum text-xl font-semibold', day === today && 'text-accent-ink')}>{dayOfMonth(day)}</span>
                <span className="tnum truncate text-xs text-muted" title={t('trackedThatDay')}>
                  {tracked(day)}
                </span>
              </p>
            </div>
          ))}
        </div>
      )}
      <div ref={scroller} className="relative min-h-0 flex-1 overflow-y-auto overscroll-contain">
        <div className="flex" style={{ height: 24 * hourHeight }}>
          <div className="relative w-12 shrink-0" aria-hidden="true">
            {Array.from({ length: 23 }, (_, i) => (
              <span key={i} className="tnum absolute right-2 text-xs text-muted" style={{ top: (i + 1) * hourHeight - 8 }}>
                {fmtTime((i + 1) * 60)}
              </span>
            ))}
          </div>
          <div
            ref={cols}
            className="relative flex flex-1 touch-pan-y"
            style={{ backgroundColor: 'var(--timeline)', backgroundImage: `linear-gradient(to bottom, ${lineColor} 1px, transparent 1px)`, backgroundSize: `100% ${hourHeight}px` }}
            onPointerDown={onPointerDown}
            onPointerMove={onPointerMove}
            onPointerUp={onPointerUp}
            onPointerCancel={() => setDrag(null)}
            onClick={onClick}
          >
            {days.map((day) =>
              droppable ? (
                <DropColumn key={day} day={day} className={columnClass}>
                  {renderDay(day)}
                </DropColumn>
              ) : (
                <div key={day} className={columnClass}>
                  {renderDay(day)}
                </div>
              ),
            )}
          </div>
        </div>
      </div>
      {editing && ('block' in editing ? <BlockDialog key={editing.block.id} block={editing.block} onClose={() => setEditing(null)} /> : <BlockDialog draft={editing.draft} onClose={() => setEditing(null)} />)}
    </div>
  )
}
