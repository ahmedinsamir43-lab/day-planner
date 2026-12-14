import type { ReactNode } from 'react'
import { AppShell } from '@/components/app-shell'
import { GoogleAutoSync } from '@/components/google-auto-sync'

export default function AppLayout({ children }: { children: ReactNode }) {
  return (
    <AppShell>
      <GoogleAutoSync />
      {children}
    </AppShell>
  )
}
