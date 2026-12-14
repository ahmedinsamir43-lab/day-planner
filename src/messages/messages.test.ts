import { readdirSync, readFileSync, statSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'
import de from './de.json'
import en from './en.json'

function keys(obj: object, prefix = ''): string[] {
  return Object.entries(obj).flatMap(([k, v]) => (v && typeof v === 'object' ? keys(v, `${prefix}${k}.`) : [`${prefix}${k}`]))
}

const sources = (dir: string): string[] =>
  readdirSync(dir).flatMap((name) => {
    const path = join(dir, name)
    if (statSync(path).isDirectory()) return sources(path)
    return /\.tsx?$/.test(name) && !/\.test\./.test(name) ? [path] : []
  })

/** Every `t('key')` whose `t` was bound with `useTranslations('namespace')` in the same file.
    Keys built at run time (template strings, variables) are not seen; that is fine for a safety net. */
function usedKeys(): string[] {
  const used = new Set<string>()
  for (const file of sources('src')) {
    const bound: Record<string, string> = {}
    const pattern = /const (\w+) = useTranslations\('(\w+)'\)|\b(\w+)\(\s*'([\w.]+)'/g
    for (const m of readFileSync(file, 'utf8').matchAll(pattern)) {
      if (m[1]) bound[m[1]] = m[2]
      else if (bound[m[3]]) used.add(`${bound[m[3]]}.${m[4]}`)
    }
  }
  return [...used].sort()
}

describe('translations', () => {
  it('has the same keys in German and English', () => {
    expect(keys(en).sort()).toEqual(keys(de).sort())
  })

  it('has a text for every key the code asks for', () => {
    const known = new Set(keys(de))
    expect(usedKeys().filter((k) => !known.has(k))).toEqual([])
  })
})
