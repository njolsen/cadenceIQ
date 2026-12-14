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
