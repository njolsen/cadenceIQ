// The iPhone Shortcut that sends Apple Health days to CadenceIQ (CIQ-168). Apple Health has no
// web API, so the rider builds this once in the Shortcuts app; these are the steps the Settings
// card shows. The field names are what server/appleHealth.cjs reads (appleDayRow()).

export const SHORTCUT_FIELDS = [
  { field: 'date', what: 'Today, as yyyy-MM-dd (Format Date → Custom)' },
  { field: 'hrv', what: 'Heart Rate Variability, last night (average)' },
  { field: 'restingHr', what: 'Resting Heart Rate, the latest' },
  { field: 'sleepMinutes', what: 'Sleep Analysis asleep time, last night (total minutes)' },
  { field: 'activeCalories', what: 'Active Energy, yesterday (total kcal)' },
  { field: 'restingCalories', what: 'Resting Energy, yesterday (total kcal)' },
]

export const SHORTCUT_STEPS = [
  'In the Shortcuts app, make a new shortcut called CadenceIQ health.',
  'For each value below, add Find Health Samples (the type, Start Date in the last 1 day) and Calculate Statistics (average or sum) or Get Details (latest), as noted.',
  'Add Get Contents of URL: the address below, Method POST, a header Authorization with the value Bearer and your key (a space between), and Request Body JSON with the fields below.',
  'Run it once: CadenceIQ shows the day as received here.',
  'In Automation, add a Personal Automation (When my alarm is stopped, or a time each morning) that runs the shortcut, with Run Immediately on.',
]

// The Authorization header's value.
export const bearer = key => `Bearer ${key}`
