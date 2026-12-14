'use client'

import { useTranslations } from 'next-intl'
import type { ReactNode } from 'react'
import { Kbd, ModKey } from './kbd'
import { Dialog } from './ui'

function ModKeyV({ ctrl }: { ctrl: string }) {
  return (
    <>
      <ModKey ctrl={ctrl} />
      <Kbd>V</Kbd>
    </>
  )
}

export function ShortcutsDialog({ onClose }: { onClose: () => void }) {
  const t = useTranslations('shortcuts')
  const mod = <ModKey ctrl={t('ctrl')} />
  const rows: Array<[ReactNode, string]> = [
    [<Kbd key="k">N</Kbd>, t('newTask')],
    [<Kbd key="k">F</Kbd>, t('focus')],
    [<Kbd key="k">T</Kbd>, t('mode')],
    [<>{mod}<Kbd>K</Kbd></>, t('palette')],
    [<><Kbd>↑</Kbd><Kbd>↓</Kbd></>, t('navigate')],
    [<Kbd key="k">{t('space')}</Kbd>, t('toggleTimer')],
    [<Kbd key="k">↵</Kbd>, t('openTask')],
    [<>{mod}<Kbd>↵</Kbd></>, t('complete')],
    [<><Kbd>1</Kbd>–<Kbd>6</Kbd></>, t('views')],
    [<Kbd key="k">Esc</Kbd>, t('escape')],
    [<><ModKeyV ctrl={t('ctrl')} /></>, t('paste')],
    [<Kbd key="k">?</Kbd>, t('help')],
  ]
  return (
    <Dialog title={t('title')} onClose={onClose}>
      <dl className="divide-y divide-line">
        {rows.map(([keys, label], i) => (
          <div key={i} className="flex items-center justify-between gap-4 py-2">
            <dt>{label}</dt>
            <dd className="flex shrink-0 items-center gap-1 text-muted">{keys}</dd>
          </div>
        ))}
      </dl>
    </Dialog>
  )
}
