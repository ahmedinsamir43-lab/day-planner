'use client'

import Link from 'next/link'
import { useTranslations } from 'next-intl'
import type { ReactNode } from 'react'
import { IconCheck, IconClose, Wordmark } from '@/components/icons'
import { Kbd, ModKey } from '@/components/kbd'
import { cx } from '@/components/ui'
import { useData } from '@/lib/data'
import { repo } from '@/lib/repo'
import { PROJECT_COLORS, type Language } from '@/lib/types'

const HOUR = 46
/** The planned day in the hero: [text key, start hour, hours, colour]. null colour = appointment. */
const MOCK: Array<[string, number, number, string | null]> = [
  ['mock1', 8, 0.5, PROJECT_COLORS[7]],
  ['mock2', 9, 2, PROJECT_COLORS[1]],
  ['mock3', 11.5, 0.75, null],
  ['mock4', 12.5, 1, PROJECT_COLORS[3]],
  ['mock5', 14, 1.5, PROJECT_COLORS[5]],
  ['mock6', 17, 1, PROJECT_COLORS[0]],
]
const FIRST_HOUR = 8
const LAST_HOUR = 18

const duration = (hours: number) => (hours < 1 ? `${hours * 60} min` : Number.isInteger(hours) ? `${hours} h` : `${Math.floor(hours)} h ${(hours % 1) * 60} min`)

function Heading({ a, b, id, className }: { a: string; b: string; id?: string; className?: string }) {
  return (
    <h2 id={id} className={cx('text-3xl leading-tight font-semibold tracking-tight text-balance sm:text-4xl', className)}>
      <span className="accent-serif text-accent-ink">{a}</span> {b}
    </h2>
  )
}

function Section({ children, className, labelledBy }: { children: ReactNode; className?: string; labelledBy: string }) {
  return (
    <section aria-labelledby={labelledBy} className={cx('mx-auto w-full max-w-6xl px-5 sm:px-8', className)}>
      {children}
    </section>
  )
}

/** A day on the timeline, as a picture of what the app is for. */
function DayMock() {
  const t = useTranslations('landing')
  return (
    <div role="img" aria-label={t('mockAlt')} className="rounded-3xl border border-line bg-surface p-5 shadow-pop sm:p-6">
      <p className="mb-4 text-lg font-semibold">{t('mockToday')}</p>
      <div className="relative" style={{ height: (LAST_HOUR - FIRST_HOUR) * HOUR }}>
        {Array.from({ length: LAST_HOUR - FIRST_HOUR }, (_, i) => (
          <div key={i} className="absolute inset-x-0 flex items-start gap-3" style={{ top: i * HOUR }}>
            <span className="tnum w-10 -translate-y-2 text-right text-xs text-muted">{String(FIRST_HOUR + i).padStart(2, '0')}:00</span>
            <span className="h-px flex-1 bg-line" />
          </div>
        ))}
        {MOCK.map(([key, start, hours, color]) => (
          <div
            key={key}
            className={cx('absolute right-0 left-[3.25rem] flex items-baseline justify-between gap-3 overflow-hidden rounded-lg border-l-[3px] px-3 text-sm', hours < 0.75 ? 'py-0.5' : 'py-1.5', key === 'mock1' && 'hatch-done')}
            style={{
              top: (start - FIRST_HOUR) * HOUR + 1,
              height: hours * HOUR - 3,
              borderColor: color ?? 'var(--line-strong)',
              backgroundColor: color ? `color-mix(in srgb, ${color} 22%, var(--surface))` : 'color-mix(in srgb, var(--muted) 14%, var(--surface))',
              ['--hatch' as string]: color ?? 'var(--muted)',
            }}
          >
            <span className="truncate font-medium">{t(key)}</span>
            <span className="tnum shrink-0 text-xs text-muted">{duration(hours)}</span>
          </div>
        ))}
      </div>
    </div>
  )
}

export function LandingView() {
  const t = useTranslations('landing')
  const { locale } = useData()
  const setLanguage = (language: Language) => void repo.updateSettings({ language })
  const cta = 'inline-flex h-12 items-center justify-center rounded-full bg-accent px-6 font-semibold text-on-accent transition hover:brightness-95'

  const keys: Array<[ReactNode, string]> = [
    [<Kbd key="k">N</Kbd>, t('key1')],
    [<Kbd key="k">F</Kbd>, t('key2')],
    [<Kbd key="k">T</Kbd>, t('key3')],
    [<><ModKey ctrl={t('ctrl')} /><Kbd>K</Kbd></>, t('key4')],
    [<Kbd key="k">{t('space')}</Kbd>, t('key5')],
    [<><ModKey ctrl={t('ctrl')} /><Kbd>↵</Kbd></>, t('key6')],
  ]

  // The landing page is always set on light paper, with one dark panel; the app follows the chosen theme.
  return (
    <div data-theme="light" className="min-h-full bg-bg text-ink">
      <header className="mx-auto flex h-16 w-full max-w-6xl items-center gap-3 px-5 sm:px-8">
        <Wordmark className="text-xl" />
        <span className="flex-1" />
        <div role="group" aria-label={t('language')} className="flex rounded-full border border-line p-0.5 text-sm">
          {(['de', 'en'] as const).map((l) => (
            <button key={l} type="button" lang={l} aria-pressed={locale === l} onClick={() => setLanguage(l)} className={cx('h-7 rounded-full px-2.5 uppercase', locale === l ? 'bg-surface-2 font-semibold text-ink' : 'text-muted hover:text-ink')}>
              {l}
            </button>
          ))}
        </div>
        <Link href="/app/" className="inline-flex h-9 items-center rounded-full border border-line-strong px-4 text-sm font-medium hover:bg-surface-2">
          {t('open')}
        </Link>
      </header>

      <main>
        <section aria-labelledby="hero-title" className="mx-auto grid w-full max-w-6xl items-center gap-12 px-5 pt-10 pb-20 sm:px-8 lg:grid-cols-[minmax(0,1.05fr)_minmax(0,0.95fr)] lg:pt-16 lg:pb-28">
          <div className="rise">
            <p className="mb-5 inline-flex items-center gap-2 rounded-full border border-line-strong px-3 py-1 text-sm text-muted">
              <span className="size-1.5 rounded-full bg-accent-ink" />
              {t('beta')}
            </p>
            <h1 id="hero-title" className="text-5xl leading-[1.05] font-semibold tracking-tight text-balance sm:text-6xl lg:text-7xl">
              {t('heroA')} <span className="accent-serif text-accent-ink">{t('heroB')}</span>
            </h1>
            <p className="mt-6 max-w-xl text-lg text-muted">{t('heroText')}</p>
            <div className="mt-8 flex flex-wrap items-center gap-x-6 gap-y-3">
              <Link href="/app/" className={cta}>
                {t('cta')}
              </Link>
              <a href="#steps" className="font-medium underline decoration-line-strong underline-offset-4 hover:decoration-ink">
                {t('how')}
              </a>
            </div>
            <p className="mt-5 text-sm text-muted">{t('heroNote')}</p>
            <p className="mt-2 max-w-xl text-sm text-muted">{t('betaNote')}</p>
          </div>
          <div className="mx-auto w-full max-w-md lg:max-w-none">
            <DayMock />
          </div>
        </section>

        <Section labelledBy="before-title" className="pb-24">
          <Heading id="before-title" a={t('beforeTitleA')} b={t('beforeTitleB')} />
          <div className="mt-8 grid gap-5 md:grid-cols-2">
            <div className="rounded-3xl border border-line p-6 sm:p-8">
              <h3 className="font-semibold text-muted">{t('before')}</h3>
              <ul className="mt-4 space-y-3">
                {(['before1', 'before2', 'before3', 'before4'] as const).map((k) => (
                  <li key={k} className="flex gap-3 text-muted">
                    <IconClose size={18} className="mt-0.5 shrink-0" />
                    {t(k)}
                  </li>
                ))}
              </ul>
            </div>
            <div className="rounded-3xl border border-line bg-surface p-6 shadow-pop sm:p-8">
              <h3 className="font-semibold">{t('after')}</h3>
              <ul className="mt-4 space-y-3">
                {(['after1', 'after2', 'after3', 'after4'] as const).map((k) => (
                  <li key={k} className="flex gap-3">
                    <IconCheck size={18} className="mt-0.5 shrink-0 text-accent-ink" />
                    {t(k)}
                  </li>
                ))}
              </ul>
            </div>
          </div>
        </Section>

        <Section labelledBy="steps" className="scroll-mt-8 pb-24">
          <Heading id="steps" a={t('stepsTitleA')} b={t('stepsTitleB')} />
          <ol className="mt-8 grid gap-8 md:grid-cols-3">
            {(['step1', 'step2', 'step3'] as const).map((k, i) => (
              <li key={k} className="border-t border-line-strong pt-5">
                <p className="accent-serif text-4xl text-accent-ink">{i + 1}</p>
                <h3 className="mt-2 text-xl font-semibold">{t(k)}</h3>
                <p className="mt-2 text-muted">{t(`${k}Text`)}</p>
              </li>
            ))}
          </ol>
        </Section>

        <Section labelledBy="features-title" className="pb-24">
          <Heading id="features-title" a={t('featuresTitleA')} b={t('featuresTitleB')} />
          <ul className="mt-8 grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
            {(['f1', 'f2', 'f4', 'f5', 'f6', 'f3'] as const).map((k) => (
              <li key={k} className="rounded-3xl border border-line bg-surface p-6 sm:p-8">
                <h3 className="text-xl font-semibold">{t(k)}</h3>
                <p className="mt-2 text-muted">{t(`${k}Text`)}</p>
              </li>
            ))}
          </ul>
        </Section>

        {/* Always the dark palette, whatever the theme: the one loud panel of the page. */}
        <div data-theme="dark" className="bg-bg text-ink">
          <Section labelledBy="keys-title" className="grid items-center gap-10 py-20 lg:grid-cols-2 lg:py-24">
            <div>
              <Heading id="keys-title" a={t('keysTitleA')} b={t('keysTitleB')} />
              <p className="mt-4 max-w-md text-lg text-muted">{t('keysText')}</p>
            </div>
            <dl className="divide-y divide-line rounded-3xl border border-line bg-surface px-6">
              {keys.map(([combo, label], i) => (
                <div key={i} className="flex items-center justify-between gap-4 py-3.5">
                  <dt>{label}</dt>
                  <dd className="flex shrink-0 items-center gap-1">{combo}</dd>
                </div>
              ))}
            </dl>
          </Section>
        </div>

        <Section labelledBy="local-title" className="grid gap-10 py-24 lg:grid-cols-2">
          <div>
            <Heading id="local-title" a={t('localTitleA')} b={t('localTitleB')} />
            <p className="mt-4 max-w-xl text-lg text-muted">{t('localText')}</p>
          </div>
          <div>
            <ul className="space-y-3 text-lg">
              {(['local1', 'local2', 'local3'] as const).map((k) => (
                <li key={k} className="flex items-center gap-3">
                  <IconCheck size={20} className="shrink-0 text-accent-ink" />
                  {t(k)}
                </li>
              ))}
            </ul>
            <p className="mt-5 max-w-xl border-l-2 border-line-strong pl-4 text-muted">{t('localNote')}</p>
          </div>
        </Section>

        <Section labelledBy="faq-title" className="pb-24">
          <Heading id="faq-title" a={t('faqTitleA')} b={t('faqTitleB')} />
          <div className="mt-6 max-w-3xl divide-y divide-line border-y border-line">
            {[1, 2, 3, 4, 5, 6].map((n) => (
              <details key={n} className="group">
                <summary className="flex cursor-pointer list-none items-center justify-between gap-4 py-4 text-lg font-medium [&::-webkit-details-marker]:hidden">
                  {t(`q${n}`)}
                  <span aria-hidden="true" className="text-2xl leading-none font-normal text-muted transition-transform group-open:rotate-45">
                    +
                  </span>
                </summary>
                <p className="max-w-2xl pb-5 text-muted">{t(`a${n}`)}</p>
              </details>
            ))}
          </div>
        </Section>

        <Section labelledBy="end-title" className="pb-24 text-center">
          <h2 id="end-title" className="mx-auto max-w-3xl text-4xl leading-tight font-semibold tracking-tight text-balance sm:text-5xl">
            <span className="accent-serif text-accent-ink">{t('endA')}</span> {t('endB')}
          </h2>
          <p className="mt-4 text-lg text-muted">{t('endText')}</p>
          <Link href="/app/" className={cx(cta, 'mt-7')}>
            {t('cta')}
          </Link>
        </Section>
      </main>

      <footer className="border-t border-line">
        <p className="mx-auto w-full max-w-6xl px-5 py-6 text-sm text-muted sm:px-8">{t('footer')}</p>
      </footer>
    </div>
  )
}
