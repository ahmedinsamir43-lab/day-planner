import type { ReactNode } from 'react'

type P = { size?: number; className?: string }

function Svg({ children, size = 18, className }: P & { children: ReactNode }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" className={className}>
      {children}
    </svg>
  )
}

/** The name, set in type. There is no symbol on purpose. */
export function Wordmark({ className, betaClassName }: { className?: string; betaClassName?: string }) {
  return (
    <span className={className}>
      <span className="font-semibold tracking-tight">day</span>
      <span className="accent-serif text-[1.08em]">planner</span>
      {/* The app is still being tried out; the label goes when it is no longer a beta. */}
      <span className={`ml-1.5 inline-block rounded-full border border-line-strong px-1.5 py-px align-middle font-sans text-[0.5em] leading-normal font-medium tracking-wide text-muted uppercase ${betaClassName ?? ''}`}>Beta</span>
    </span>
  )
}

export const IconToday = (p: P) => <Svg {...p}><circle cx="12" cy="12" r="3.6" /><path d="M12 3.5v2M12 18.5v2M3.5 12h2M18.5 12h2M6 6l1.4 1.4M16.6 16.6 18 18M6 18l1.4-1.4M16.6 7.4 18 6" /></Svg>
export const IconPlan = (p: P) => <Svg {...p}><rect x="3.5" y="4.5" width="17" height="15" rx="2.5" /><path d="M9.2 4.5v15M14.8 4.5v15" /></Svg>
export const IconCalendar = (p: P) => <Svg {...p}><rect x="3.5" y="5" width="17" height="15" rx="2.5" /><path d="M3.5 10h17M8 3v4M16 3v4" /></Svg>
export const IconFocus = (p: P) => <Svg {...p}><circle cx="12" cy="12" r="8" /><circle cx="12" cy="12" r="3" /></Svg>
export const IconReview = (p: P) => <Svg {...p}><path d="M5 20V11M12 20V4M19 20v-6" /></Svg>
export const IconProjects = (p: P) => <Svg {...p}><path d="M3.5 7.5a2 2 0 0 1 2-2h4l2 2.5h7a2 2 0 0 1 2 2v7.5a2 2 0 0 1-2 2h-13a2 2 0 0 1-2-2z" /></Svg>
export const IconInbox = (p: P) => <Svg {...p}><path d="M4 13.5 6.5 5h11L20 13.5V18a1.5 1.5 0 0 1-1.5 1.5h-13A1.5 1.5 0 0 1 4 18z" /><path d="M4 13.5h4.5l1 2.5h5l1-2.5H20" /></Svg>
export const IconPlus = (p: P) => <Svg {...p}><path d="M12 5v14M5 12h14" /></Svg>
export const IconPlay = (p: P) => <Svg {...p}><path d="M8 5.5v13l10.5-6.5z" fill="currentColor" /></Svg>
export const IconPause = (p: P) => <Svg {...p}><path d="M8.5 5.5v13M15.5 5.5v13" strokeWidth="2.4" /></Svg>
export const IconLeft = (p: P) => <Svg {...p}><path d="M14.5 6l-6 6 6 6" /></Svg>
export const IconRight = (p: P) => <Svg {...p}><path d="M9.5 6l6 6-6 6" /></Svg>
export const IconClose = (p: P) => <Svg {...p}><path d="M6 6l12 12M18 6L6 18" /></Svg>
export const IconTrash = (p: P) => <Svg {...p}><path d="M4.5 7h15M9.5 7V4.5h5V7M6.5 7l1 12.5h9l1-12.5" /></Svg>
export const IconGrip = (p: P) => <Svg {...p}><path d="M6 9h12M6 15h12" /></Svg>
export const IconFilter = (p: P) => <Svg {...p}><path d="M4.5 5.5h15l-5.8 7v5.5l-3.4 1.5v-7z" /></Svg>
export const IconInsertTop = (p: P) => <Svg {...p}><path d="M5 5h14M12 20V10M7.5 14.5 12 10l4.5 4.5" /></Svg>
export const IconInsertBottom = (p: P) => <Svg {...p}><path d="M5 19h14M12 4v10M7.5 9.5 12 14l4.5-4.5" /></Svg>
export const IconSettings = (p: P) => <Svg {...p}><path d="M4 7h10M18 7h2M4 17h2M10 17h10" /><circle cx="16" cy="7" r="2" /><circle cx="8" cy="17" r="2" /></Svg>
export const IconSearch = (p: P) => <Svg {...p}><circle cx="11" cy="11" r="6.5" /><path d="M16 16l4 4" /></Svg>
export const IconCheck = (p: P) => <Svg {...p}><path d="M5 12.5l4.5 4.5L19 7.5" /></Svg>
export const IconKeyboard = (p: P) => <Svg {...p}><rect x="3" y="6.5" width="18" height="11" rx="2" /><path d="M7 10.5h.01M11 10.5h.01M15 10.5h.01M8 14h8" /></Svg>
export const IconImage = (p: P) => <Svg {...p}><rect x="3.5" y="5" width="17" height="14" rx="2.5" /><circle cx="9" cy="10" r="1.6" /><path d="m5 17 4.5-4 3 2.5 3-3L20 16" /></Svg>
export const IconSync = (p: P) => <Svg {...p}><path d="M4.5 12a7.5 7.5 0 0 1 13-5l2 2M19.5 4.5V9H15M19.5 12a7.5 7.5 0 0 1-13 5l-2-2M4.5 19.5V15H9" /></Svg>
export const IconEye = (p: P) => <Svg {...p}><path d="M2.5 12s3.5-6.5 9.5-6.5 9.5 6.5 9.5 6.5-3.5 6.5-9.5 6.5S2.5 12 2.5 12z" /><circle cx="12" cy="12" r="2.8" /></Svg>
export const IconEyeOff = (p: P) => <Svg {...p}><path d="M4 4l16 16M9.9 5.8A9.6 9.6 0 0 1 12 5.5c6 0 9.5 6.5 9.5 6.5a17 17 0 0 1-3 3.8M6.2 7.6A16.5 16.5 0 0 0 2.5 12s3.5 6.5 9.5 6.5c1.3 0 2.5-.3 3.6-.8M10 10.1a2.8 2.8 0 0 0 3.9 3.9" /></Svg>
export const IconNote = (p: P) => <Svg {...p}><path d="M6 3.5h9l4 4V19a1.5 1.5 0 0 1-1.5 1.5h-11.5A1.5 1.5 0 0 1 4.5 19V5A1.5 1.5 0 0 1 6 3.5z" /><path d="M8.5 12h7M8.5 15.5h5" /></Svg>
export const IconLayout = (p: P) => <Svg {...p}><rect x="3.5" y="4.5" width="17" height="15" rx="2.5" /><path d="M14 4.5v15M14 11.5h6.5" /></Svg>
export const IconUpload = (p: P) => <Svg {...p}><path d="M12 15.5V4.5M7.5 8.5 12 4l4.5 4.5M4.5 15v3.5A1.5 1.5 0 0 0 6 20h12a1.5 1.5 0 0 0 1.5-1.5V15" /></Svg>
export const IconCollections = (p: P) => <Svg {...p}><path d="M5 4.5h14M4 8.5h16" /><rect x="3.5" y="12" width="17" height="8" rx="2" /></Svg>
export const IconLink = (p: P) => <Svg {...p}><path d="M10 14a4 4 0 0 0 5.7 0l3-3a4 4 0 0 0-5.7-5.7l-1 1M14 10a4 4 0 0 0-5.7 0l-3 3a4 4 0 0 0 5.7 5.7l1-1" /></Svg>
export const IconClip = (p: P) => <Svg {...p}><path d="M19 11.5 11.5 19a4.2 4.2 0 0 1-6-6l8-8a2.8 2.8 0 0 1 4 4l-8 8a1.4 1.4 0 0 1-2-2l7.5-7.5" /></Svg>
export const IconStar = ({ filled, ...p }: P & { filled?: boolean }) => <Svg {...p}><path d="m12 4 2.5 5.2 5.5.8-4 4 1 5.6L12 17l-5 2.6 1-5.6-4-4 5.5-.8z" fill={filled ? 'currentColor' : 'none'} /></Svg>
export const IconTable = (p: P) => <Svg {...p}><rect x="3.5" y="5" width="17" height="14" rx="2" /><path d="M3.5 10h17M3.5 14.5h17M9.5 5v14" /></Svg>
export const IconCards = (p: P) => <Svg {...p}><rect x="3.5" y="4.5" width="7" height="6.5" rx="1.5" /><rect x="13.5" y="4.5" width="7" height="6.5" rx="1.5" /><rect x="3.5" y="13.5" width="7" height="6.5" rx="1.5" /><rect x="13.5" y="13.5" width="7" height="6.5" rx="1.5" /></Svg>
export const IconUp = (p: P) => <Svg {...p}><path d="M6 14.5l6-6 6 6" /></Svg>
export const IconDown = (p: P) => <Svg {...p}><path d="M6 9.5l6 6 6-6" /></Svg>
export const IconSwap = (p: P) => <Svg {...p}><path d="M4 8.5h15M15.5 5 19 8.5 15.5 12M20 15.5H5M8.5 12 5 15.5 8.5 19" /></Svg>
export const IconMore = (p: P) => <Svg {...p}><path d="M6 12h.01M12 12h.01M18 12h.01" strokeWidth="2.6" /></Svg>
export const IconEdit = (p: P) => <Svg {...p}><path d="m4.5 19.5 1-4.2L16 4.8a1.9 1.9 0 0 1 2.7 0l.5.5a1.9 1.9 0 0 1 0 2.7L8.7 18.5l-4.2 1Z" /><path d="m14.3 6.5 3.2 3.2" /></Svg>
export const IconClock = (p: P) => <Svg {...p}><circle cx="12" cy="12" r="8.5" /><path d="M12 7.5V12l3 2" /></Svg>
