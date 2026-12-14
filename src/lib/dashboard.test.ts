import { describe, expect, it } from 'vitest'
import { addWidget, cleanLayout, hiddenWidgets, removeWidget, shiftWidget, switchColumn } from './dashboard'
import { DEFAULT_DASHBOARD } from './types'

const list = DEFAULT_DASHBOARD.list

describe('day screen layout', () => {
  it('falls back to the default and repairs what is stored', () => {
    expect(cleanLayout(undefined, 'list', [])).toEqual(list)
    expect(cleanLayout(undefined, 'timebox', [])).toEqual(DEFAULT_DASHBOARD.timebox)
    const stored = { main: ['agenda', 'agenda', 'collection:gone', 'nonsense'], side: ['collection:c1', 'agenda'], strip: false }
    expect(cleanLayout(stored, 'list', ['c1'])).toEqual({ main: ['tasks', 'agenda'], side: ['collection:c1'], strip: false, stats: true })
  })

  it('adds, removes and lists what is hidden', () => {
    const shown = addWidget(list, 'collection:c1')
    expect(shown.side).toEqual(['agenda', 'inbox', 'collection:c1'])
    expect(addWidget(shown, 'collection:c1')).toBe(shown)
    expect(addWidget(list, 'timeline', 'main').main).toEqual(['tasks', 'timeline'])
    expect(hiddenWidgets(shown, ['c1', 'c2'])).toEqual(['timeline', 'collection:c2'])
    expect(removeWidget(shown, 'agenda').side).toEqual(['inbox', 'collection:c1'])
  })

  it('never removes the task list', () => {
    expect(removeWidget(list, 'tasks')).toBe(list)
  })

  it('moves inside a column and across', () => {
    expect(shiftWidget(list, 'inbox', -1).side).toEqual(['inbox', 'agenda'])
    expect(shiftWidget(list, 'inbox', 1)).toBe(list)
    expect(shiftWidget(list, 'agenda', -1)).toBe(list)
    expect(switchColumn(list, 'agenda')).toMatchObject({ main: ['tasks', 'agenda'], side: ['inbox'] })
    expect(switchColumn(list, 'tasks')).toMatchObject({ main: [], side: ['agenda', 'inbox', 'tasks'] })
  })
})
