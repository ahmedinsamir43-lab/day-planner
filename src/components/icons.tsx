import type { ReactNode } from 'react'

type P = { size?: number; className?: string }

function Svg({ children, size = 18, className }: P & { children: ReactNode }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" className={className}>
      {children}
    </svg>
  )
}

/** The Kompass mark: a dial with a needle that points up and to the right. */
export function Logo({ size = 24 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 32 32" aria-hidden="true">
      <circle cx="16" cy="16" r="13" fill="none" stroke="currentColor" strokeWidth="2" />
      <path d="M21.5 10.5 18 18l-7.5 3.5L14 14z" fill="var(--accent)" stroke="currentColor" strokeWidth="1.4" strokeLinejoin="round" />
      <circle cx="16" cy="16" r="1.3" fill="currentColor" />
    </svg>
  )
}

export const IconPlus = (p: P) => <Svg {...p}><path d="M12 5v14M5 12h14" /></Svg>
export const IconPlay = (p: P) => <Svg {...p}><path d="M8 5.5v13l10.5-6.5z" fill="currentColor" /></Svg>
export const IconPause = (p: P) => <Svg {...p}><path d="M8.5 5.5v13M15.5 5.5v13" strokeWidth="2.4" /></Svg>
export const IconLeft = (p: P) => <Svg {...p}><path d="M14.5 6l-6 6 6 6" /></Svg>
export const IconRight = (p: P) => <Svg {...p}><path d="M9.5 6l6 6-6 6" /></Svg>
export const IconClose = (p: P) => <Svg {...p}><path d="M6 6l12 12M18 6L6 18" /></Svg>
export const IconTrash = (p: P) => <Svg {...p}><path d="M4.5 7h15M9.5 7V4.5h5V7M6.5 7l1 12.5h9l1-12.5" /></Svg>
export const IconGrip = (p: P) => <Svg {...p}><path d="M9 6h.01M15 6h.01M9 12h.01M15 12h.01M9 18h.01M15 18h.01" strokeWidth="2.6" /></Svg>
export const IconFilter = (p: P) => <Svg {...p}><path d="M4 6h16M7 12h10M10 18h4" /></Svg>
export const IconInsertTop = (p: P) => <Svg {...p}><path d="M5 5h14M12 20V10M7.5 14.5 12 10l4.5 4.5" /></Svg>
export const IconInsertBottom = (p: P) => <Svg {...p}><path d="M5 19h14M12 4v10M7.5 9.5 12 14l4.5-4.5" /></Svg>
export const IconSettings = (p: P) => <Svg {...p}><path d="M4 7h10M18 7h2M4 17h2M10 17h10" /><circle cx="16" cy="7" r="2" /><circle cx="8" cy="17" r="2" /></Svg>
export const IconSearch = (p: P) => <Svg {...p}><circle cx="11" cy="11" r="6.5" /><path d="M16 16l4 4" /></Svg>
export const IconCheck = (p: P) => <Svg {...p}><path d="M5 12.5l4.5 4.5L19 7.5" /></Svg>
export const IconArrow = (p: P) => <Svg {...p}><path d="M5 12h14M13.5 6.5 19 12l-5.5 5.5" /></Svg>
export const IconFocus = (p: P) => <Svg {...p}><path d="M4 9V5.5A1.5 1.5 0 0 1 5.5 4H9M15 4h3.5A1.5 1.5 0 0 1 20 5.5V9M20 15v3.5a1.5 1.5 0 0 1-1.5 1.5H15M9 20H5.5A1.5 1.5 0 0 1 4 18.5V15" /></Svg>
