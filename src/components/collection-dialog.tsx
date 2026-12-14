'use client'

import { useTranslations } from 'next-intl'
import { useState } from 'react'
import { FIELD_TYPES, templateFields, TEMPLATES, type TemplateKey } from '@/lib/collections'
import { useData } from '@/lib/data'
import { repo } from '@/lib/repo'
import { PROJECT_COLORS, type Collection, type CollectionField, type FieldType, type Space } from '@/lib/types'
import { Button, cx, Dialog, Field, inputClass, Segmented } from './ui'

type Where = Space | 'both'

/** Creates a collection, from a starting point or empty, or edits the one passed in. */
export function CollectionDialog({ collection, onClose, onCreated, onDeleted }: { collection?: Collection; onClose: () => void; onCreated?: (id: string) => void; onDeleted?: () => void }) {
  const t = useTranslations('collections')
  const c = useTranslations('common')
  const { locale } = useData()
  const [name, setName] = useState(collection?.name ?? '')
  const [template, setTemplate] = useState<TemplateKey>('blank')
  const [color, setColor] = useState(collection?.color ?? '')
  const [where, setWhere] = useState<Where>(collection ? (collection.space ?? 'both') : 'both')
  const [confirm, setConfirm] = useState(false)
  const space = where === 'both' ? null : where

  const pick = (key: TemplateKey) => {
    // The name follows the starting point as long as the user has not typed one of their own.
    if (!name.trim() || name === TEMPLATES[template].name[locale]) setName(TEMPLATES[key].name[locale])
    setTemplate(key)
  }

  const save = async () => {
    if (!name.trim()) return
    if (collection) {
      await repo.updateCollection(collection.id, { name, color: color || collection.color, space })
    } else {
      const id = await repo.createCollection({ name, space, color: color || undefined, fields: templateFields(template, locale) })
      if (id) onCreated?.(id)
    }
    onClose()
  }

  return (
    <Dialog title={collection ? t('editTitle') : t('newTitle')} onClose={onClose}>
      <form
        className="space-y-4"
        onSubmit={(e) => {
          e.preventDefault()
          void save()
        }}
      >
        {!collection && (
          <fieldset>
            <legend className="mb-1.5 text-sm font-medium text-muted">{t('template')}</legend>
            <div className="flex flex-wrap gap-2">
              {(Object.keys(TEMPLATES) as TemplateKey[]).map((key) => (
                <button key={key} type="button" aria-pressed={template === key} onClick={() => pick(key)} className={cx('h-9 rounded-lg border px-3 text-sm', template === key ? 'border-ink bg-ink text-bg' : 'border-line-strong text-muted hover:text-ink')}>
                  {key === 'blank' ? t('templateBlank') : TEMPLATES[key].name[locale]}
                </button>
              ))}
            </div>
            <p className="mt-1.5 text-xs text-muted">{template === 'blank' ? t('templateBlankHint') : t('templateHint', { columns: templateFields(template, locale).map((f) => f.name).join(', ') })}</p>
          </fieldset>
        )}
        <Field label={t('fieldName')}>
          <input className={inputClass} value={name} onChange={(e) => setName(e.target.value)} placeholder={t('namePlaceholder')} required autoFocus />
        </Field>
        <fieldset>
          <legend className="mb-1.5 text-sm font-medium text-muted">{t('fieldColor')}</legend>
          <div className="flex flex-wrap gap-2">
            {PROJECT_COLORS.map((col, i) => (
              <label key={col} className="relative grid size-8 cursor-pointer place-items-center rounded-full has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-offset-2 has-[:focus-visible]:outline-accent-ink">
                <input type="radio" name="color" value={col} checked={(color || collection?.color) === col} onChange={() => setColor(col)} className="peer sr-only" aria-label={`${t('fieldColor')} ${i + 1}`} />
                <span className="size-6 rounded-full ring-offset-2 ring-offset-surface peer-checked:ring-2 peer-checked:ring-ink" style={{ background: col }} />
              </label>
            ))}
          </div>
        </fieldset>
        <div>
          <p className="mb-1 text-sm font-medium text-muted">{t('fieldSpace')}</p>
          <Segmented<Where>
            label={t('fieldSpace')}
            value={where}
            onChange={setWhere}
            options={[
              { value: 'both', label: t('spaceBoth') },
              { value: 'work', label: c('work') },
              { value: 'private', label: c('private') },
            ]}
          />
          <p className="mt-1.5 text-xs text-muted">{where === 'both' ? t('spaceBothHint') : t('spaceOneHint')}</p>
        </div>
        <div className="flex items-center justify-between gap-3 pt-1">
          {collection ? (
            <Button
              variant="danger"
              onClick={() => {
                if (!confirm) return setConfirm(true)
                void repo.deleteCollection(collection.id).then(() => {
                  onClose()
                  onDeleted?.()
                })
              }}
            >
              {confirm ? c('confirmDelete') : c('delete')}
            </Button>
          ) : (
            <span />
          )}
          <div className="flex gap-2">
            <Button variant="ghost" onClick={onClose}>
              {c('cancel')}
            </Button>
            <Button variant="primary" type="submit">
              {collection ? c('save') : t('create')}
            </Button>
          </div>
        </div>
        {collection && confirm && <p className="text-xs text-muted">{t('deleteHint')}</p>}
      </form>
    </Dialog>
  )
}

/** Adds a column to a collection, or renames, retypes or removes the one passed in. */
export function FieldDialog({ collection, field, onClose }: { collection: Collection; field?: CollectionField; onClose: () => void }) {
  const t = useTranslations('collections')
  const c = useTranslations('common')
  const [name, setName] = useState(field?.name ?? '')
  const [type, setType] = useState<FieldType>(field?.type ?? 'text')
  const [confirm, setConfirm] = useState(false)

  const save = async () => {
    if (!name.trim()) return
    if (field) await repo.updateField(collection.id, field.id, { name, type })
    else await repo.addField(collection.id, name, type)
    onClose()
  }

  return (
    <Dialog title={field ? t('fieldEdit') : t('fieldNew')} onClose={onClose}>
      <form
        className="space-y-4"
        onSubmit={(e) => {
          e.preventDefault()
          void save()
        }}
      >
        <Field label={t('fieldName')}>
          <input className={inputClass} value={name} onChange={(e) => setName(e.target.value)} placeholder={t('columnPlaceholder')} required autoFocus />
        </Field>
        <div>
          <Field label={t('fieldType')}>
            <select className={inputClass} value={type} onChange={(e) => setType(e.target.value as FieldType)}>
              {FIELD_TYPES.map((ft) => (
                <option key={ft} value={ft}>
                  {t(`type.${ft}`)}
                </option>
              ))}
            </select>
          </Field>
          <p className="mt-1 text-xs text-muted">{field && type !== field.type ? t('typeChangeHint') : t(`typeHint.${type}`)}</p>
        </div>
        <div className="flex items-center justify-between gap-3 pt-1">
          {field ? (
            <Button
              variant="danger"
              onClick={() => {
                if (!confirm) return setConfirm(true)
                void repo.removeField(collection.id, field.id).then(onClose)
              }}
            >
              {confirm ? c('confirmDelete') : t('fieldRemove')}
            </Button>
          ) : (
            <span />
          )}
          <div className="flex gap-2">
            <Button variant="ghost" onClick={onClose}>
              {c('cancel')}
            </Button>
            <Button variant="primary" type="submit">
              {field ? c('save') : t('fieldAdd')}
            </Button>
          </div>
        </div>
        {field && confirm && <p className="text-xs text-muted">{t('fieldRemoveHint')}</p>}
      </form>
    </Dialog>
  )
}
