import { describe, expect, it } from 'vitest'
import { cleanValue, linkHost, matchesItem, normalizeLink, optionsOf, tagColor, templateFields } from './collections'
import { PROJECT_COLORS, type Item } from './types'

const item = (title: string, values: Item['values'] = {}, extra: Partial<Item> = {}): Item => ({ id: title, collectionId: 'c', title, note: '', link: '', values, sortIndex: 0, createdAt: 0, ...extra })

describe('links', () => {
  it('accepts web addresses and adds https where it is missing', () => {
    expect(normalizeLink(' chefkoch.de/rezept/1 ')).toBe('https://chefkoch.de/rezept/1')
    expect(normalizeLink('http://example.com')).toBe('http://example.com/')
    expect(linkHost('https://www.chefkoch.de/rezept/1')).toBe('chefkoch.de')
  })

  it('refuses everything that is not a web address', () => {
    for (const bad of ['', '   ', 'javascript:alert(1)', 'data:text/html,x', 'file:///etc/passwd', 'nur ein text', 'localhost']) expect(normalizeLink(bad)).toBe('')
    expect(linkHost('kaputt')).toBe('')
  })
})

describe('values and choices', () => {
  it('stores values in the shape of their column type', () => {
    expect(cleanValue('text', '  Clear ')).toBe('Clear')
    expect(cleanValue('select', '')).toBeNull()
    expect(cleanValue('checkbox', true)).toBe(true)
    expect(cleanValue('checkbox', false)).toBeNull()
    expect(cleanValue('rating', 3)).toBe(3)
    expect(cleanValue('rating', 0)).toBeNull()
    expect(cleanValue('rating', 'Vegan')).toBeNull()
    expect(cleanValue('number', '12,5')).toBe(12.5)
    expect(cleanValue('number', '')).toBeNull()
    expect(cleanValue('number', 'abc')).toBeNull()
    expect(cleanValue('date', '2026-12-14')).toBe('2026-12-14')
    expect(cleanValue('date', '14.12.2026')).toBeNull()
  })

  it('offers the used values of a select column, most used first', () => {
    const items = [item('a', { f: 'Vegan' }), item('b', { f: 'Vegetarisch' }), item('c', { f: ' Vegetarisch ' }), item('d', { f: true }), item('e')]
    expect(optionsOf(items, 'f')).toEqual(['Vegetarisch', 'Vegan'])
  })

  it('gives a tag the same colour every time, whatever its case', () => {
    expect(tagColor('Vegan')).toBe(tagColor(' vegan '))
    expect(PROJECT_COLORS).toContain(tagColor('Sachbuch'))
  })

  it('searches title, note, link and text values', () => {
    const dal = item('Linsen-Dal', { f: 'Vegan', n: 45 }, { note: 'mit Spinat', link: 'https://example.com/dal' })
    expect(matchesItem(dal, '')).toBe(true)
    expect(matchesItem(dal, 'dal spinat')).toBe(true)
    expect(matchesItem(dal, 'VEGAN')).toBe(true)
    expect(matchesItem(dal, 'example.com')).toBe(true)
    expect(matchesItem(dal, 'pasta')).toBe(false)
  })

  it('has named columns for every template in both languages', () => {
    expect(templateFields('blank', 'de')).toEqual([])
    expect(templateFields('recipes', 'de').map((f) => f.name)).toContain('Gekocht')
    expect(templateFields('books', 'en').map((f) => f.name)).toContain('Author')
  })
})
