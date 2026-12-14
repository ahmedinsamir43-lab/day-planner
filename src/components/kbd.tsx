'use client'

import { useSyncExternalStore, type ReactNode } from 'react'

const noSubscribe = () => () => {}

/** True on Apple devices, where the command key takes the place of Ctrl. */
export function useIsMac(): boolean {
  return useSyncExternalStore(noSubscribe, () => /Mac|iPhone|iPad/.test(navigator.platform), () => false)
}

export function Kbd({ children }: { children: ReactNode }) {
  return <kbd className="inline-grid h-6 min-w-6 place-items-center rounded-md border border-line-strong bg-surface px-1.5 font-sans text-xs text-muted">{children}</kbd>
}

/** The modifier of this device: ⌘ on a Mac, Strg/Ctrl elsewhere. */
export function ModKey({ ctrl }: { ctrl: string }) {
  return <Kbd>{useIsMac() ? '⌘' : ctrl}</Kbd>
}
