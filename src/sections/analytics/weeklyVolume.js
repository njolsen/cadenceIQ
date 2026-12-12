import { toIsoDate } from '../../lib/dates'

// The Performance tab's weekly volume: every Monday-to-Sunday week from the one holding the
// range's first day through this week, with the rides' TSS (est_tss, from lib/tss.js via the
// loaded rides), hours (moving time) and ride count. Weeks without rides are kept as 0, so a
// gap reads as a gap. activities: the loaded rides ({ date, est_tss, moving_time_s }).
export function weeklyVolume(activities, days, today = new Date()) {
  const monday = d => {
    const m = new Date(d.getFullYear(), d.getMonth(), d.getDate(), 12)
    m.setDate(m.getDate() - ((m.getDay() + 6) % 7))
    return m
  }
  const start = new Date(today.getFullYear(), today.getMonth(), today.getDate(), 12)
  start.setDate(start.getDate() - days + 1)
  const weeks = new Map()
  for (let d = monday(start), end = monday(today); d <= end; d.setDate(d.getDate() + 7)) {
    weeks.set(toIsoDate(d), { week: toIsoDate(d), label: d.toLocaleDateString('en-US', { month: 'short', day: 'numeric' }), tss: 0, hours: 0, rides: 0 })
  }
  const first = toIsoDate(start), last = toIsoDate(today)
  for (const a of activities) {
    if (!a.date || a.date < first || a.date > last) continue
    const w = weeks.get(toIsoDate(monday(new Date(`${a.date}T12:00:00`))))
    if (!w) continue
    w.tss += Number(a.est_tss) || 0
    w.hours += (Number(a.moving_time_s) || 0) / 3600
    w.rides += 1
  }
  return [...weeks.values()].map(w => ({ ...w, tss: Math.round(w.tss), hours: +w.hours.toFixed(1) }))
}
