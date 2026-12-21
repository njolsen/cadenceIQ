// The critical power test (CIQ-218): two all-out efforts, 3 and 12 minutes, with 30 minutes easy
// between, ridden in the ride view. The efforts are ridden free (no ERG: the rider sets the power),
// the easy parts in ERG. Critical power (CP) and W′ come from the two efforts' average power by
// the 2-parameter model: work = CP × time + W′, a straight line through the two efforts' work.
// Pure, no React.

export const CP = {
  WARMUP: [{ min: 10, share: 0.55 }, { min: 5, share: 0.7 }],  // easy, then a little harder
  BEFORE_MIN: 5, EASY_SHARE: 0.5,  // easy spinning before the first effort and between the two
  SHORT_MIN: 3,
  BETWEEN_MIN: 30,
  LONG_MIN: 12,
  COOLDOWN_MIN: 10, COOLDOWN_SHARE: 0.45,
  // The efforts' shape on the profile and the countdown before them (a guide, never held: no ERG).
  SHORT_GUIDE: 1.2,
  LONG_GUIDE: 1.02,
  MIN_RIDDEN: 0.9,   // an effort counts once 90% of its time was ridden
  W_PRIME_KJ: { min: 5, max: 40 },  // W′ outside this usually means an effort wasn't all out
}

const steady = (min, share) => ({ type: 'steady', durationMin: min, ftpPct: share * 100 })

// The test as builder blocks and which ride steps are the efforts (ridden free, without ERG).
// Needs no FTP: without one the whole ride is free and the easy parts are by feel.
export function cpProtocol() {
  const blocks = [
    ...CP.WARMUP.map(w => steady(w.min, w.share)),
    steady(CP.BEFORE_MIN, CP.EASY_SHARE),
    steady(CP.SHORT_MIN, CP.SHORT_GUIDE),
    steady(CP.BETWEEN_MIN, CP.EASY_SHARE),
    steady(CP.LONG_MIN, CP.LONG_GUIDE),
    steady(CP.COOLDOWN_MIN, CP.COOLDOWN_SHARE),
  ]
  const short = CP.WARMUP.length + 1
  const long = short + 2
  return {
    blocks,
    efforts: [{ n: 1, step: short, min: CP.SHORT_MIN }, { n: 2, step: long, min: CP.LONG_MIN }],
    free: [short, long],
    minutes: blocks.reduce((sum, b) => sum + b.durationMin, 0),
  }
}

export function protocolText(p) {
  const warm = CP.WARMUP.reduce((s, w) => s + w.min, 0) + CP.BEFORE_MIN
  return [
    `Warm up for ${warm} minutes, easy, a little harder in the middle.`,
    `${CP.SHORT_MIN} minutes all out. ERG goes off: you set the power. Go hard from the start and hold on.`,
    `${CP.BETWEEN_MIN} minutes easy spinning to recover.`,
    `${CP.LONG_MIN} minutes all out, ERG off again. Pace it evenly: the hardest you can hold for ${CP.LONG_MIN} minutes.`,
    `Cool down for ${CP.COOLDOWN_MIN} minutes. Your CP and W′ come out at the end (about ${p.minutes} minutes in all).`,
  ]
}

// Which effort the rider is in or heading to at `where` (stepAt()): { effort, now, next } or null.
export function effortAt(p, where) {
  const i = where?.step?.index
  if (i == null) return null
  const now = p.efforts.find(e => e.step === i) ?? null
  const next = p.efforts.find(e => e.step > i) ?? null
  return { now, next }
}

// One second of power into an effort's running total: { [step]: { sum, n } }.
export function addEffortSecond(totals, step, power) {
  if (step == null || !Number.isFinite(power)) return totals
  const t = totals[step] ?? { sum: 0, n: 0 }
  return { ...totals, [step]: { sum: t.sum + Math.max(0, power), n: t.n + 1 } }
}

export const effortAverage = t => (t?.n ? Math.round(t.sum / t.n) : null)

// An effort's average and seconds from the running totals, or null when it wasn't ridden enough.
export function effortResult(totals, effort) {
  const t = totals?.[effort.step]
  const need = effort.min * 60 * CP.MIN_RIDDEN
  if (!t?.n || t.n < need) return null
  return { watts: effortAverage(t), seconds: t.n }
}

// The 2-parameter model through two efforts { watts, seconds } → { cp, wPrimeKj, short, long,
// warning } or { error } when they can't give one (the shorter effort must be harder).
export function cpResult(short, long) {
  if (!short || !long) return { error: 'missing' }
  if (!(long.seconds > short.seconds) || !(short.watts > long.watts)) return { error: 'order' }
  const cp = (long.watts * long.seconds - short.watts * short.seconds) / (long.seconds - short.seconds)
  if (!(cp > 0)) return { error: 'order' }
  const wPrimeKj = Math.round((short.watts - cp) * short.seconds / 100) / 10
  const { min, max } = CP.W_PRIME_KJ
  const warning = wPrimeKj < min ? 'low' : wPrimeKj > max ? 'high' : null
  return { cp: Math.round(cp), wPrimeKj, short, long, warning }
}

export function warningText(warning) {
  if (warning === 'low') return `W′ under ${CP.W_PRIME_KJ.min} kJ usually means the ${CP.SHORT_MIN}-minute effort wasn't all out, or the ${CP.LONG_MIN}-minute one started too hard. Your CP may read high.`
  if (warning === 'high') return `W′ over ${CP.W_PRIME_KJ.max} kJ usually means the ${CP.LONG_MIN}-minute effort was held back. Your CP may read low.`
  return null
}

// A My Lab test from the result (source cadenceiq).
export function cpLabTest(result, date) {
  const { cp, wPrimeKj, short, long } = result
  return {
    kind: 'cp', source: 'cadenceiq', date, name: 'Critical power test', lab: '',
    results: { cpWatts: cp, wPrimeKj, p3Watts: short.watts, p12Watts: long.watts },
    notes: `Critical power test in CadenceIQ: ${CP.SHORT_MIN} min at ${short.watts} W and ${CP.LONG_MIN} min at ${long.watts} W (average power). CP and W′ from the 2-parameter model.`,
  }
}
