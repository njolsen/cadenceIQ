// A lactate step test on the trainer (CIQ-216): the protocol from the rider's FTP, and LT1 / LT2
// from the readings taken at the end of each step. Pure, no React; every number is here.
//   LT1: where lactate first rises LACTATE.LT1_RISE over the baseline (the lowest early reading).
//   LT2: the modified Dmax (Bishop 1998) on a cubic fitted to the readings, and the 4 mmol/L point
//   (OBLA) beside it; LT2 is the Dmax when it can be worked out, else 4 mmol/L.
// Watts and heart rate at a threshold are read off the readings by straight lines between steps.

export const LACTATE = {
  WARMUP_MIN: 10,
  WARMUP_SHARE: 0.5,    // warm-up at this share of FTP
  START_SHARE: 0.5,     // the first step at this share of FTP
  STEP_SHARE: 0.08,     // each step this share of FTP harder (about 20 W at 250 W)
  ROUND_W: 5,           // steps rounded to 5 W
  MIN_STEP_W: 10,
  STEP_MIN: 4,          // each step 4 minutes (lactate settles in 3–4)
  END_SHARE: 1.15,      // steps up to this share of FTP at most
  COOLDOWN_MIN: 10,
  COOLDOWN_SHARE: 0.4,
  ASK_S: 60,            // ask for the reading in the step's last minute
  STOP_MMOL: 4,         // past this, the rider can stop (one more step helps the Dmax)
  LT1_RISE: 0.5,        // mmol/L over the baseline
  DMAX_RISE: 0.4,       // the modified Dmax line starts before the first rise of this much between steps
  OBLA: 4,              // mmol/L
  MIN_POINTS_DMAX: 4,   // a cubic needs at least 4 readings
  MMOL_MIN: 0.3,
  MMOL_MAX: 25,
}

const roundTo = (n, step) => Math.round(n / step) * step

// FTP → the test: warm-up, steps [{ n, watts, min }], cool-down and the builder blocks the ride view
// rides (steady blocks at the exact share of FTP, so ERG holds each step's watts). null without FTP.
export function lactateProtocol(ftp) {
  if (!(ftp > 0)) return null
  const start = roundTo(ftp * LACTATE.START_SHARE, LACTATE.ROUND_W)
  const step = Math.max(LACTATE.MIN_STEP_W, roundTo(ftp * LACTATE.STEP_SHARE, LACTATE.ROUND_W))
  const steps = []
  for (let w = start; w <= ftp * LACTATE.END_SHARE; w += step) steps.push({ n: steps.length + 1, watts: w, min: LACTATE.STEP_MIN })
  const warmup = roundTo(ftp * LACTATE.WARMUP_SHARE, LACTATE.ROUND_W)
  const cooldown = roundTo(ftp * LACTATE.COOLDOWN_SHARE, LACTATE.ROUND_W)
  const block = (watts, min) => ({ type: 'steady', durationMin: min, ftpPct: watts / ftp * 100 })
  return {
    ftp, start, step, warmup, cooldown, steps,
    blocks: [block(warmup, LACTATE.WARMUP_MIN), ...steps.map(s => block(s.watts, s.min)), block(cooldown, LACTATE.COOLDOWN_MIN)],
  }
}

// The protocol in words, for My Lab and the ride's setup.
export function protocolText(p) {
  return [
    `Warm up ${LACTATE.WARMUP_MIN} minutes at ${p.warmup} W. Take a resting reading before you start if you like.`,
    `Then ${LACTATE.STEP_MIN}-minute steps from ${p.start} W, ${p.step} W harder each time, up to ${p.steps[p.steps.length - 1].watts} W. The trainer holds each step in ERG.`,
    `In the last minute of each step, prick your finger, read the meter and type the number in. Keep pedalling.`,
    `Stop once you read ${LACTATE.STOP_MMOL} mmol/L or more (one more step gives a better LT2) or when you can't hold the step, then cool down.`,
  ]
}

// The ride view: which test step a ride step is (ride step 0 is the warm-up) → { n, watts } or null.
export const testStep = (p, rideIndex) => (p && rideIndex >= 1 && rideIndex <= p.steps.length ? p.steps[rideIndex - 1] : null)

// A typed reading → mmol/L to 1 decimal, or null when it isn't one.
export function cleanMmol(v) {
  const n = Number(String(v ?? '').trim().replace(',', '.'))
  return Number.isFinite(n) && n >= LACTATE.MMOL_MIN && n <= LACTATE.MMOL_MAX ? Math.round(n * 10) / 10 : null
}

// Readings [{ watts, lactate, hr }] in order of watts, the ones with a lactate only.
const sorted = points => (points ?? []).filter(p => p.watts > 0 && p.lactate > 0).sort((a, b) => a.watts - b.watts)

// The value of `key` at watts w, by a straight line between the two readings around it.
function at(points, w, key) {
  const pts = points.filter(p => p[key] > 0)
  if (!pts.length) return null
  for (let i = 1; i < pts.length; i++) {
    const a = pts[i - 1], b = pts[i]
    if (w >= a.watts && w <= b.watts) return a[key] + (b[key] - a[key]) * (w - a.watts) / (b.watts - a.watts || 1)
  }
  return w < pts[0].watts ? pts[0][key] : pts[pts.length - 1][key]
}

// The watts where lactate first reaches `level`, by a straight line between steps; null if never.
export function wattsAtLactate(points, level) {
  const pts = sorted(points)
  for (let i = 0; i < pts.length; i++) {
    if (pts[i].lactate < level) continue
    if (i === 0) return pts[0].watts
    const a = pts[i - 1], b = pts[i]
    return a.watts + (b.watts - a.watts) * (level - a.lactate) / (b.lactate - a.lactate)
  }
  return null
}

// The cubic y = c0 + c1 x + c2 x² + c3 x³ that fits the points best (least squares). x in 100s of W
// to keep the numbers tame. → [c0, c1, c2, c3] or null.
export function fitCubic(points) {
  const pts = sorted(points)
  if (pts.length < LACTATE.MIN_POINTS_DMAX) return null
  const xs = pts.map(p => p.watts / 100), ys = pts.map(p => p.lactate)
  const m = Array.from({ length: 4 }, () => Array(5).fill(0))
  xs.forEach((x, k) => {
    for (let i = 0; i < 4; i++) {
      for (let j = 0; j < 4; j++) m[i][j] += x ** (i + j)
      m[i][4] += ys[k] * x ** i
    }
  })
  for (let c = 0; c < 4; c++) {          // Gaussian elimination with partial pivoting
    let best = c
    for (let r = c + 1; r < 4; r++) if (Math.abs(m[r][c]) > Math.abs(m[best][c])) best = r
    if (Math.abs(m[best][c]) < 1e-12) return null
    ;[m[c], m[best]] = [m[best], m[c]]
    for (let r = 0; r < 4; r++) {
      if (r === c) continue
      const f = m[r][c] / m[c][c]
      for (let k = c; k < 5; k++) m[r][k] -= f * m[c][k]
    }
  }
  return m.map((row, i) => row[4] / row[i])
}

export const cubicAt = (coef, watts) => coef.reduce((s, c, i) => s + c * (watts / 100) ** i, 0)

// The modified Dmax: on the fitted curve, the watts farthest from the straight line between the
// reading before the first rise of DMAX_RISE between steps and the last reading. null if it can't.
export function modifiedDmax(points) {
  const pts = sorted(points)
  const coef = fitCubic(pts)
  if (!coef) return null
  const i = pts.findIndex((p, k) => k > 0 && p.lactate - pts[k - 1].lactate >= LACTATE.DMAX_RISE)
  if (i < 1) return null
  const a = pts[i - 1], b = pts[pts.length - 1]
  if (b.watts <= a.watts) return null
  const slope = (b.lactate - a.lactate) / (b.watts - a.watts)
  let best = null
  for (let w = a.watts; w <= b.watts; w += 1) {
    const gap = slope * (w - a.watts) + a.lactate - cubicAt(coef, w) // line above the curve
    if (best == null || gap > best.gap) best = { watts: w, gap }
  }
  return best && best.gap > 0 ? best.watts : null
}

// Readings → { baseline, peak, lt1, lt2, obla, dmax, method, points } (each threshold { watts, hr,
// lactate } rounded, or null). resting = a reading before the test, if one was taken.
export function lactateResult(points, resting = null) {
  const pts = sorted(points)
  if (pts.length < 2) return null
  const early = pts.slice(0, Math.max(2, Math.ceil(pts.length / 2)))
  const baseline = Math.min(...early.map(p => p.lactate), ...(resting > 0 ? [resting] : []))
  const point = w => (w == null ? null : {
    watts: Math.round(w),
    hr: at(pts, w, 'hr') != null ? Math.round(at(pts, w, 'hr')) : null,
    lactate: Math.round(at(pts, w, 'lactate') * 10) / 10,
  })
  const lt1 = point(wattsAtLactate(pts, baseline + LACTATE.LT1_RISE))
  const obla = point(wattsAtLactate(pts, LACTATE.OBLA))
  const dmaxW = modifiedDmax(pts)
  const dmax = dmaxW != null ? point(dmaxW) : null
  const lt2 = dmax && (!lt1 || dmax.watts > lt1.watts) ? dmax : obla
  return {
    baseline: Math.round(baseline * 10) / 10,
    peak: Math.max(...pts.map(p => p.lactate)),
    lt1, lt2, obla, dmax,
    method: lt2 && lt2 === dmax ? 'dmax' : lt2 ? 'obla' : null,
    points: pts.map(p => ({ watts: p.watts, lactate: p.lactate, hr: p.hr ?? null })),
  }
}

// The result as a My Lab test (kind lactate, source cadenceiq): the numbers My Lab knows, the
// readings kept beside them, and a note saying how LT2 was found.
export function labTestFrom(result, date) {
  const r = result
  const results = {}
  if (r.lt1) { results.lt1Watts = r.lt1.watts; if (r.lt1.hr) results.lt1Hr = r.lt1.hr }
  if (r.lt2) { results.lt2Watts = r.lt2.watts; if (r.lt2.hr) results.lt2Hr = r.lt2.hr }
  results.baseline = r.baseline
  results.peakLactate = r.peak
  results.steps = r.points
  const lines = [
    `Step test in CadenceIQ. LT1: first rise ${LACTATE.LT1_RISE} mmol/L over the baseline (${r.baseline}).`,
    r.method === 'dmax' ? `LT2: modified Dmax${r.obla ? `; ${LACTATE.OBLA} mmol/L was at ${r.obla.watts} W` : ''}.` : r.method === 'obla' ? `LT2: ${LACTATE.OBLA} mmol/L.` : 'LT2: not reached.',
    'Steps: ' + r.points.map(p => `${p.watts} W ${p.lactate}${p.hr ? ` (${p.hr} bpm)` : ''}`).join(', '),
  ]
  return { kind: 'lactate', source: 'cadenceiq', date, name: 'Lactate step test', lab: '', results, notes: lines.join('\n') }
}
