// My Lab (CIQ-215): the rider's lab tests (and CadenceIQ's own: lactate CIQ-216, critical power CIQ-218) and the key numbers typed in from each report.
// Each kind lists its fields; results are stored metric (watts, bpm, kg, kcal) in
// lab_tests.results and shown in the profile's units. The report's text can fill the form in
// (CIQ-220, lib/labReport.js, in the browser); the rider checks and changes the numbers. The thresholds of the one test switched on for rides
// (`use_in_rides`) are what the ride view may use (CIQ-217).

import { weightFromDisplay, weightToDisplay, weightUnit } from './units'

// key, label, unit (shown after the number), min / max (accepted range), decimals kept,
// weight: true = kg stored, typed and shown in the profile's units.
const WATTS = { unit: 'W', min: 30, max: 800, decimals: 0 }
const HR = { unit: 'bpm', min: 50, max: 230, decimals: 0 }

export const LAB_KINDS = {
  lactate: {
    label: 'Lactate test',
    hint: 'Your first and second lactate thresholds (LT1 / aerobic threshold, LT2 / anaerobic threshold or MLSS).',
    forRides: true,
    fields: [
      { key: 'lt1Watts', label: 'LT1 power', ...WATTS },
      { key: 'lt1Hr', label: 'LT1 heart rate', ...HR },
      { key: 'lt2Watts', label: 'LT2 power', ...WATTS },
      { key: 'lt2Hr', label: 'LT2 heart rate', ...HR },
      { key: 'baseline', label: 'Resting lactate', unit: 'mmol/L', min: 0.3, max: 4, decimals: 1 },
      { key: 'peakLactate', label: 'Peak lactate', unit: 'mmol/L', min: 1, max: 30, decimals: 1 },
    ],
  },
  vo2max: {
    label: 'VO2max test',
    hint: 'VO2max, and the ventilatory thresholds if the lab gave them (VT1 and VT2 are used like LT1 and LT2).',
    forRides: true,
    fields: [
      { key: 'vo2max', label: 'VO2max', unit: 'ml/kg/min', min: 20, max: 95, decimals: 1 },
      { key: 'vo2Watts', label: 'Power at VO2max', ...WATTS },
      { key: 'maxHr', label: 'Max heart rate', ...HR },
      { key: 'lt1Watts', label: 'VT1 power', ...WATTS },
      { key: 'lt1Hr', label: 'VT1 heart rate', ...HR },
      { key: 'lt2Watts', label: 'VT2 power', ...WATTS },
      { key: 'lt2Hr', label: 'VT2 heart rate', ...HR },
    ],
  },
  cp: {
    label: 'Critical power test',
    hint: 'Critical power and W′ from all-out efforts (CadenceIQ’s test: 3 and 12 minutes).',
    fields: [
      { key: 'cpWatts', label: 'Critical power', ...WATTS },
      { key: 'wPrimeKj', label: 'W′', unit: 'kJ', min: 2, max: 60, decimals: 1 },
      { key: 'p3Watts', label: '3-minute power', ...WATTS, max: 1500 },
      { key: 'p12Watts', label: '12-minute power', ...WATTS, max: 1200 },
    ],
  },
  rmr: {
    label: 'RMR test',
    hint: 'Resting metabolic rate: the calories you burn a day at rest.',
    fields: [
      { key: 'rmrKcal', label: 'Resting metabolic rate', unit: 'kcal / day', min: 800, max: 5000, decimals: 0 },
      { key: 'rer', label: 'Respiratory exchange ratio', unit: '', min: 0.6, max: 1.2, decimals: 2 },
    ],
  },
  dexa: {
    label: 'DEXA scan',
    hint: 'Body composition and bone density from the scan’s summary page.',
    fields: [
      { key: 'bodyFatPct', label: 'Body fat', unit: '%', min: 2, max: 60, decimals: 1 },
      { key: 'leanMassKg', label: 'Lean mass', weight: true, min: 20, max: 130, decimals: 1 },
      { key: 'fatMassKg', label: 'Fat mass', weight: true, min: 1, max: 100, decimals: 1 },
      { key: 'boneDensity', label: 'Bone density', unit: 'g/cm²', min: 0.5, max: 2, decimals: 3 },
      { key: 'tScore', label: 'T-score', unit: '', min: -5, max: 5, decimals: 1 },
    ],
  },
  other: {
    label: 'Other test',
    hint: 'Anything else: give it a name and keep the report and your notes.',
    fields: [],
  },
}

export const KIND_KEYS = Object.keys(LAB_KINDS)
export const MAX_NOTES = 2000
export const MAX_REPORT_BYTES = 10 * 1024 * 1024

const round = (n, decimals) => Math.round(n * 10 ** decimals) / 10 ** decimals
const unitOf = (field, units) => (field.weight ? weightUnit(units) : field.unit)

// A field's accepted range in the units the rider types in.
function rangeText(field, units) {
  const lo = field.weight ? weightToDisplay(field.min, units) : field.min
  const hi = field.weight ? Math.round(weightToDisplay(field.max, units)) : field.max
  const unit = unitOf(field, units)
  return `${lo}–${hi}${unit ? ` ${unit}` : ''}`
}

// The form's strings → { results, errors }. results holds only the numbers given, stored metric;
// errors maps a field key to what's wrong with it. LT1 must sit below LT2.
export function cleanResults(kind, raw = {}, units) {
  const results = {}
  const errors = {}
  for (const field of LAB_KINDS[kind]?.fields ?? []) {
    const typed = String(raw[field.key] ?? '').trim().replace(',', '.')
    if (typed === '') continue
    const n = field.weight ? weightFromDisplay(typed, units) : Number(typed)
    if (!Number.isFinite(n) || n < field.min || n > field.max) {
      errors[field.key] = `${field.label} must be ${rangeText(field, units)}`
      continue
    }
    results[field.key] = round(n, field.decimals)
  }
  if (results.lt1Watts && results.lt2Watts && results.lt1Watts >= results.lt2Watts) {
    errors.lt2Watts = 'The second threshold must be above the first'
  }
  if (results.lt1Hr && results.lt2Hr && results.lt1Hr >= results.lt2Hr) {
    errors.lt2Hr = 'The second threshold must be above the first'
  }
  return { results, errors }
}

// Saved results → the form's strings, in the profile's units.
export function resultsToForm(kind, results = {}, units) {
  const form = {}
  for (const field of LAB_KINDS[kind]?.fields ?? []) {
    const v = results[field.key]
    if (v == null) continue
    form[field.key] = String(field.weight ? round(weightToDisplay(v, units), 1) : v)
  }
  return form
}

// The numbers to show for a test, in field order: [{ key, label, value, unit }].
export function resultRows(test, units) {
  return (LAB_KINDS[test.kind]?.fields ?? [])
    .filter(f => test.results?.[f.key] != null)
    .map(f => ({
      key: f.key,
      label: f.label,
      value: f.weight ? round(weightToDisplay(test.results[f.key], units), 1) : test.results[f.key],
      unit: unitOf(f, units),
    }))
}

export const testTitle = test => (test.name?.trim() || LAB_KINDS[test.kind]?.label || 'Lab test')

// LT1 / LT2 (or VT1 / VT2) from a test that has at least one threshold power, else null.
export function rideThresholds(test) {
  if (!test || !LAB_KINDS[test.kind]?.forRides) return null
  const r = test.results ?? {}
  if (!r.lt1Watts && !r.lt2Watts) return null
  const point = (watts, hr) => (watts ? { watts, hr: hr ?? null } : null)
  return { lt1: point(r.lt1Watts, r.lt1Hr), lt2: point(r.lt2Watts, r.lt2Hr), date: test.date }
}

export const canUseInRides = test => rideThresholds(test) !== null

// Why a test can't be switched on for rides, or null when it can.
export function rideUseHint(test) {
  if (!LAB_KINDS[test.kind]?.forRides) return null
  return canUseInRides(test) ? null : 'Add LT1 or LT2 power to use it in rides.'
}

// Newest first; ties by when they were added.
export const sortTests = tests => [...tests].sort((a, b) =>
  (b.date ?? '').localeCompare(a.date ?? '') || (b.createdAt ?? '').localeCompare(a.createdAt ?? ''))

// The report file: PDF or Word, up to 10 MB.
const REPORT_EXT = { pdf: 'application/pdf', doc: 'application/msword', docx: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document' }

export function reportExt(file) {
  const ext = String(file?.name ?? '').split('.').pop().toLowerCase()
  if (REPORT_EXT[ext]) return ext
  return Object.keys(REPORT_EXT).find(k => REPORT_EXT[k] === file?.type) ?? null
}

export const reportType = ext => REPORT_EXT[ext]
export const REPORT_ACCEPT = '.pdf,.doc,.docx,' + Object.values(REPORT_EXT).join(',')

export function labReportError(file) {
  if (!file) return 'Choose a PDF or Word file.'
  if (!reportExt(file)) return 'Lab reports must be PDF or Word files.'
  if (file.size > MAX_REPORT_BYTES) return 'That file is over 10 MB.'
  if (file.size === 0) return 'That file is empty.'
  return null
}

// The name to show, without folders, kept to the column's 200 characters.
export function labReportName(fileName) {
  const base = String(fileName ?? '').split(/[\\/]/).pop().trim() || 'Lab report'
  return base.length > 200 ? base.slice(0, 190) + base.slice(base.lastIndexOf('.')).slice(0, 10) : base
}
