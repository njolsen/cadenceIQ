// The Overview's recap of the day before (CIQ-77, trimmed to yesterday in CIQ-84): its rides,
// what was advised or picked, how it was followed and the recovery it led to. Pure; the story
// header (story.js yesterdayStory()) and the coach's take tell it. The week view moved to the
// week strip (weekStrip.js) and Analytics › Journal.

import { addDays } from '../../../lib/pmc'
import { actualDay, buildJournal } from '../../analytics/journal'
import { garminLabel } from '../../../lib/garmin'

// Monday of the week `iso` falls in.
export function weekStart(iso) {
  const weekday = new Date(`${iso}T12:00:00`).getDay() // 0 = Sunday
  return addDays(iso, -((weekday + 6) % 7))
}

// The dates recap() needs saved days and Whoop days for: the day before `day`, and `day`.
export const recapRange = day => ({ start: addDays(day, -1), end: day })

// How rested the rider is, from form (TSB).
export function formLabel(tsb) {
  if (tsb == null) return null
  if (tsb <= -30) return 'deep fatigue'
  if (tsb <= -10) return 'carrying fatigue'
  if (tsb < 5) return 'balanced'
  return 'fresh'
}

// recap({ rides, days, recoveries, day, liveRecovery }) →
//   { yesterday: { date, rides: [{ name, seconds, tss, tssEstimated, kind, intensityFactor, np, hr }], actual, advice,
//                  picked (the option picked, CIQ-79) | null, adherence, recovery, sleep } }
// day: the day the Overview shows (today, or an earlier day); rides: merged activities with
// date / moving_time_s / est_tss; days: saved schedule days; recoveries: { date: Whoop day }.
// liveRecovery: today's live Whoop values, used for `day` when nothing is saved for it yet.
export function recap({ rides = [], days = [], recoveries = {}, day, liveRecovery = null }) {
  const yDate = addDays(day, -1)
  const recov = { ...recoveries }
  if (!recov[day] && liveRecovery?.recovery != null) recov[day] = { recovery: liveRecovery.recovery, sleep: liveRecovery.sleep ?? null }

  const { start } = recapRange(day)
  const rows = buildJournal({ days, recoveries: recov, rides, start, end: day })
  const rowBy = Object.fromEntries(rows.map(r => [r.date, r]))

  // Yesterday: its rides, what was advised, and the recovery it led to this morning.
  const yRides = rides.filter(r => r.date === yDate)
  const yRow = rowBy[yDate]
  const yesterday = {
    date: yDate,
    rides: yRides.map(r => ({
      name: r.name, seconds: r.moving_time_s || 0, tss: Math.round(r.est_tss || 0), tssEstimated: Boolean(r.tss_estimated), kind: actualDay([r]).kind,
      // Measured power only: an estimated ride has no real IF or NP.
      intensityFactor: !r.tss_estimated && r.intensity_factor ? r.intensity_factor : null,
      np: !r.tss_estimated && r.normalized_power ? Math.round(r.normalized_power) : null,
      hr: r.heart_rate ? Math.round(r.heart_rate) : null,
      garmin: garminLabel(r), // Garmin's attribution (CIQ-114), or null
    })),
    actual: actualDay(yRides),
    advice: yRow?.target?.label ?? null,     // the option picked, else the advice
    picked: yRow?.target?.option ?? null,
    adherence: yRow?.adherence ?? null,
    recovery: recov[day]?.recovery ?? null,
    sleep: recov[day]?.sleep ?? null,
  }
  return { yesterday }
}
