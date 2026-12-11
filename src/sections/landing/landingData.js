// The landing page's illustrations (CIQ-41): example numbers, shown with an "Example" label,
// never a rider's data. Wear and the season use the app's own colour meanings.

export const EXAMPLE_PARTS = [
  { name: 'Chain', status: '80% worn', pct: 80, level: 'medium' },
  { name: 'Rear tyre', status: 'Past its limit', pct: 100, level: 'bad' },
  { name: 'Cassette', status: '34% worn', pct: 34, level: 'good' },
  { name: 'Brake pads', status: '55% worn', pct: 55, level: 'good' },
]

// 36 weeks, January to September: weekly hours, with three race weeks.
const HOURS = [7, 8, 9, 6, 9, 10, 11, 7, 10, 11, 12, 8, 11, 12, 6, 10, 12, 13, 8, 12, 13, 14, 10, 5, 8, 10, 11, 7, 10, 11, 6, 9, 8, 9, 5, 4]
const RACE_WEEKS = new Set([14, 23, 30])
export const EXAMPLE_WEEKS = HOURS.map((h, i) => ({ height: Math.round((h / 14) * 100), race: RACE_WEEKS.has(i) }))
export const SEASON_MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep']

// Today's three choices, as the Overview shows them (CIQ-83).
export const EXAMPLE_CHOICES = [
  { role: 'Easier', title: 'Endurance', time: '1 h', tss: 45 },
  { role: 'Plan says', title: 'Sweet spot 3×12', time: '1 h 30', tss: 88, pick: true },
  { role: 'Push yourself', title: 'Sweet spot 4×12', time: '1 h 45', tss: 105 },
]
