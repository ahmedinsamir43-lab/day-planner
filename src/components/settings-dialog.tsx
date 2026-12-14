'use client'

import { useLocale, useTranslations } from 'next-intl'
import { useEffect, useRef, useState } from 'react'
import { useData } from '@/lib/data'
import { syncGoogle } from '@/lib/google-sync'
import { isDemo, repo } from '@/lib/repo'
import { demoData } from '@/lib/seed'
import type { Language, Theme } from '@/lib/types'
import { IconSync } from './icons'
import { Button, Dialog, Field, inputClass, Segmented } from './ui'

type SyncState = { kind: 'idle' } | { kind: 'busy' } | { kind: 'ok'; added: number; updated: number; removed: number } | { kind: 'error'; message: string }

export function SettingsDialog({ onClose }: { onClose: () => void }) {
  const t = useTranslations('settings')
  const locale = useLocale()
  const { settings, locale: language, today, allTasks, allProjects, allBlocks } = useData()
  const empty = allTasks.length === 0 && allProjects.length === 0
  const hasDemo = allTasks.some(isDemo) || allProjects.some(isDemo) || allBlocks.some(isDemo)
  const [clientId, setClientId] = useState(settings.googleClientId)
  const [sync, setSync] = useState<SyncState>({ kind: 'idle' })
  const [importState, setImportState] = useState<'idle' | 'ok' | 'bad'>('idle')
  const file = useRef<HTMLInputElement>(null)
  // Whether the browser has promised to keep the data: null while unknown or where it cannot be asked.
  const [kept, setKept] = useState<boolean | null>(null)
  useEffect(() => {
    void navigator.storage?.persisted?.().then(setKept, () => {})
  }, [])
  const keep = () => void navigator.storage?.persist?.().then(setKept, () => {})

  const runSync = async () => {
    const id = clientId.trim()
    if (!id) return
    setSync({ kind: 'busy' })
    try {
      await repo.updateSettings({ googleClientId: id })
      setSync({ kind: 'ok', ...(await syncGoogle(id, t('googleUntitled'))) })
    } catch (e) {
      setSync({ kind: 'error', message: e instanceof Error ? e.message : String(e) })
    }
  }

  const exportBackup = async () => {
    const blob = new Blob([JSON.stringify(await repo.exportBackup(), null, 2)], { type: 'application/json' })
    const a = document.createElement('a')
    a.href = URL.createObjectURL(blob)
    a.download = `dayplanner-${new Date().toISOString().slice(0, 10)}.json`
    a.click()
    URL.revokeObjectURL(a.href)
  }

  const importBackup = async (f: File | undefined) => {
    if (!f) return
    if (!window.confirm(t('importConfirm'))) return
    try {
      setImportState((await repo.importBackup(JSON.parse(await f.text()))) ? 'ok' : 'bad')
    } catch {
      setImportState('bad')
    }
  }

  return (
    <Dialog title={t('title')} onClose={onClose} wide>
      <div className="space-y-7">
        <section className="grid gap-5 sm:grid-cols-3">
          <div>
            <h3 className="mb-1.5 text-sm font-medium text-muted">{t('theme')}</h3>
            <Segmented<Theme>
              label={t('theme')}
              value={settings.theme}
              onChange={(theme) => void repo.updateSettings({ theme })}
              options={[
                { value: 'dark', label: t('themeDark') },
                { value: 'light', label: t('themeLight') },
                { value: 'system', label: t('themeSystem') },
              ]}
            />
          </div>
          <div>
            <h3 className="mb-1.5 text-sm font-medium text-muted">{t('language')}</h3>
            <Segmented<Language>
              label={t('language')}
              value={language}
              onChange={(l) => void repo.updateSettings({ language: l })}
              options={[
                { value: 'de', label: 'Deutsch' },
                { value: 'en', label: 'English' },
              ]}
            />
          </div>
          <div>
            <h3 className="mb-1.5 text-sm font-medium text-muted">{t('weekStart')}</h3>
            <Segmented<'1' | '0'>
              label={t('weekStart')}
              value={String(settings.weekStart) as '1' | '0'}
              onChange={(v) => void repo.updateSettings({ weekStart: v === '1' ? 1 : 0 })}
              options={[
                { value: '1', label: t('monday') },
                { value: '0', label: t('sunday') },
              ]}
            />
          </div>
        </section>

        <section className="border-t border-line pt-6">
          <h3 className="font-semibold">{t('googleTitle')}</h3>
          <p className="mt-1 text-sm text-muted">{t('googleIntro')}</p>
          <div className="mt-3 flex flex-wrap items-end gap-2">
            <div className="min-w-64 flex-1">
              <Field label={t('googleClientId')}>
                <input className={inputClass} value={clientId} onChange={(e) => setClientId(e.target.value)} placeholder="1234567890-abc.apps.googleusercontent.com" autoComplete="off" spellCheck={false} />
              </Field>
            </div>
            <Button variant="primary" onClick={() => void runSync()} disabled={!clientId.trim() || sync.kind === 'busy'}>
              <IconSync size={16} />
              {sync.kind === 'busy' ? t('googleBusy') : t('googleSync')}
            </Button>
          </div>
          <p role="status" className="mt-2 min-h-5 text-sm text-muted">
            {sync.kind === 'ok' && t('googleResult', { added: sync.added, updated: sync.updated, removed: sync.removed })}
            {sync.kind === 'error' && <span className="text-danger">{t('googleError', { message: sync.message })}</span>}
            {sync.kind === 'idle' && settings.googleSyncedAt && t('googleLast', { date: new Intl.DateTimeFormat(locale, { dateStyle: 'medium', timeStyle: 'short' }).format(settings.googleSyncedAt) })}
          </p>
          <details className="mt-2 text-sm text-muted">
            <summary className="cursor-pointer text-accent-ink">{t('googleHowTitle')}</summary>
            <ol className="mt-2 list-decimal space-y-1 pl-5">
              <li>{t('googleHow1')}</li>
              <li>{t('googleHow2')}</li>
              <li>{t('googleHow3')}</li>
              <li>{t('googleHow4')}</li>
            </ol>
          </details>
          {settings.googleSyncedAt && (
            <button
              type="button"
              className="mt-3 text-sm text-danger underline underline-offset-2"
              onClick={() => {
                void repo.disconnectGoogle()
                setSync({ kind: 'idle' })
              }}
            >
              {t('googleDisconnect')}
            </button>
          )}
        </section>

        <section className="border-t border-line pt-6">
          <h3 className="font-semibold">{t('dataTitle')}</h3>
          <p className="mt-1 text-sm text-muted">{t('dataIntro')}</p>
          {/* Where the data is and how safe: two addresses, or two browsers, are two separate stores. */}
          <p className="mt-2 text-sm" data-storage-info>
            {t('storageWhere', { origin: typeof location === 'undefined' ? '' : location.host, tasks: allTasks.length, blocks: allBlocks.length })}{' '}
            {kept === true && t('storageKept')}
            {kept === false && (
              <>
                <span className="text-danger">{t('storageLoose')}</span>{' '}
                <button type="button" className="underline underline-offset-2" onClick={keep}>
                  {t('storageKeep')}
                </button>
              </>
            )}
          </p>
          <div className="mt-3 flex flex-wrap items-center gap-2">
            <Button onClick={() => void exportBackup()}>{t('export')}</Button>
            <Button onClick={() => file.current?.click()}>{t('import')}</Button>
            <input
              ref={file}
              type="file"
              accept="application/json,.json"
              className="sr-only"
              aria-label={t('import')}
              onChange={(e) => {
                void importBackup(e.target.files?.[0])
                e.target.value = ''
              }}
            />
            {/* Examples come next to what is there and go again without touching it. */}
            {hasDemo ? (
              <Button
                onClick={() => {
                  if (window.confirm(t('removeDemoConfirm'))) void repo.removeDemo()
                }}
              >
                {t('removeDemo')}
              </Button>
            ) : (
              <Button onClick={() => void repo.loadDemo(demoData(today, language))}>{t('loadDemo')}</Button>
            )}
            {!empty && (
              <Button
                variant="danger"
                onClick={() => {
                  if (window.confirm(t('clearConfirm'))) void repo.clearAll()
                }}
              >
                {t('clear')}
              </Button>
            )}
            <span role="status" className="text-sm">
              {importState === 'ok' && t('importOk')}
              {importState === 'bad' && <span className="text-danger">{t('importBad')}</span>}
            </span>
          </div>
          <p className="mt-2 text-xs text-muted">{t('loadDemoHint')}</p>
        </section>
      </div>
    </Dialog>
  )
}
