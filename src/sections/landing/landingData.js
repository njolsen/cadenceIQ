// The landing page's illustrations (CIQ-41): example numbers, shown with an "Example" label,
// never a rider's data. Wear and the season use the app's own colour meanings.

export const EXAMPLE_PARTS = [
  { name: 'Chain', status: '80% worn', pct: 80, level: 'medium' },
  { name: 'Rear tyre', status: 'Past its limit', pct: 100, level: 'bad' },
  { name: 'Cassette', status: '34% worn', pct: 34, level: 'good' },
  { name: 'Brake pads', status: '55% worn', pct: 55, level: 'good' },
]

// The recovery card's seven mornings (an example, ending on today's 72).
export const EXAMPLE_RECOVERY = [58, 64, 49, 61, 68, 66, 72]

// 36 weeks, January to September: weekly hours, with three race weeks.
const HOURS = [7, 8, 9, 6, 9, 10, 11, 7, 10, 11, 12, 8, 11, 12, 6, 10, 12, 13, 8, 12, 13, 14, 10, 5, 8, 10, 11, 7, 10, 11, 6, 9, 8, 9, 5, 4]
const RACE_WEEKS = new Set([14, 23, 30])
export const EXAMPLE_WEEKS = HOURS.map((h, i) => ({ height: Math.round((h / 14) * 100), race: RACE_WEEKS.has(i) }))
export const SEASON_MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep']

// This week's stage and the today bar, as the Overview shows them (CIQ-237, CIQ-241).
// zone: the session's main zone (the app's --zone-* colours); rest days have none.
export const EXAMPLE_WEEK = [
  { day: 'Mon', session: 'Rest', height: 8 },
  { day: 'Tue', session: 'Sweet spot', height: 62, zone: 4, ridden: true, recovery: 74 },
  { day: 'Wed', session: 'Easy', height: 40, zone: 2, ridden: true, recovery: 61 },
  { day: 'Thu', session: 'Hard', height: 76, zone: 4, today: true, recovery: 41 },
  { day: 'Fri', session: 'Rest', height: 8 },
  { day: 'Sat', session: 'Long', height: 88, zone: 2 },
  { day: 'Sun', session: 'Tempo', height: 52, zone: 3 },
]
export const EXAMPLE_CALL = {
  today: 'Threshold 3×10 · 1 h 15 min',
  line: 'More tired than usual: recovery is 41, below your usual 63.',
  offer: 'Tempo 2×15 · 1 h instead',
}
