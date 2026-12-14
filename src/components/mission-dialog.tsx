'use client'

import { useTranslations } from 'next-intl'
import { useState } from 'react'
import { repo } from '@/lib/repo'
import { MISSION_COLORS, type Mission, type MissionStatus } from '@/lib/types'
import { Button, cx, Dialog, Field, inputClass } from './ui'

/** Creates a mission, or edits the one passed in. */
export function MissionDialog({ mission, onClose, onDeleted }: { mission?: Mission; onClose: () => void; onDeleted?: () => void }) {
  const t = useTranslations('missions')
  const c = useTranslations('common')
  const [title, setTitle] = useState(mission?.title ?? '')
  const [description, setDescription] = useState(mission?.description ?? '')
  const [color, setColor] = useState(mission?.color ?? '')
  const [target, setTarget] = useState(mission?.targetHours?.toString() ?? '')
  const [status, setStatus] = useState<MissionStatus>(mission?.status ?? 'active')
  const [confirm, setConfirm] = useState(false)

  const save = async () => {
    if (!title.trim()) return
    const hours = Number(target.replace(',', '.'))
    const targetHours = target.trim() && Number.isFinite(hours) && hours > 0 ? hours : null
    if (mission) await repo.updateMission(mission.id, { title: title.trim(), description: description.trim(), color: color || mission.color, targetHours, status })
    else await repo.createMission({ title, description, color: color || undefined, targetHours })
    onClose()
  }

  return (
    <Dialog title={mission ? t('editTitle') : t('newTitle')} onClose={onClose}>
      <form
        className="space-y-4"
        onSubmit={(e) => {
          e.preventDefault()
          void save()
        }}
      >
        <Field label={t('fieldTitle')}>
          <input className={inputClass} value={title} onChange={(e) => setTitle(e.target.value)} placeholder={t('titlePlaceholder')} required autoFocus />
        </Field>
        <Field label={t('fieldDescription')}>
          <textarea className={cx(inputClass, 'h-20 resize-none py-2')} value={description} onChange={(e) => setDescription(e.target.value)} placeholder={t('descriptionPlaceholder')} />
        </Field>
        <fieldset>
          <legend className="mb-1.5 text-sm font-medium text-muted">{t('fieldColor')}</legend>
          <div className="flex flex-wrap gap-2">
            {MISSION_COLORS.map((col, i) => {
              const checked = (color || mission?.color) === col
              return (
                <label key={col} className="relative grid size-8 cursor-pointer place-items-center rounded-full has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-offset-2 has-[:focus-visible]:outline-accent-ink">
                  <input type="radio" name="color" value={col} checked={checked} onChange={() => setColor(col)} className="peer sr-only" aria-label={`${t('fieldColor')} ${i + 1}`} />
                  <span className="size-6 rounded-full ring-offset-2 ring-offset-surface peer-checked:ring-2 peer-checked:ring-ink" style={{ background: col }} />
                </label>
              )
            })}
          </div>
        </fieldset>
        <div className="grid grid-cols-2 gap-3">
          <Field label={t('fieldTarget')} hint={t('targetHint')}>
            <input className={inputClass} inputMode="decimal" value={target} onChange={(e) => setTarget(e.target.value)} />
          </Field>
          {mission && (
            <Field label={t('fieldStatus')}>
              <select className={inputClass} value={status} onChange={(e) => setStatus(e.target.value as MissionStatus)}>
                <option value="active">{t('status.active')}</option>
                <option value="paused">{t('status.paused')}</option>
                <option value="achieved">{t('status.achieved')}</option>
              </select>
            </Field>
          )}
        </div>
        <div className="flex items-center justify-between gap-3 pt-1">
          {mission ? (
            <Button
              variant="danger"
              onClick={() => {
                if (!confirm) return setConfirm(true)
                void repo.deleteMission(mission.id).then(() => {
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
              {c('save')}
            </Button>
          </div>
        </div>
        {mission && confirm && <p className="text-xs text-muted">{t('deleteHint')}</p>}
      </form>
    </Dialog>
  )
}
