/** The screens of the app, in the order of the top navigation. */
export const NAV = [
  { key: 'home', href: '/app/' },
  { key: 'plan', href: '/app/plan/' },
  { key: 'calendar', href: '/app/calendar/' },
  { key: 'focus', href: '/app/focus/' },
  { key: 'missions', href: '/app/missions/' },
] as const

export type NavKey = (typeof NAV)[number]['key']
