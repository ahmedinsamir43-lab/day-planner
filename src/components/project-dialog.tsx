'use client'

import { useTranslations } from 'next-intl'
import { useState } from 'react'
import { repo } from '@/lib/repo'
import { useData } from '@/lib/data'
import { PROJECT_COLORS, type Project, type ProjectStatus, type Space } from '@/lib/types'
import { Button, cx, Dialog, Field, inputClass, Segmented } from './ui'

/** Creates a project, or edits the one passed in. */
export function ProjectDialog({ project, onClose, onDeleted }: { project?: Project; onClose: () => void; onDeleted?: () => void }) {
  const t = useTranslations('projects')
  const c = useTranslations('common')
  const { defaultSpace } = useData()
  const [space, setSpace] = useState<Space>(project?.space ?? defaultSpace)
  const [title, setTitle] = useState(project?.title ?? '')
  const [description, setDescription] = useState(project?.description ?? '')
  const [color, setColor] = useState(project?.color ?? '')
  const [status, setStatus] = useState<ProjectStatus>(project?.status ?? 'active')
  const [confirm, setConfirm] = useState(false)

  const save = async () => {
    if (!title.trim()) return
    if (project) await repo.updateProject(project.id, { title: title.trim(), description: description.trim(), color: color || project.color, status, space })
    else await repo.createProject({ title, description, color: color || undefined, space })
    onClose()
  }

  return (
    <Dialog title={project ? t('editTitle') : t('newTitle')} onClose={onClose}>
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
            {PROJECT_COLORS.map((col, i) => {
              const checked = (color || project?.color) === col
              return (
                <label key={col} className="relative grid size-8 cursor-pointer place-items-center rounded-full has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-offset-2 has-[:focus-visible]:outline-accent-ink">
                  <input type="radio" name="color" value={col} checked={checked} onChange={() => setColor(col)} className="peer sr-only" aria-label={`${t('fieldColor')} ${i + 1}`} />
                  <span className="size-6 rounded-full ring-offset-2 ring-offset-surface peer-checked:ring-2 peer-checked:ring-ink" style={{ background: col }} />
                </label>
              )
            })}
          </div>
        </fieldset>
        <div className="flex flex-wrap items-end gap-4">
          <div>
            <p className="mb-1 text-sm font-medium text-muted">{t('fieldSpace')}</p>
            <Segmented<Space>
              label={t('fieldSpace')}
              value={space}
              onChange={setSpace}
              options={[
                { value: 'work', label: c('work') },
                { value: 'private', label: c('private') },
              ]}
            />
          </div>
          {project && (
            <div className="min-w-36 flex-1">
              <Field label={t('fieldStatus')}>
                <select className={inputClass} value={status} onChange={(e) => setStatus(e.target.value as ProjectStatus)}>
                  <option value="active">{t('status.active')}</option>
                  <option value="paused">{t('status.paused')}</option>
                  <option value="done">{t('status.done')}</option>
                </select>
              </Field>
            </div>
          )}
        </div>
        <div className="flex items-center justify-between gap-3 pt-1">
          {project ? (
            <Button
              variant="danger"
              onClick={() => {
                if (!confirm) return setConfirm(true)
                void repo.deleteProject(project.id).then(() => {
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
        {project && confirm && <p className="text-xs text-muted">{t('deleteHint')}</p>}
      </form>
    </Dialog>
  )
}
