'use client'

import { useLiveQuery } from 'dexie-react-hooks'
import Link from 'next/link'
import { useRouter, useSearchParams } from 'next/navigation'
import { useTranslations } from 'next-intl'
import { useState } from 'react'
import { CollectionDialog, FieldDialog } from '@/components/collection-dialog'
import { FieldCell, Stars, Tag } from '@/components/field-value'
import { IconCards, IconClip, IconLeft, IconLink, IconPlus, IconSearch, IconTable } from '@/components/icons'
import { ItemDialog } from '@/components/item-dialog'
import { Button, cx, inputClass } from '@/components/ui'
import { linkHost, matchesItem, optionsOf } from '@/lib/collections'
import { useData } from '@/lib/data'
import { db } from '@/lib/db'
import { repo } from '@/lib/repo'
import type { Collection, CollectionField, Item } from '@/lib/types'

/** The link and the number of files of an entry, small, for a table cell or the foot of a card. */
function Extras({ item, files }: { item: Item; files: number }) {
  const t = useTranslations('collections')
  if (!item.link && files === 0) return null
  return (
    <span className="flex items-center gap-3 text-sm text-muted">
      {item.link && (
        <a href={item.link} target="_blank" rel="noopener noreferrer" className="inline-flex min-w-0 items-center gap-1.5 underline-offset-2 hover:text-ink hover:underline" onClick={(e) => e.stopPropagation()}>
          <IconLink size={15} className="shrink-0" />
          <span className="truncate">{linkHost(item.link)}</span>
        </a>
      )}
      {files > 0 && (
        <span className="inline-flex shrink-0 items-center gap-1" title={t('fileCount', { count: files })}>
          <IconClip size={15} />
          <span className="tnum">{files}</span>
          <span className="sr-only">{t('fileCount', { count: files })}</span>
        </span>
      )}
    </span>
  )
}

/** One collection: its entries as a table with the user's own columns, or as cards. */
export function CollectionDetailView() {
  const t = useTranslations('collections')
  const c = useTranslations('common')
  const router = useRouter()
  const id = useSearchParams().get('id')
  const { allCollections, items } = useData()
  const [editing, setEditing] = useState(false)
  const [field, setField] = useState<CollectionField | 'new' | null>(null)
  const [openId, setOpenId] = useState<string | null>(null)
  const [query, setQuery] = useState('')
  const [tag, setTag] = useState<string | null>(null)
  const [draft, setDraft] = useState('')
  // Only the keys are read: how many files an entry has, not the files themselves.
  const fileOwners = useLiveQuery(() => db.files.orderBy('itemId').keys(), [])
  const collection: Collection | undefined = id ? allCollections.find((x) => x.id === id) : undefined

  if (!collection) {
    return (
      <div>
        <p className="text-muted">{t('notFound')}</p>
        <Link href="/app/collections/" className="mt-3 inline-block text-accent-ink underline underline-offset-2">
          {t('back')}
        </Link>
      </div>
    )
  }

  const own = items.filter((i) => i.collectionId === collection.id).sort((a, b) => a.sortIndex - b.sortIndex)
  // The first select column gives the tabs above the list: all books, or only those being read.
  const tabField = collection.fields.find((f) => f.type === 'select')
  const tabs = tabField ? optionsOf(own, tabField.id) : []
  const activeTag = tag !== null && tabs.includes(tag) ? tag : null
  const shown = own.filter((i) => matchesItem(i, query) && (activeTag === null || i.values[tabField!.id] === activeTag))
  const filesOf = (itemId: string) => (fileOwners ?? []).filter((k) => k === itemId).length
  const opened = openId ? own.find((i) => i.id === openId) : undefined
  const set = (item: Item, f: CollectionField) => (v: Parameters<typeof repo.setItemValue>[2]) => void repo.setItemValue(item.id, f.id, v)

  const add = async () => {
    // A new entry made while a tab is open belongs to that tab.
    const newId = await repo.addItem(collection.id, draft, activeTag && tabField ? { values: { [tabField.id]: activeTag } } : {})
    if (newId) setDraft('')
  }

  const view = collection.view
  const table = (
    <div className="overflow-x-auto rounded-2xl border border-line bg-surface">
      <table className="w-full border-collapse text-sm">
        <thead>
          <tr className="border-b border-line text-left text-muted">
            <th scope="col" className="min-w-56 px-4 py-2.5 font-medium">
              {t('itemTitle')}
            </th>
            {collection.fields.map((f) => (
              <th key={f.id} scope="col" className="px-1 py-1 font-medium whitespace-nowrap">
                <button type="button" onClick={() => setField(f)} title={t('fieldEdit')} className="rounded-md px-2 py-1.5 hover:bg-surface-2 hover:text-ink">
                  {f.name}
                </button>
              </th>
            ))}
            <th scope="col" className="px-3 py-2.5 font-medium whitespace-nowrap">
              {t('extras')}
            </th>
            <th scope="col" className="w-10 px-1 py-1 text-right">
              <button type="button" onClick={() => setField('new')} aria-label={t('fieldNew')} title={t('fieldNew')} className="inline-grid size-8 place-items-center rounded-md hover:bg-surface-2 hover:text-ink">
                <IconPlus size={16} />
              </button>
            </th>
          </tr>
        </thead>
        <tbody>
          {shown.map((item) => (
            <tr key={item.id} className="border-b border-line last:border-b-0 hover:bg-surface-2/50">
              <th scope="row" className="px-2 py-1.5 text-left font-medium">
                <button type="button" onClick={() => setOpenId(item.id)} className="w-full rounded-md px-2 py-1 text-left hover:underline">
                  {item.title}
                </button>
              </th>
              {collection.fields.map((f) => (
                <td key={f.id} className="max-w-64 px-3 py-1.5 align-middle">
                  <FieldCell field={f} value={item.values[f.id]} onChange={set(item, f)} />
                </td>
              ))}
              <td className="max-w-56 px-3 py-1.5">
                <Extras item={item} files={filesOf(item.id)} />
              </td>
              <td />
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  )

  const cards = (
    <ul className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
      {shown.map((item) => (
        <li key={item.id} className="flex flex-col rounded-2xl border border-line bg-surface p-4">
          <button type="button" onClick={() => setOpenId(item.id)} className="text-left font-semibold hover:underline">
            {item.title}
          </button>
          {collection.fields.length > 0 && (
            <dl className="mt-2.5 flex flex-wrap items-center gap-x-3 gap-y-2 text-sm">
              {collection.fields.map((f) => {
                const value = item.values[f.id]
                if (f.type === 'select') return typeof value === 'string' ? <Tag key={f.id} value={value} /> : null
                if (f.type === 'rating') return typeof value === 'number' ? <Stars key={f.id} value={value} label={f.name} /> : null
                if (f.type !== 'checkbox' && value === undefined) return null
                return (
                  <div key={f.id} className="flex items-center gap-1.5">
                    <dt className="text-muted">{f.name}</dt>
                    <dd>
                      <FieldCell field={f} value={value} onChange={set(item, f)} />
                    </dd>
                  </div>
                )
              })}
            </dl>
          )}
          {item.note && <p className="mt-2.5 line-clamp-3 text-sm whitespace-pre-line text-muted">{item.note}</p>}
          <div className="mt-auto pt-3 empty:hidden">
            <Extras item={item} files={filesOf(item.id)} />
          </div>
        </li>
      ))}
    </ul>
  )

  return (
    <div>
      <Link href="/app/collections/" className="inline-flex items-center gap-1 text-sm text-muted hover:text-ink">
        <IconLeft size={16} />
        {t('back')}
      </Link>

      <header className="mt-4 mb-6 flex flex-wrap items-start justify-between gap-4">
        <div className="min-w-0 border-l-4 pl-4" style={{ borderColor: collection.color }}>
          <h1 className="text-4xl font-semibold tracking-tight">{collection.name}</h1>
          <p className="tnum mt-1.5 text-sm text-muted">
            {t('count', { count: own.length })} · {collection.space === null ? t('spaceBoth') : c(collection.space)}
          </p>
        </div>
        <div className="flex items-center gap-2">
          <div role="group" aria-label={t('view')} className="inline-flex rounded-lg border border-line-strong bg-surface p-0.5 max-sm:hidden">
            {(['table', 'cards'] as const).map((v) => (
              <button key={v} type="button" aria-pressed={view === v} onClick={() => void repo.updateCollection(collection.id, { view: v })} className={cx('inline-flex h-8 items-center gap-1.5 rounded-md px-2.5 text-sm', view === v ? 'bg-ink text-bg' : 'text-muted hover:text-ink')}>
                {v === 'table' ? <IconTable size={15} /> : <IconCards size={15} />}
                {t(v === 'table' ? 'viewTable' : 'viewCards')}
              </button>
            ))}
          </div>
          <Button onClick={() => setField('new')} className="sm:hidden">
            <IconPlus size={16} />
            {t('column')}
          </Button>
          <Button onClick={() => setEditing(true)}>{t('edit')}</Button>
        </div>
      </header>

      <form
        className="mb-4 flex gap-2"
        onSubmit={(e) => {
          e.preventDefault()
          void add()
        }}
      >
        <input className={cx(inputClass, 'h-11')} value={draft} onChange={(e) => setDraft(e.target.value)} placeholder={t('addPlaceholder', { name: collection.name })} aria-label={t('addLabel')} />
        <Button variant="primary" type="submit" className="h-11 shrink-0" disabled={!draft.trim()}>
          <IconPlus size={16} />
          <span className="max-sm:sr-only">{t('add')}</span>
        </Button>
      </form>

      {own.length > 0 && (
        <div className="mb-4 flex flex-wrap items-center gap-x-4 gap-y-2">
          {tabs.length > 0 && (
            <div role="group" aria-label={tabField?.name} className="flex flex-wrap gap-1.5">
              {[null, ...tabs].map((value) => (
                <button key={value ?? ''} type="button" aria-pressed={activeTag === value} onClick={() => setTag(value)} className={cx('h-8 rounded-full border px-3 text-sm', activeTag === value ? 'border-ink bg-ink text-bg' : 'border-line text-muted hover:text-ink')}>
                  {value ?? c('all')}
                  <span className="tnum ml-1.5 opacity-70">{value === null ? own.length : own.filter((i) => i.values[tabField!.id] === value).length}</span>
                </button>
              ))}
            </div>
          )}
          <label className="relative ml-auto block w-full sm:w-64">
            <IconSearch size={15} className="pointer-events-none absolute top-1/2 left-3 -translate-y-1/2 text-muted" />
            <input type="search" className={cx(inputClass, 'h-9 pl-9 text-sm')} value={query} onChange={(e) => setQuery(e.target.value)} placeholder={t('search')} aria-label={t('search')} />
          </label>
        </div>
      )}

      {own.length === 0 ? (
        <div className="rounded-2xl border border-line bg-surface px-6 py-12 text-center">
          <p className="font-medium">{t('emptyItemsTitle')}</p>
          <p className="mx-auto mt-1 max-w-md text-sm text-muted">{t('emptyItemsText')}</p>
        </div>
      ) : shown.length === 0 ? (
        <p className="text-sm text-muted">{t('noMatch')}</p>
      ) : (
        <>
          <div className={cx(view === 'table' ? 'max-sm:hidden' : 'hidden')}>{table}</div>
          <div className={cx(view === 'table' && 'sm:hidden')}>{cards}</div>
        </>
      )}
      {own.length > 0 && view === 'table' && <p className="mt-3 text-xs text-muted max-sm:hidden">{t('tableHint')}</p>}

      {opened && <ItemDialog key={opened.id} item={opened} collection={collection} onClose={() => setOpenId(null)} />}
      {field && <FieldDialog collection={collection} field={field === 'new' ? undefined : field} onClose={() => setField(null)} />}
      {editing && <CollectionDialog collection={collection} onClose={() => setEditing(false)} onDeleted={() => router.push('/app/collections/')} />}
    </div>
  )
}
