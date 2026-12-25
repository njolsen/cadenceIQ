// Race options shared by the season modal and the calendar's event form.
export const RACE_EVENT_TYPES = ['Crit', 'Road Race', 'Time Trial', 'Gran Fondo', 'Other']
export const RACE_PRIORITIES = ['A Race', 'B Race', 'C Race']

// Whole days from `from` to `date` ('YYYY-MM-DD' both; 0 = same day, negative = past). One
// count for the calendar header and the Season list, so they always agree (CIQ-291); both
// ends are taken at noon, so a clock change in between never moves it.
export function daysUntil(date, from) {
  return Math.round((new Date(`${date}T12:00:00`) - new Date(`${from}T12:00:00`)) / 864e5)
}

// The next race on or after `day` ('YYYY-MM-DD'), with how many days away it is
// (0 = that day), or null. Shared by the Overview's Today's plan and the calendar's Today strip.
export function nextRace(races, day) {
  return (races ?? [])
    .filter(r => r.date && r.date >= day)
    .map(r => ({ ...r, days: daysUntil(r.date, day) }))
    .sort((a, b) => a.days - b.days)[0] ?? null
}
