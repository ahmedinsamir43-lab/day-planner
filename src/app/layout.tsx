import '@fontsource-variable/instrument-sans'
import '@fontsource-variable/newsreader/wght-italic.css'
import './globals.css'
import type { Metadata, Viewport } from 'next'
import type { ReactNode } from 'react'
import { Providers } from '@/components/providers'

export const metadata: Metadata = {
  title: 'Kompass',
  description: 'Zielorientierte Tagesplanung: Missionen festlegen, den Tag planen, Zeit erfassen. Alle Daten bleiben auf deinem Gerät.',
  manifest: '/manifest.webmanifest',
  icons: { icon: '/icon.svg', apple: '/icon-192.png' },
}

export const viewport: Viewport = {
  themeColor: [
    { media: '(prefers-color-scheme: light)', color: '#faf6ef' },
    { media: '(prefers-color-scheme: dark)', color: '#100f0d' },
  ],
}

/* Runs before first paint. Theme and language live in IndexedDB, which is too slow to ask here,
   so the app mirrors both into localStorage and this script applies the mirror. */
const boot = `(function(){try{var d=document.documentElement,t=localStorage.getItem('kompass:theme')||'system';
if(t==='system')t=matchMedia('(prefers-color-scheme: dark)').matches?'dark':'light';d.dataset.theme=t;
var l=localStorage.getItem('kompass:lang')||((navigator.language||'de').slice(0,2)==='de'?'de':'en');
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
