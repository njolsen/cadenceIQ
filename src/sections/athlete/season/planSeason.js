import { addDays } from '../../../lib/pmc'
import { PHASES } from './seasonPlan'

// While a training plan is active, it is the season's plan (CIQ-222): the calendar header, its
// week strip, the season's Plan tab, the Total column, race forecasts and readiness read its
// phases and week targets instead of the blocks laid back from A races, so there's one plan on
// screen, not two. planSeason() gives the same shape as seasonPlan() (weeks, blocks, aRaces),
// from the plan's start date in 7-day steps for its weeksCount weeks.

// A phase's name → one of seasonPlan's PHASES, for its colour and the readiness form line.
// Names outside these (a file's 'Block 2') count as base.
const PHASE_WORDS = [
  ['race', /race|event/i], ['taper', /taper/i], ['peak', /peak|sharpen/i], ['recovery', /recover|rest|deload/i],
  ['transition', /transition|off.?season/i], ['build', /build|specific|intens/i], ['base', /base|prep|foundation|endurance/i],
]
export function phaseKey(name) {
  return PHASE_WORDS.find(([, re]) => re.test(name ?? ''))?.[0] ?? 'base'
}

// plan: plansApi shape; races: the season's races (A races and each week's races).
// → { status: 'ok', source: 'plan', settings: null, aRaces, weeks, blocks }
export function planSeason({ plan, races = [] }) {
  const aRaces = races.filter(r => r.priority === 'A Race').sort((a, b) => a.date.localeCompare(b.date))
  const goal = races.find(r => r.id === plan.goalRaceId) ?? null
  const phases = plan.phases ?? []
  const weeks = []
  for (let n = 1; n <= plan.weeksCount; n++) {
    const start = addDays(plan.startDate, (n - 1) * 7)
    const end = addDays(start, 6)
    const p = phases.find(x => n >= x.startWeek && n <= x.endWeek) ?? null
    const key = p ? phaseKey(p.name) : 'base'
    const target = plan.weeks?.find(w => w.week === n)?.tssTarget
    const tss = target != null && Number.isFinite(Number(target)) ? Math.round(Number(target)) : null
    weeks.push({
      start, end, planWeek: n, phase: key, label: p?.name || PHASES[key].label, focus: p?.focus || PHASES[key].focus,
      blockWeek: p ? n - p.startWeek + 1 : n, blockWeeks: p ? p.endWeek - p.startWeek + 1 : plan.weeksCount,
      easeOff: key === 'recovery', tss, planned: tss, edited: false,
      races: races.filter(r => r.date >= start && r.date <= end),
      goal: goal ? { id: goal.id, name: goal.name, date: goal.date } : null,
    })
  }
  const blocks = []
  for (const w of weeks) {
    const prev = blocks.at(-1)
    if (prev && prev.label === w.label && prev.end === addDays(w.start, -1)) { prev.end = w.end; prev.weeks += 1 }
    else blocks.push({ phase: w.phase, label: w.label, start: w.start, end: w.end, weeks: 1, goal: w.goal })
  }
  return { status: weeks.length ? 'ok' : 'no-season', source: 'plan', settings: null, aRaces, weeks, blocks }
}
