import '@fontsource-variable/instrument-sans'
import '@fontsource-variable/newsreader/wght-italic.css'
import './globals.css'
import type { Metadata, Viewport } from 'next'
import type { ReactNode } from 'react'
import { Providers } from '@/components/providers'
import { BASE_PATH } from '@/lib/base'

export const metadata: Metadata = {
  title: 'dayplanner',
  description: 'Tage und Wochen im Griff: Aufgaben abhaken oder als Zeitblöcke planen, Zeit erfassen, Arbeit und Privat trennen. Alle Daten bleiben auf deinem Gerät.',
  manifest: `${BASE_PATH}/manifest.webmanifest`,
  icons: { icon: [{ url: `${BASE_PATH}/icon.svg`, type: 'image/svg+xml' }, { url: `${BASE_PATH}/icon-192.png`, sizes: '192x192', type: 'image/png' }], apple: `${BASE_PATH}/apple-touch-icon.png` },
  appleWebApp: { capable: true, title: 'dayplanner', statusBarStyle: 'black-translucent' },
}

export const viewport: Viewport = {
  themeColor: [
    { media: '(prefers-color-scheme: light)', color: '#f7f6f1' },
    { media: '(prefers-color-scheme: dark)', color: '#0f0f0e' },
  ],
}

/* Runs before first paint. Theme and language live in IndexedDB, which is too slow to ask here,
   so the app mirrors both into localStorage and this script applies the mirror. */
const boot = `(function(){try{var d=document.documentElement,t=localStorage.getItem('dayplanner:theme')||'dark';
if(t==='system')t=matchMedia('(prefers-color-scheme: dark)').matches?'dark':'light';d.dataset.theme=t;
var l=localStorage.getItem('dayplanner:lang')||((navigator.language||'de').slice(0,2)==='de'?'de':'en');
if(l!=='de'){d.lang=l;d.dataset.i18nPending='1'}}catch(e){}})()`

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="de" suppressHydrationWarning>
      <head>
        <script dangerouslySetInnerHTML={{ __html: boot }} />
      </head>
      <body>
        <Providers>{children}</Providers>
      </body>
    </html>
  )
}
