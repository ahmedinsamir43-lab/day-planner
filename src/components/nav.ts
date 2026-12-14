import { IconCalendar, IconCollections, IconFocus, IconPlan, IconProjects, IconReview, IconToday } from './icons'

/** The screens of the app, in the order of the navigation. The number keys 1–7 follow this order. */
export const NAV = [
  { key: 'day', href: '/app/', Icon: IconToday },
  { key: 'plan', href: '/app/plan/', Icon: IconPlan },
  { key: 'calendar', href: '/app/calendar/', Icon: IconCalendar },
  { key: 'focus', href: '/app/focus/', Icon: IconFocus },
  { key: 'review', href: '/app/review/', Icon: IconReview },
  { key: 'projects', href: '/app/projects/', Icon: IconProjects },
  { key: 'collections', href: '/app/collections/', Icon: IconCollections },
] as const

export type NavKey = (typeof NAV)[number]['key']
