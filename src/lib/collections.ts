/* Collections are lists of the user's own: recipes, books, films, anything. Pure helpers here. */
import { PROJECT_COLORS, type CollectionField, type FieldType, type Item, type Language } from './types'

export const FIELD_TYPES: FieldType[] = ['text', 'select', 'checkbox', 'rating', 'number', 'date']

export type TemplateKey = 'blank' | 'recipes' | 'books' | 'films'

interface Template {
  name: Record<Language, string>
  fields: Array<{ name: Record<Language, string>; type: FieldType }>
}

/** Starting points, so a new collection is useful at once. Every column can be renamed, removed or added to. */
export const TEMPLATES: Record<TemplateKey, Template> = {
  blank: { name: { de: '', en: '' }, fields: [] },
  recipes: {
    name: { de: 'Rezepte', en: 'Recipes' },
    fields: [
      { name: { de: 'Art', en: 'Kind' }, type: 'select' },
      { name: { de: 'Dauer (Min.)', en: 'Time (min)' }, type: 'number' },
      { name: { de: 'Gekocht', en: 'Cooked' }, type: 'checkbox' },
      { name: { de: 'Bewertung', en: 'Rating' }, type: 'rating' },
    ],
  },
  books: {
    name: { de: 'Bücher', en: 'Books' },
    fields: [
      { name: { de: 'Status', en: 'Status' }, type: 'select' },
      { name: { de: 'Autor', en: 'Author' }, type: 'text' },
      { name: { de: 'Genre', en: 'Genre' }, type: 'select' },
      { name: { de: 'Bewertung', en: 'Rating' }, type: 'rating' },
    ],
  },
  films: {
    name: { de: 'Filme & Serien', en: 'Films & series' },
    fields: [
      { name: { de: 'Status', en: 'Status' }, type: 'select' },
      { name: { de: 'Genre', en: 'Genre' }, type: 'select' },
      { name: { de: 'Bewertung', en: 'Rating' }, type: 'rating' },
    ],
  },
}

export const templateFields = (key: TemplateKey, lang: Language): Array<Pick<CollectionField, 'name' | 'type'>> => TEMPLATES[key].fields.map((f) => ({ name: f.name[lang], type: f.type }))

/** A web address as typed, made safe to link to: http(s) only, "example.com/x" gets https. Empty when it is none. */
export function normalizeLink(raw: string): string {
  const text = raw.trim()
  if (!text || /\s/.test(text)) return ''
  const withScheme = /^[a-z][a-z\d+.-]*:/i.test(text) ? text : `https://${text}`
  try {
    const url = new URL(withScheme)
    return (url.protocol === 'http:' || url.protocol === 'https:') && url.hostname.includes('.') ? url.href : ''
  } catch {
    return ''
  }
}

/** The host of a link without "www.", to show in little room. */
export function linkHost(link: string): string {
  try {
    return new URL(link).hostname.replace(/^www\./, '')
  } catch {
    return ''
  }
}

/** The values a select field has across the entries, most used first; they are the choices offered. */
export function optionsOf(items: Item[], fieldId: string): string[] {
  const count = new Map<string, number>()
  for (const item of items) {
    const v = item.values[fieldId]
    if (typeof v === 'string' && v.trim()) count.set(v.trim(), (count.get(v.trim()) ?? 0) + 1)
  }
  return [...count].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0])).map(([v]) => v)
}

/** A steady colour for a tag, so "Vegan" looks the same everywhere. */
export function tagColor(value: string): string {
  let hash = 0
  for (const ch of value.trim().toLowerCase()) hash = (hash * 31 + ch.codePointAt(0)!) >>> 0
  // The first eight only: a tag keeps the colour it always had, however long the palette grows.
  return PROJECT_COLORS[hash % 8]
}

/** Does the entry contain the search words, in its title, note, link or any text value? */
export function matchesItem(item: Item, query: string): boolean {
  const words = query.toLowerCase().split(/\s+/).filter(Boolean)
  if (words.length === 0) return true
  const hay = [item.title, item.note, item.link, ...Object.values(item.values).filter((v) => typeof v === 'string')].join(' ').toLowerCase()
  return words.every((w) => hay.includes(w))
}

/** A value as stored for its field type, or null when it is empty and should not be stored at all. */
export function cleanValue(type: FieldType, raw: unknown): string | number | boolean | null {
  switch (type) {
    case 'checkbox':
      return raw === true ? true : null
    case 'rating': {
      const n = Math.round(Number(raw))
      return n >= 1 && n <= 5 ? n : null
    }
    case 'number': {
      if (raw === '' || raw === null || raw === undefined) return null
      const n = Number(typeof raw === 'string' ? raw.replace(',', '.') : raw)
      return Number.isFinite(n) ? n : null
    }
    case 'date':
      return typeof raw === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(raw) ? raw : null
    default: {
      const text = typeof raw === 'string' ? raw.trim() : ''
      return text ? text : null
    }
  }
}

/** Files larger than this are refused: the browser's storage is not a drive. */
export const MAX_FILE_BYTES = 25 * 1024 * 1024
