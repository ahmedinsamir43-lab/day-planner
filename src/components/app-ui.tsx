'use client'

import { createContext, useContext } from 'react'

/** What the screens inside /app share besides the data: the open editor and the keyboard cursor. */
export interface AppUI {
  editTask: (id: string) => void
  /** The task the arrow keys are on; Space starts or stops its timer. */
  selectedId: string | null
  setSelectedId: (id: string | null) => void
  /** Puts the cursor into the quick-add field, going to the day screen first if needed. */
  newTask: () => void
  newProject: () => void
  openPalette: () => void
  openShortcuts: () => void
  openSettings: () => void
  /** Opens the dialog that brings entries over from another calendar. */
  openImport: () => void
  newCollection: () => void
}

export const AppUIContext = createContext<AppUI | null>(null)

export function useAppUI(): AppUI {
  const ui = useContext(AppUIContext)
  if (!ui) throw new Error('useAppUI outside of the app shell')
  return ui
}
