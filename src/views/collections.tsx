'use client'

import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { useTranslations } from 'next-intl'
import { useState } from 'react'
import { CollectionDialog } from '@/components/collection-dialog'
import { IconPlus } from '@/components/icons'
import { Button } from '@/components/ui'
import { useData } from '@/lib/data'

/** All collections of the space on screen: the user's own lists for recipes, books, films and whatever else. */
export function CollectionsView() {
  const t = useTranslations('collections')
  const c = useTranslations('common')
  const router = useRouter()
  const { collections, allCollections, items } = useData()
  const [creating, setCreating] = useState(false)
  const hidden = allCollections.length - collections.length

  return (
    <div>
      <header className="mb-8 flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-4xl font-semibold tracking-tight">{t('title')}</h1>
          <p className="mt-2 max-w-xl text-muted">{t('intro')}</p>
        </div>
        <Button variant="primary" onClick={() => setCreating(true)}>
          <IconPlus size={16} />
          {t('new')}
        </Button>
      </header>

      {collections.length === 0 ? (
        <div className="rounded-2xl border border-line bg-surface px-6 py-14 text-center">
          <p className="text-lg font-medium">{t('emptyTitle')}</p>
          <p className="mx-auto mt-1 max-w-md text-muted">{t('emptyText')}</p>
          <Button variant="primary" className="mt-5" onClick={() => setCreating(true)}>
            {t('new')}
          </Button>
        </div>
      ) : (
        <ul className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
          {collections.map((col) => {
            const own = items.filter((i) => i.collectionId === col.id).sort((a, b) => b.sortIndex - a.sortIndex)
            return (
              <li key={col.id} className="relative overflow-hidden rounded-2xl border border-line bg-surface">
                <span aria-hidden="true" className="absolute inset-y-0 left-0 w-1.5" style={{ background: col.color }} />
                <Link href={`/app/collection/?id=${col.id}`} className="block h-full p-5 pl-6">
                  <div className="flex items-start justify-between gap-3">
                    <h2 className="text-lg leading-snug font-semibold">{col.name}</h2>
                    <span className="shrink-0 rounded-full border border-line px-2 py-0.5 text-xs text-muted">{col.space === null ? t('spaceBoth') : c(col.space)}</span>
                  </div>
                  <p className="tnum mt-1 text-sm text-muted">{t('count', { count: own.length })}</p>
                  {own.length > 0 ? (
                    <ul className="mt-4 space-y-1 text-sm">
                      {own.slice(0, 3).map((i) => (
                        <li key={i.id} className="truncate">
                          {i.title}
                        </li>
                      ))}
                    </ul>
                  ) : (
                    <p className="mt-4 text-sm text-muted">{t('noItems')}</p>
                  )}
                </Link>
              </li>
            )
          })}
        </ul>
      )}
      {hidden > 0 && <p className="mt-6 text-sm text-muted">{t('hiddenCount', { count: hidden })}</p>}

      {creating && <CollectionDialog onClose={() => setCreating(false)} onCreated={(id) => router.push(`/app/collection/?id=${id}`)} />}
    </div>
  )
}
