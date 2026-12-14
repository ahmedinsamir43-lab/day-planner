'use client'

import { useLiveQuery } from 'dexie-react-hooks'
import { useTranslations } from 'next-intl'
import { useRef, useState } from 'react'
import { linkHost, MAX_FILE_BYTES, normalizeLink, optionsOf } from '@/lib/collections'
import { useData } from '@/lib/data'
import { db } from '@/lib/db'
import { repo } from '@/lib/repo'
import type { Collection, FieldValue, Item, ItemFile } from '@/lib/types'
import { FieldInput } from './field-value'
import { IconClip, IconLink, IconPlus, IconTrash } from './icons'
import { Button, cx, Dialog, Field, IconButton, inputClass } from './ui'

/** Only these are shown in the browser; anything else is handed over as a download, so a file can never run inside the app. */
const viewable = (type: string) => type === 'application/pdf' || (/^image\//.test(type) && type !== 'image/svg+xml')

function openFile(file: ItemFile) {
  const url = URL.createObjectURL(file.blob)
  const a = document.createElement('a')
  a.href = url
  if (viewable(file.blob.type)) {
    a.target = '_blank'
    a.rel = 'noopener'
  } else {
    a.download = file.name
  }
  a.click()
  setTimeout(() => URL.revokeObjectURL(url), 60_000)
}

const fmtSize = (bytes: number) => (bytes >= 1024 * 1024 ? `${(bytes / 1024 / 1024).toFixed(1)} MB` : `${Math.max(1, Math.round(bytes / 1024))} KB`)

/** Editor for one entry of a collection: its columns, a link, files and a note. */
export function ItemDialog({ item, collection, onClose }: { item: Item; collection: Collection; onClose: () => void }) {
  const t = useTranslations('collections')
  const c = useTranslations('common')
  const { items, today, defaultSpace } = useData()
  const [title, setTitle] = useState(item.title)
  const [link, setLink] = useState(item.link)
  const [note, setNote] = useState(item.note)
  const [values, setValues] = useState<Record<string, FieldValue | null>>(item.values)
  const [confirm, setConfirm] = useState(false)
  const [message, setMessage] = useState<string | null>(null)
  const picker = useRef<HTMLInputElement>(null)
  const files = useLiveQuery(() => db.files.where('itemId').equals(item.id).sortBy('createdAt'), [item.id])
  const siblings = items.filter((i) => i.collectionId === collection.id)
  const safeLink = normalizeLink(link)

  const save = async () => {
    if (!title.trim()) return
    await repo.updateItem(item.id, { title, link, note: note.trim() })
    for (const field of collection.fields) {
      if (values[field.id] !== item.values[field.id]) await repo.setItemValue(item.id, field.id, values[field.id] ?? null)
    }
    onClose()
  }

  const addFiles = async (list: FileList | null) => {
    const tooBig = [...(list ?? [])].filter((f) => f.size > MAX_FILE_BYTES)
    for (const f of [...(list ?? [])].filter((f) => f.size <= MAX_FILE_BYTES)) await repo.addFile(item.id, f, f.name)
    setMessage(tooBig.length > 0 ? t('fileTooBig', { name: tooBig[0].name }) : null)
  }

  const plan = async () => {
    await repo.addTask({ title: title.trim() || item.title, plannedFor: today, space: collection.space ?? defaultSpace, note: [safeLink, note.trim()].filter(Boolean).join('\n') })
    setMessage(t('planned'))
  }

  return (
    <Dialog title={collection.name} onClose={onClose} wide>
      <form
        className="space-y-4"
        onSubmit={(e) => {
          e.preventDefault()
          void save()
        }}
      >
        <Field label={t('itemTitle')}>
          <input className={inputClass} value={title} onChange={(e) => setTitle(e.target.value)} required autoFocus />
        </Field>

        {collection.fields.length > 0 && (
          <div className="grid gap-x-4 gap-y-3 sm:grid-cols-2">
            {collection.fields.map((field) => (
              <div key={field.id}>
                <p className="mb-1 text-sm font-medium text-muted">{field.name}</p>
                <FieldInput field={field} value={values[field.id] ?? undefined} onChange={(v) => setValues((old) => ({ ...old, [field.id]: v }))} options={optionsOf(siblings, field.id)} />
              </div>
            ))}
          </div>
        )}

        <div>
          <label className="block">
            <span className="mb-1 block text-sm font-medium text-muted">{t('itemLink')}</span>
            <span className="flex gap-2">
              <input className={inputClass} value={link} onChange={(e) => setLink(e.target.value)} placeholder="https://" inputMode="url" autoCapitalize="none" spellCheck={false} />
              {safeLink && (
                <a href={safeLink} target="_blank" rel="noopener noreferrer" className="inline-flex h-10 shrink-0 items-center gap-2 rounded-lg border border-line-strong px-3 text-sm hover:bg-surface-2">
                  <IconLink size={16} />
                  {t('openLink')}
                </a>
              )}
            </span>
          </label>
          {link.trim() && !safeLink && <p className="mt-1 text-xs text-danger">{t('badLink')}</p>}
          {safeLink && <p className="mt-1 text-xs text-muted">{linkHost(safeLink)}</p>}
        </div>

        <div>
          <div className="mb-1 flex items-center justify-between">
            <p className="text-sm font-medium text-muted">{t('files')}</p>
            <Button size="sm" variant="ghost" onClick={() => picker.current?.click()}>
              <IconPlus size={15} />
              {t('addFile')}
            </Button>
          </div>
          <input ref={picker} type="file" multiple accept="application/pdf,image/*,.pdf,.txt,.md,.doc,.docx" className="sr-only" tabIndex={-1} aria-label={t('addFile')} onChange={(e) => void addFiles(e.target.files).then(() => (e.target.value = ''))} />
          {files && files.length > 0 ? (
            <ul className="space-y-1.5">
              {files.map((f) => (
                <li key={f.id} className="flex items-center gap-2 rounded-lg border border-line px-2.5 py-1.5">
                  <IconClip size={16} className="shrink-0 text-muted" />
                  <button type="button" onClick={() => openFile(f)} className="min-w-0 flex-1 truncate text-left text-sm underline-offset-2 hover:underline" title={viewable(f.blob.type) ? t('openFile') : t('downloadFile')}>
                    {f.name}
                  </button>
                  <span className="tnum shrink-0 text-xs text-muted">{fmtSize(f.blob.size)}</span>
                  <IconButton label={t('removeFile', { name: f.name })} onClick={() => void repo.deleteFile(f.id)} className="size-7">
                    <IconTrash size={15} />
                  </IconButton>
                </li>
              ))}
            </ul>
          ) : (
            <p className="text-sm text-muted">{t('noFiles')}</p>
          )}
        </div>

        <Field label={t('itemNote')}>
          <textarea className={cx(inputClass, 'h-28 resize-y py-2')} value={note} onChange={(e) => setNote(e.target.value)} placeholder={t('notePlaceholder')} />
        </Field>

        <p role="status" className="min-h-5 text-sm text-muted">
          {message}
        </p>

        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex gap-2">
            <Button
              variant="danger"
              onClick={() => {
                if (!confirm) return setConfirm(true)
                void repo.deleteItem(item.id).then(onClose)
              }}
            >
              {confirm ? c('confirmDelete') : c('delete')}
            </Button>
            <Button onClick={() => void plan()} title={t('planHint')}>
              {t('plan')}
            </Button>
          </div>
          <div className="flex gap-2">
            <Button variant="ghost" onClick={onClose}>
              {c('cancel')}
            </Button>
            <Button variant="primary" type="submit">
              {c('save')}
            </Button>
          </div>
        </div>
      </form>
    </Dialog>
  )
}
