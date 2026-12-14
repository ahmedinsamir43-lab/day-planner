'use client'

import Link from 'next/link'
import { useTranslations } from 'next-intl'
import { useState } from 'react'
import { useData } from '@/lib/data'
import { repo } from '@/lib/repo'
import type { Collection } from '@/lib/types'
import { Tag } from './field-value'
import { ItemDialog } from './item-dialog'
import { inputClass, cx } from './ui'

/** A collection on the day screen: its newest entries and a field to add one without leaving the day. */
export function CollectionWidget({ collection }: { collection: Collection }) {
  const t = useTranslations('collections')
  const { items } = useData()
  const [draft, setDraft] = useState('')
  const [openId, setOpenId] = useState<string | null>(null)
  const own = items.filter((i) => i.collectionId === collection.id).sort((a, b) => b.sortIndex - a.sortIndex)
  const tagField = collection.fields.find((f) => f.type === 'select')
  const opened = openId ? own.find((i) => i.id === openId) : undefined
  const titleId = `collection-widget-${collection.id}`

  return (
    <section aria-labelledby={titleId} className="rounded-2xl border border-line bg-surface p-4">
      <div className="mb-2 flex items-baseline justify-between gap-3">
        <h2 id={titleId} className="flex min-w-0 items-baseline gap-2 font-semibold">
          <span aria-hidden="true" className="size-2 shrink-0 translate-y-[-1px] rounded-sm" style={{ background: collection.color }} />
          <span className="truncate">{collection.name}</span>
          <span className="tnum text-sm font-normal text-muted">{own.length > 0 ? own.length : ''}</span>
        </h2>
        <Link href={`/app/collection/?id=${collection.id}`} className="shrink-0 text-xs text-muted underline-offset-2 hover:text-ink hover:underline">
          {t('widgetAll')}
        </Link>
      </div>
      {own.length === 0 ? (
        <p className="text-sm text-muted">{t('widgetEmpty')}</p>
      ) : (
        <ul className="-mx-1.5">
          {own.slice(0, 6).map((item) => {
            const tag = tagField ? item.values[tagField.id] : undefined
            return (
              <li key={item.id}>
                <button type="button" onClick={() => setOpenId(item.id)} className="flex w-full items-center gap-2 rounded-lg px-1.5 py-1.5 text-left text-sm hover:bg-surface-2">
                  <span className="min-w-0 flex-1 truncate">{item.title}</span>
                  {typeof tag === 'string' && (
                    <span className="max-w-[45%] shrink-0">
                      <Tag value={tag} />
                    </span>
                  )}
                </button>
              </li>
            )
          })}
        </ul>
      )}
      <form
        className="mt-2"
        onSubmit={(e) => {
          e.preventDefault()
          void repo.addItem(collection.id, draft).then((id) => id && setDraft(''))
        }}
      >
        <input className={cx(inputClass, 'h-9 text-sm')} value={draft} onChange={(e) => setDraft(e.target.value)} placeholder={t('widgetAdd')} aria-label={`${collection.name}: ${t('addLabel')}`} />
      </form>
      {opened && <ItemDialog key={opened.id} item={opened} collection={collection} onClose={() => setOpenId(null)} />}
    </section>
  )
}
