import { addDays } from '../../lib/pmc'

// "Did that upgrade make me faster?" as a guided test (CIQ-195). Speed on ordinary rides moves
// with the route, wind, temperature, drafting and fitness far more than with a part, so the
// app never judges a change from them. Instead the rider picks one course (a loop or a climb),
// rides it the same way 2–3 times before the change and again after, and notes the wind and
// temperature; only those runs are compared, power-matched when every run has power.
// Every number is here.
export const TEST = {
  WINDOW_DAYS: 56,     // runs count from 8 weeks before the change to 8 weeks after
  MIN_RUNS: 2,         // per side, for any verdict
  GOOD_RUNS: 3,        // per side, what the protocol asks for
  MIN_MINUTES: 3,      // a short climb still counts
  DIST_TOL: 0.05,      // a run's distance within 5% of the course's
  CLIMB_TOL: 0.25,     // and its climbing within 25% (or 20 m)
  CLIMB_ABS_M: 20,
  NOISE_FLOOR: 0.005,  // run-to-run spread is never taken as under 0.5% of speed
  POWER_GAP: 0.03,     // sides' power more than 3% apart: say so
  TEMP_GAP: 8,         // sides' average temperature more than 8 °C apart: say so
  // Speed against power: on the flat, air drag makes power go with speed cubed; up a steep
  // climb, gravity makes it go with speed. So speed is matched to the same power with
  // speed × (power the same ÷ power ridden) ^ exponent.
  EXPONENT: { loop: 1 / 3, climb: 1 },
}

export const COURSE_KINDS = [
  { value: 'loop', label: 'A flat or rolling loop', hint: 'Best for aero parts: wheels, helmet, position, clothing.' },
  { value: 'climb', label: 'A climb', hint: 'Best for weight: wheels, a lighter bike or parts.' },
]
export const PACING = [
  { value: 'power', label: 'Same power', hint: 'Hold one target wattage. The fairest test.' },
  { value: 'hr', label: 'Same heart rate', hint: 'Without a power meter: hold one heart rate.' },
  { value: 'feel', label: 'Same effort by feel', hint: 'The weakest test: effort by feel drifts day to day.' },
]
export const WIND = [
  { value: 'calm', label: 'Calm' },
  { value: 'light', label: 'Light' },
  { value: 'strong', label: 'Strong' },
]

// The protocol, written for the rider.
export function protocolSteps(course = {}) {
  const pace = course.pacing === 'power' && course.target ? `at ${course.target} W`
    : course.pacing === 'hr' && course.target ? `at ${course.target} bpm`
    : 'at the same steady effort'
  return [
    course.kind === 'climb' ? 'Pick one climb you can ride without stopping, with no junctions on it.' : 'Pick one loop or out-and-back you can ride without stopping, with little traffic.',
    `Ride it ${TEST.GOOD_RUNS} times before the change and ${TEST.GOOD_RUNS} after, ${pace}, on different days.`,
    'Same bike setup apart from the change, same clothes, same tyre pressure. Ride alone: no drafting.',
    'Warm up the same way each time, and ride when the wind is calm or light.',
    'After each run, tick its ride here and note the wind and temperature.',
  ]
}

const num = v => (v == null || v === '' || Number.isNaN(Number(v)) ? null : Number(v))
const clip = (s, n) => String(s ?? '').trim().slice(0, n)
const oneOf = (v, list, fallback) => (list.some(o => o.value === v) ? v : fallback)

// What's saved: { name, kind, pacing, target }.
export function cleanCourse(c = {}) {
  const target = num(c.target)
  return {
    name: clip(c.name, 60),
    kind: oneOf(c.kind, COURSE_KINDS, 'loop'),
    pacing: oneOf(c.pacing, PACING, 'power'),
    target: target && target > 0 && target < 2000 ? Math.round(target) : null,
  }
}

// What's saved per run: [{ ride, side, wind, tempC, note }], one per ride.
export function cleanRuns(runs = []) {
  const seen = new Set()
  const out = []
  for (const r of runs) {
    const ride = clip(r?.ride, 120)
    if (!ride || seen.has(ride) || !['before', 'after'].includes(r.side)) continue
    seen.add(ride)
    const t = num(r.tempC)
    out.push({
      ride, side: r.side,
      wind: oneOf(r.wind, WIND, null),
      tempC: t != null && t > -30 && t < 55 ? Math.round(t) : null,
      note: clip(r.note, 140),
    })
  }
  return out.slice(0, 40)
}

// One ride (from assignRides()) → what a run reads, or null for an indoor or unusable ride.
export function runNumbers(ride) {
  const s = num(ride?.moving_time_s)
  const m = num(ride?.distance_m)
  if (!ride || ride.indoor || !s || s < TEST.MIN_MINUTES * 60 || !m) return null
  return {
    id: ride.id,
    date: ride.date,
    km: m / 1000,
    seconds: s,
    kmh: (m / 1000) / (s / 3600),
    climbM: num(ride.elevation_gain_m),
    power: num(ride.avg_power) || null,
    hr: num(ride.avg_hr) || null,
  }
}

const median = xs => {
  const s = [...xs].sort((a, b) => a - b)
  return s.length ? (s.length % 2 ? s[(s.length - 1) / 2] : (s[s.length / 2 - 1] + s[s.length / 2]) / 2) : null
}

// The course as ridden: the median distance and climbing of the runs ticked so far.
export function courseShape(runRides) {
  const xs = runRides.filter(Boolean)
  if (!xs.length) return null
  const climbs = xs.map(x => x.climbM).filter(v => v != null)
  return { km: median(xs.map(x => x.km)), climbM: climbs.length ? median(climbs) : null }
}

// Does a ride look like the course? (distance within DIST_TOL, climbing within CLIMB_TOL or CLIMB_ABS_M)
export function matchesCourse(x, shape) {
  if (!shape || !x) return true
  if (Math.abs(x.km - shape.km) > shape.km * TEST.DIST_TOL) return false
  if (shape.climbM == null || x.climbM == null) return true
  return Math.abs(x.climbM - shape.climbM) <= Math.max(TEST.CLIMB_ABS_M, shape.climbM * TEST.CLIMB_TOL)
}

// Which side of the change a ride falls on, or null outside the window or on the day itself.
export function sideOf(date, changeDate) {
  if (!date || date === changeDate) return null
  if (date < changeDate) return date >= addDays(changeDate, -TEST.WINDOW_DAYS) ? 'before' : null
  return date <= addDays(changeDate, TEST.WINDOW_DAYS) ? 'after' : null
}

// The rides that could be a run, newest first: outdoor, inside the window, on the bike (a new
// bike: any other bike before, this one after), and like the course once a run is ticked.
// → [{ ...runNumbers, side, picked, likeCourse }]
export function runCandidates(change, rides, runs = []) {
  const picked = new Set(runs.map(r => r.ride))
  const all = rides.map(r => ({ r, x: runNumbers(r) })).filter(({ x }) => x)
  const shape = courseShape(all.filter(({ x }) => picked.has(x.id)).map(({ x }) => x))
  const out = []
  for (const { r, x } of all) {
    const side = sideOf(x.date, change.date)
    if (!side) continue
    const onBike = r.bikeId === change.bikeId
    if (change.kind === 'bike' ? (side === 'before' ? onBike : !onBike) : !onBike) continue
    out.push({ ...x, side, picked: picked.has(x.id), likeCourse: matchesCourse(x, shape) })
  }
  return out.sort((a, b) => b.date.localeCompare(a.date))
}

const mean = xs => (xs.length ? xs.reduce((a, b) => a + b, 0) / xs.length : null)
const sd = xs => {
  if (xs.length < 2) return 0
  const m = mean(xs)
  return Math.sqrt(xs.reduce((a, v) => a + (v - m) ** 2, 0) / (xs.length - 1))
}

// The test's answer. test: { course, runs, changeDate }; rides: assignRides() rows.
// → { status: 'empty' | 'running' | 'ready', sides, adjusted, diffPct, secondsSaved, z, verdict, notes }
// verdict (ready only): 'none' (within your run-to-run spread), 'maybe', 'likely' (about 2 standard errors).
export function testResult(test, rides) {
  const course = cleanCourse(test?.course)
  const byId = new Map(rides.map(r => [r.id, r]))
  const notes = []
  const used = []
  let missing = 0, windy = 0
  for (const run of cleanRuns(test?.runs)) {
    const x = runNumbers(byId.get(run.ride))
    if (!x) { missing += 1; continue }
    if (run.wind === 'strong') { windy += 1; continue }
    used.push({ ...run, ...x })
  }
  if (missing) notes.push(`${missing} run${missing === 1 ? "'s ride isn't" : "s' rides aren't"} in your saved rides any more, so ${missing === 1 ? "it's" : "they're"} left out.`)
  if (windy) notes.push(`${windy} run${windy === 1 ? '' : 's'} in strong wind left out: wind moves speed more than most parts.`)

  const shape = courseShape(used)
  const off = used.filter(u => !matchesCourse(u, shape)).length
  if (off) notes.push(`${off} run${off === 1 ? " doesn't" : "s don't"} match the course's distance or climbing: check ${off === 1 ? "it's" : "they're"} the same route.`)

  const before = used.filter(u => u.side === 'before')
  const after = used.filter(u => u.side === 'after')
  const count = { before: before.length, after: after.length }
  if (!used.length) return { status: 'empty', count, notes }
  if (before.length < TEST.MIN_RUNS || after.length < TEST.MIN_RUNS) return { status: 'running', count, notes, course: shape }

  // Power-matched speed when every run has power; else speed as ridden.
  const adjusted = used.every(u => u.power)
  const ref = adjusted ? mean(used.map(u => u.power)) : null
  const speedOf = u => (adjusted ? u.kmh * (ref / u.power) ** TEST.EXPONENT[course.kind] : u.kmh)
  const side = list => {
    const v = list.map(speedOf)
    const temps = list.map(u => u.tempC).filter(t => t != null)
    const powers = list.map(u => u.power).filter(Boolean)
    const hrs = list.map(u => u.hr).filter(Boolean)
    return { n: list.length, kmh: mean(v), sd: sd(v), power: mean(powers), hr: mean(hrs), tempC: mean(temps) }
  }
  const b = side(before), a = side(after)
  const floor = sp => Math.max(sp.sd, sp.kmh * TEST.NOISE_FLOOR)
  const se = Math.sqrt(floor(b) ** 2 / b.n + floor(a) ** 2 / a.n)
  const diff = a.kmh - b.kmh
  const z = Math.abs(diff) / se
  const verdict = z < 1 ? 'none' : z < 2 ? 'maybe' : 'likely'
  const km = shape.km
  const secondsSaved = (km / b.kmh - km / a.kmh) * 3600

  if (!adjusted && b.power && a.power && Math.abs(a.power - b.power) / b.power > TEST.POWER_GAP) {
    notes.push(`Your average power was ${Math.round(b.power)} W before and ${Math.round(a.power)} W after, so part of the gap is effort, not the change.`)
  }
  if (!adjusted && course.pacing !== 'power') notes.push('Without power on every run, the speeds are as ridden, not matched to the same effort.')
  if (b.tempC != null && a.tempC != null && Math.abs(a.tempC - b.tempC) >= TEST.TEMP_GAP) {
    notes.push(`It was ${Math.round(b.tempC)} °C before and ${Math.round(a.tempC)} °C after: warmer air is thinner and faster.`)
  }
  if (b.n < TEST.GOOD_RUNS || a.n < TEST.GOOD_RUNS) notes.push(`${TEST.GOOD_RUNS} runs each side make the answer firmer.`)

  return {
    status: 'ready', count, course: shape, adjusted, refPower: ref,
    sides: { before: b, after: a }, diffPct: (diff / b.kmh) * 100, secondsSaved, z, verdict, notes,
  }
}

// One sentence for the answer.
export function verdictText(result) {
  if (result.status !== 'ready') return null
  const pct = Math.abs(result.diffPct).toFixed(1)
  const dir = result.diffPct > 0 ? 'faster' : 'slower'
  if (result.verdict === 'none') return `No clear change: the ${pct}% gap is inside how much your runs vary on their own.`
  if (result.verdict === 'maybe') return `Maybe ${pct}% ${dir}, but it's close to how much your runs vary. Ride another run each side.`
  return `${pct}% ${dir} on this course${result.adjusted ? ' at the same power' : ''}: bigger than your runs vary on their own.`
}
