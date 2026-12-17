// The season plan (CIQ-36): base, build, peak and taper blocks laid out backward from each
// A race, with a target training load (TSS) per week. Pure; computed from the season, the
// races and the rider's settings every time, so it re-plans whenever a race is added, moved,
// removed or changes priority. Only the settings and per-week edits are saved (seasons.plan).
import { addDays } from '../../../lib/pmc'
import { weekStart } from '../overview/recap'

// Weeks run Monday to Sunday, like the calendar.
export const PLAN_DEFAULTS = { buildWeeks: 8, peakWeeks: 2, taperWeeks: 1 }
export const PLAN_LIMITS = { buildWeeks: [0, 12], peakWeeks: [0, 4], taperWeeks: [0, 3] }

// Each phase's share of the usual week. Base and build climb over three weeks, then ease
// off for one (3:1); recovery-week multipliers are applied on top.
export const PHASES = {
  base:       { label: 'Base',       focus: 'Endurance, lots of Z2',         ramp: [0.85, 0.9, 0.95] },
  build:      { label: 'Build',      focus: 'Threshold and VO2 intervals',   ramp: [1.0, 1.05, 1.1] },
  peak:       { label: 'Peak',       focus: 'Race-specific efforts, sharp',  ramp: [1.05, 0.95] },
  taper:      { label: 'Taper',      focus: 'Less volume, keep some intensity', ramp: [0.7, 0.6, 0.6] },
  race:       { label: 'Race week',  focus: 'Openers, then race',            ramp: [0.5] },
  recovery:   { label: 'Recovery',   focus: 'Easy riding after the A race',  ramp: [0.5] },
  transition: { label: 'Transition', focus: 'Off-season: ride for fun',      ramp: [0.5] },
}
// Blocks are categories, not status: blues and greys, the race week pink (races are pink).
export const PHASE_COLORS = {
  base: 'rgb(var(--rgb-faint) / 0.55)',
  build: 'rgb(var(--rgb-blue) / 0.55)',
  peak: 'var(--color-blue)',
  taper: 'rgb(var(--rgb-blue) / 0.25)',
  race: 'var(--color-pink)',
  recovery: 'rgb(var(--rgb-ink) / 0.10)',
  transition: 'rgb(var(--rgb-ink) / 0.10)',
}

export const EASE_OFF = 0.65 // every 4th week of base and build
const B_RACE = 0.85 // a week with a B race (outside taper / race week)

const days = (a, b) => Math.round((new Date(`${b}T12:00:00`) - new Date(`${a}T12:00:00`)) / 864e5)
const weeksBetween = (a, b) => Math.round(days(a, b) / 7)
const round5 = n => Math.round(n / 5) * 5

function clampSetting(value, key) {
  const [lo, hi] = PLAN_LIMITS[key]
  const n = Math.round(Number(value))
  return Number.isFinite(n) ? Math.min(Math.max(n, lo), hi) : PLAN_DEFAULTS[key]
}

// The saved settings with defaults filled in and out-of-range values clamped.
// weeklyTss: the rider's usual week, or null (then the plan has blocks but no targets).
export function planSettings(saved = {}) {
  const s = saved ?? {}
  const weekly = Number(s.weeklyTss)
  return {
    weeklyTss: s.weeklyTss != null && Number.isFinite(weekly) && weekly > 0 ? Math.round(weekly) : null,
    buildWeeks: clampSetting(s.buildWeeks ?? PLAN_DEFAULTS.buildWeeks, 'buildWeeks'),
    peakWeeks: clampSetting(s.peakWeeks ?? PLAN_DEFAULTS.peakWeeks, 'peakWeeks'),
    taperWeeks: clampSetting(s.taperWeeks ?? PLAN_DEFAULTS.taperWeeks, 'taperWeeks'),
    overrides: s.overrides && typeof s.overrides === 'object' ? s.overrides : {},
  }
}

// The weeks before an A race's week, split from the race backward: taper, then peak, then
// build, and base gets what's left. Short gaps lose base first, then build, then peak.
function splitRun(n, settings) {
  const taper = Math.min(settings.taperWeeks, n)
  const peak = Math.min(settings.peakWeeks, n - taper)
  const build = Math.min(settings.buildWeeks, n - taper - peak)
  const base = n - taper - peak - build
  return [...Array(base).fill('base'), ...Array(build).fill('build'), ...Array(peak).fill('peak'), ...Array(taper).fill('taper')]
}

// seasonPlan({ season: { start, end, plan }, races }) →
//   { status: 'ok' | 'no-season' | 'no-a-race', settings, aRaces,
//     weeks: [{ start (Monday), end, phase, label ('Build 2'), focus, blockWeek, blockWeeks,
//               easeOff, tss (target, or null without weeklyTss), planned (before edits),
//               edited, races: [{ id, name, priority, date }], goal: { id, name, date } }],
//     blocks: [{ phase, label, start, end, weeks, goal }] }
// Only weeks inside the season are returned. A races are races with priority 'A Race' inside
// the season; B races ease the week off a little. Edits (settings.overrides: { Monday: tss })
// replace a week's target; edits for weeks outside the plan are ignored.
export function seasonPlan({ season, races = [] }) {
  const settings = planSettings(season?.plan)
  if (!season?.start || !season?.end) return { status: 'no-season', settings, aRaces: [], weeks: [], blocks: [] }
  const first = weekStart(season.start)
  const last = weekStart(season.end)
  const inSeason = (races ?? []).filter(r => r.date && r.date >= season.start && r.date <= season.end)
  const aRaces = inSeason.filter(r => r.priority === 'A Race').sort((a, b) => a.date.localeCompare(b.date))
  if (!aRaces.length) return { status: 'no-a-race', settings, aRaces, weeks: [], blocks: [] }

  // Phase per week, as an array from `first`. Run-up weeks start before the season when the
  // first A race is close to its start; those are dropped at the end.
  const count = weeksBetween(first, last) + 1
  const raceWeeks = []
  for (const r of aRaces) {
    const i = weeksBetween(first, weekStart(r.date))
    if (raceWeeks.at(-1)?.i !== i) raceWeeks.push({ i, race: r }) // two A races in a week: one race week
  }
  // The run-up to the first A race starts from the season's first week, or earlier when the
  // season is shorter than a full build (those weeks are cut off below).
  const full = settings.buildWeeks + settings.peakWeeks + settings.taperWeeks
  let from = Math.min(0, raceWeeks[0].i - full)
  const phases = new Map()
  const goals = new Map()
  raceWeeks.forEach(({ i, race }, k) => {
    // After the previous A race: one recovery week, unless the gap is too short for it.
    if (k > 0 && i - from >= 3) { phases.set(from, 'recovery'); from += 1 }
    splitRun(i - from, settings).forEach((p, k) => { phases.set(from + k, p); goals.set(from + k, race) })
    phases.set(i, 'race'); goals.set(i, race)
    from = i + 1
  })
  if (from < count) { phases.set(from, 'recovery'); from += 1 }
  for (let i = from; i < count; i++) phases.set(i, 'transition')

  // Number the weeks within each block and pick the targets.
  const weeks = []
  let run = null
  const ordered = [...phases.keys()].sort((a, b) => a - b)
  for (const i of ordered) {
    const phase = phases.get(i)
    const goal = goals.get(i) ?? null
    if (!run || run.phase !== phase || run.goal !== goal) run = { phase, goal, n: 0 }
    run.n += 1
    const start = addDays(first, i * 7)
    const end = addDays(start, 6)
    const weekRaces = inSeason.filter(r => r.date >= start && r.date <= end)
      .map(r => ({ id: r.id, name: r.name, priority: r.priority, date: r.date }))
    const { ramp } = PHASES[phase]
    const cycles = phase === 'base' || phase === 'build'
    const easeOff = cycles && run.n % 4 === 0
    let share = easeOff ? EASE_OFF : ramp[Math.min(cycles ? (run.n - 1) % 4 : run.n - 1, ramp.length - 1)]
    if (!['taper', 'race'].includes(phase) && weekRaces.some(r => r.priority === 'B Race')) share *= B_RACE
    const planned = settings.weeklyTss ? round5(settings.weeklyTss * share) : null
    const edit = Number(settings.overrides[start])
    const edited = settings.overrides[start] != null && Number.isFinite(edit) && edit >= 0
    weeks.push({
      i, start, end, phase, blockWeek: run.n, easeOff,
      tss: edited ? Math.round(edit) : planned, planned, edited, races: weekRaces,
      goal: goal ? { id: goal.id, name: goal.name, date: goal.date } : null,
      run,
    })
  }

  // Block lengths (now that each run is complete), labels, then drop weeks outside the season.
  for (const w of weeks) {
    w.blockWeeks = w.run.n
    w.label = PHASES[w.phase].label
    w.focus = PHASES[w.phase].focus
  }
  const shown = weeks.filter(w => w.i >= 0 && w.i < count).map(({ run: _run, i: _i, ...w }) => w)

  const blocks = []
  for (const w of shown) {
    const prev = blocks.at(-1)
    if (prev && prev.phase === w.phase && prev.goal?.id === w.goal?.id && prev.end === addDays(w.start, -1)) {
      prev.end = w.end; prev.weeks += 1
    } else blocks.push({ phase: w.phase, label: w.label, start: w.start, end: w.end, weeks: 1, goal: w.goal })
  }
  return { status: 'ok', settings, aRaces, weeks: shown, blocks }
}

// The plan's week holding `day`, or null.
export function planWeek(plan, day) {
  return plan?.weeks?.find(w => w.start <= day && day <= w.end) ?? null
}

// The rider's usual week: the average TSS of the last 6 full weeks (Monday to Sunday) before
// `day`'s week, from weeks with any riding. null with fewer than 2 such weeks.
export function usualWeek(rides, day) {
  const thisWeek = weekStart(day)
  const from = addDays(thisWeek, -42)
  const totals = new Map()
  for (const r of rides ?? []) {
    if (!r.date || r.date < from || r.date >= thisWeek) continue
    const w = weekStart(r.date)
    totals.set(w, (totals.get(w) ?? 0) + (Number(r.est_tss) || 0))
  }
  const ridden = [...totals.values()].filter(t => t > 0)
  if (ridden.length < 2) return null
  return round5(ridden.reduce((a, b) => a + b, 0) / ridden.length)
}

// Days until the next A race from `day` (0 = race day), with the race, or null.
export function nextARace(plan, day) {
  const r = plan?.aRaces?.find(a => a.date >= day)
  return r ? { ...r, days: days(day, r.date) } : null
}
