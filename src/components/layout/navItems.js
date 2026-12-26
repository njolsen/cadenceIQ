// The three main pages: the website's top nav and the iPhone app's bottom tabs (CIQ-306).
// label: the top nav's words; short: the tab bar's and the app's top bar title.
export const NAV_ITEMS = [
  { to: '/athlete',   label: 'Athlete',   short: 'Athlete' },
  { to: '/social',    label: 'Social',    short: 'Social' },
  { to: '/equipment', label: 'My Garage', short: 'Garage' },
]

// The app's top bar title for a path: the page's name, My Garage in full.
export function pageTitle(pathname) {
  const item = NAV_ITEMS.find(i => pathname === i.to || pathname.startsWith(`${i.to}/`))
  return item?.label ?? ''
}
