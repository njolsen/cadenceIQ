// The one TSS target for a Monday-to-Sunday week (CIQ-141), so the Overview's week strip,
// today's choices, the coach's take, the calendar's Total column and the season plan strip
// all measure the week against the same number. In order:
//   1. an uploaded / built training plan's target for the plan week holding that week;
//   2. the season plan's target for the week (CIQ-36);
//   3. the week's planned sessions added up (plannedTss), when there are any.
// → { tss, source: 'plan' | 'season' | 'planned', label } | null. Pure.

import { addDays } from '../../../lib/pmc'

const daysBetween = (a, b) => Math.round((new Date(`${b}T12:00:00`) - new Date(`${a}T12:00:00`)) / 864e5)
const num = v => (v != null && v !== '' && Number.isFinite(Number(v)) ? Math.round(Number(v)) : null)

// The training plan's week (1-based) holding a calendar week, judged by its Thursday, so a
// plan that starts mid-week still lines up with the week most of it falls in; null outside.
export function planWeekOf(plan, monday) {
  if (!plan?.startDate) return null
  const n = Math.floor(daysBetween(plan.startDate, addDays(monday, 3)) / 7) + 1
  return n >= 1 && n <= (plan.weeksCount ?? 0) ? n : null
}

// How the target reads after a number: 'Build 3 target', 'plan target', 'planned'.
export const targetWords = t => (t.source === 'planned' ? 'planned' : t.source === 'plan' ? 'plan target' : `${t.label} target`)

export function weekTarget({ monday, seasonWeeks = [], trainingPlan = null, plannedTss = null }) {
  const n = planWeekOf(trainingPlan, monday)
  const planTss = n ? num((trainingPlan.weeks ?? []).find(w => w.week === n)?.tssTarget) : null
  if (planTss != null) return { tss: planTss, source: 'plan', label: `Plan week ${n}` }
  const season = seasonWeeks.find(w => w.start === monday)
  if (season && num(season.tss) != null) {
    return { tss: num(season.tss), source: 'season', label: `${season.label}${season.phase === 'race' ? '' : ` ${season.blockWeek}`}` }
  }
  return plannedTss ? { tss: Math.round(plannedTss), source: 'planned', label: 'Planned' } : null
}
