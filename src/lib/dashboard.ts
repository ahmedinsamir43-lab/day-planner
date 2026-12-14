/* The day screen is made of widgets in two columns; the user decides which and where.
   Pure functions on the stored layout, so every change can be tested. */
import { DEFAULT_DASHBOARD, type DayLayout } from './types'

export type Column = 'main' | 'side'
export const BUILT_IN = ['tasks', 'timeline', 'agenda', 'inbox'] as const
/** The task list is what the screen is for; it can be moved but not removed. */
export const REQUIRED = 'tasks'

export const collectionWidget = (id: string) => `collection:${id}`
export const collectionOf = (widget: string): string | null => (widget.startsWith('collection:') ? widget.slice('collection:'.length) : null)

/** A stored layout made safe to show: unknown widgets and deleted collections dropped, no widget twice, the task list present. */
export function cleanLayout(layout: Partial<DayLayout> | undefined, mode: 'list' | 'timebox', collectionIds: Iterable<string>): DayLayout {
  const base = DEFAULT_DASHBOARD[mode]
  const known = new Set<string>([...BUILT_IN, ...[...collectionIds].map(collectionWidget)])
  const seen = new Set<string>()
  const keep = (ids: unknown): string[] => (Array.isArray(ids) ? ids : []).filter((id): id is string => typeof id === 'string' && known.has(id) && !seen.has(id) && Boolean(seen.add(id)))
  const main = keep(layout?.main ?? base.main)
  const side = keep(layout?.side ?? base.side)
  if (!seen.has(REQUIRED)) main.unshift(REQUIRED)
  return { main, side, strip: layout?.strip ?? base.strip, stats: layout?.stats ?? base.stats }
}

const columnOf = (layout: DayLayout, widget: string): Column | null => (layout.main.includes(widget) ? 'main' : layout.side.includes(widget) ? 'side' : null)

/** Widgets that could be shown but are not. */
export function hiddenWidgets(layout: DayLayout, collectionIds: Iterable<string>): string[] {
  return [...BUILT_IN, ...[...collectionIds].map(collectionWidget)].filter((w) => columnOf(layout, w) === null)
}

export function addWidget(layout: DayLayout, widget: string, column: Column = 'side'): DayLayout {
  if (columnOf(layout, widget)) return layout
  return { ...layout, [column]: [...layout[column], widget] }
}

export function removeWidget(layout: DayLayout, widget: string): DayLayout {
  if (widget === REQUIRED) return layout
  return { ...layout, main: layout.main.filter((w) => w !== widget), side: layout.side.filter((w) => w !== widget) }
}

/** One place up (-1) or down (+1) inside its column. */
export function shiftWidget(layout: DayLayout, widget: string, by: -1 | 1): DayLayout {
  const column = columnOf(layout, widget)
  if (!column) return layout
  const list = [...layout[column]]
  const from = list.indexOf(widget)
  const to = from + by
  if (to < 0 || to >= list.length) return layout
  ;[list[from], list[to]] = [list[to], list[from]]
  return { ...layout, [column]: list }
}

/** To the end of the other column. */
export function switchColumn(layout: DayLayout, widget: string): DayLayout {
  const column = columnOf(layout, widget)
  if (!column) return layout
  const other: Column = column === 'main' ? 'side' : 'main'
  return { ...layout, [column]: layout[column].filter((w) => w !== widget), [other]: [...layout[other], widget] }
}
