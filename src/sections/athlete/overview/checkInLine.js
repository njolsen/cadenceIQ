// The folded How are you today? line: what's reported, then the day's booked hours.
import { STRESS_OPTIONS, ILLNESS_OPTIONS } from './readiness.js'

const reported = (options, value) => (value && value !== 'none' ? options.find(o => o.value === value)?.label : null)

export function checkInLine(day, bookedHours) {
  const stress = reported(STRESS_OPTIONS, day.stress)
  // 'major' is an injury saved before CIQ-189; it reads like 'severe'.
  const injury = day.injury && day.injury !== 'none' ? (day.injury === 'minor' ? 'Minor injury' : 'Major injury') : null
  const said = [stress && `${stress} stress`, injury, reported(ILLNESS_OPTIONS, day.illness)].filter(Boolean)
  return [said.length ? said.join(', ') : 'Nothing to report', bookedHours > 0 ? `${bookedHours} h booked` : null].filter(Boolean).join(' · ')
}

// Unfolds the check-in and scrolls to it (the body card's and the morning check-in's links).
export function openCheckIn(id) {
  const el = document.getElementById(id)
  if (!el) return
  el.open = true
  el.scrollIntoView({ behavior: 'smooth', block: 'start' })
}
