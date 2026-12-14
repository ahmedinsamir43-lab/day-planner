'use client'

import { NextIntlClientProvider } from 'next-intl'
import { useEffect, type ReactNode } from 'react'
import { BASE_PATH } from '@/lib/base'
import { DataProvider, useData } from '@/lib/data'
import de from '@/messages/de.json'
import en from '@/messages/en.json'

const MESSAGES = { de, en }

function IntlBridge({ children }: { children: ReactNode }) {
  const { locale, settings, ready } = useData()

  // Keep <html> and the pre-paint mirror in step with the stored settings.
  useEffect(() => {
    const root = document.documentElement
    root.lang = locale
    delete root.dataset.i18nPending
  }, [locale])

  useEffect(() => {
    if (!ready) return
    const media = matchMedia('(prefers-color-scheme: dark)')
    const apply = () => {
      document.documentElement.dataset.theme = settings.theme === 'system' ? (media.matches ? 'dark' : 'light') : settings.theme
    }
    apply()
    try {
      localStorage.setItem('dayplanner:theme', settings.theme)
      if (settings.language) localStorage.setItem('dayplanner:lang', settings.language)
      else localStorage.removeItem('dayplanner:lang')
    } catch {
      // Without localStorage the theme is applied a moment later; nothing else breaks.
    }
    media.addEventListener('change', apply)
    return () => media.removeEventListener('change', apply)
  }, [ready, settings.theme, settings.language])

  return (
    <NextIntlClientProvider locale={locale} messages={MESSAGES[locale]} timeZone={timeZone()}>
      {children}
    </NextIntlClientProvider>
  )
}

function timeZone(): string {
  return Intl.DateTimeFormat().resolvedOptions().timeZone
}

export function Providers({ children }: { children: ReactNode }) {
  // The service worker keeps the app available offline. Not in development, where it would
  // serve stale files while the code changes.
  useEffect(() => {
    if (process.env.NODE_ENV === 'production' && 'serviceWorker' in navigator) void navigator.serviceWorker.register(`${BASE_PATH}/sw.js`).catch(() => {})
  }, [])
  return (
    <DataProvider>
      <IntlBridge>{children}</IntlBridge>
    </DataProvider>
  )
}
