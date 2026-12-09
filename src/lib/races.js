// Race options shared by the season modal and the calendar's event form.
export const RACE_EVENT_TYPES = ['Crit', 'Road Race', 'Time Trial', 'Gran Fondo', 'Other']
export const RACE_PRIORITIES = ['A Race', 'B Race', 'C Race']

// The next race on or after `day` ('YYYY-MM-DD'), with how many days away it is
// (0 = that day), or null. Shared by the Overview's Today's plan and the calendar's Today strip.
export function nextRace(races, day) {
  const from = new Date(`${day}T12:00:00`)
  return (races ?? [])
    .filter(r => r.date && r.date >= day)
    .map(r => ({ ...r, days: Math.round((new Date(`${r.date}T12:00:00`) - from) / 864e5) }))
    .sort((a, b) => a.days - b.days)[0] ?? null
}
