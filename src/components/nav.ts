import { IconCalendar, IconFocus, IconPlan, IconProjects, IconReview, IconToday } from './icons'

/** The screens of the app, in the order of the navigation. The number keys 1–6 follow this order. */
export const NAV = [
  { key: 'day', href: '/app/', Icon: IconToday },
  { key: 'plan', href: '/app/plan/', Icon: IconPlan },
  { key: 'calendar', href: '/app/calendar/', Icon: IconCalendar },
  { key: 'focus', href: '/app/focus/', Icon: IconFocus },
  { key: 'review', href: '/app/review/', Icon: IconReview },
  { key: 'projects', href: '/app/projects/', Icon: IconProjects },
] as const

export type NavKey = (typeof NAV)[number]['key']
