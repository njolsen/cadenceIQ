// FTP tests (CIQ-138): which sessions are tests, and FTP from a test's result. Pure.

// A session that finds FTP: "FTP test", a ramp test, a 20-min or 2×8 test.
const FTP_TEST = /\bftp\b.*\btest|\btest\b.*\bftp\b|ramp\s*test|20\s*-?\s*min(ute)?s?\s*test|(2\s*[x×]\s*8|8\s*-?\s*min(ute)?s?)\s*test/i
export const isFtpTest = title => FTP_TEST.test(String(title ?? ''))

// Each test: what the rider enters and the share of it that is FTP.
export const FTP_TESTS = [
  { kind: 'ramp', label: 'Ramp test', input: 'Best 1-minute power', factor: 0.75 },
  { kind: '20min', label: '20-minute test', input: 'Average power over the 20 minutes', factor: 0.95 },
  { kind: '8min', label: '2 × 8-minute test', input: 'Average power of the two 8-minute efforts', factor: 0.9 },
]

// The test a session's title names; ramp when it doesn't say.
export function testKind(title) {
  const t = String(title ?? '').toLowerCase()
  if (/20\s*-?\s*min/.test(t)) return '20min'
  if (/2\s*[x×]\s*8|8\s*-?\s*min/.test(t)) return '8min'
  return 'ramp'
}

// The result in watts → FTP in whole watts, or null when it isn't a believable number.
export function ftpFromTest(kind, watts) {
  const test = FTP_TESTS.find(t => t.kind === kind)
  const w = Number(watts)
  if (!test || !Number.isFinite(w) || w < 50 || w > 2500) return null
  return Math.round(w * test.factor)
}

// The number a test asks for, read from a ride's saved best efforts (CIQ-146): ramp = best
// minute, 20 min = best 20 minutes, 2 × 8 = the average of the two best 8-minute efforts that
// don't overlap. null when the ride doesn't have it.
export function testResult(kind, efforts) {
  if (!efforts) return null
  if (kind === 'ramp') return efforts[60] ?? null
  if (kind === '20min') return efforts[1200] ?? null
  if (kind === '8min') return efforts['480x2'] ? Math.round((efforts['480x2'][0] + efforts['480x2'][1]) / 2) : null
  return null
}

// The day's rides → the best result for a test, and the ride it came from: { watts, ride } | null.
export function resultFromRides(kind, rides) {
  let best = null
  for (const ride of rides ?? []) {
    const watts = testResult(kind, ride?.best_efforts)
    if (watts != null && (!best || watts > best.watts)) best = { watts, ride }
  }
  return best
}
