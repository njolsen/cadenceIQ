// My Lab (CIQ-220): a lab report's text → what kind of test it is, its date, the lab and the
// numbers My Lab keeps, so the form starts filled in. Plain code in the browser: the report is
// never sent anywhere to be read (lab results are Health data and never go to AI). It reads
// what labs usually print — 'LT1: 190 W, 138 bpm', a threshold table, 'VO2max 62.3 ml/kg/min',
// 'Total body fat 14.2 %' — and leaves anything it can't find for the rider to type. Every
// value is checked against the field's range in LAB_KINDS, so a stray number is dropped.

import { LAB_KINDS } from './labTests'

const NUM = String.raw`\d{1,3}(?:,\d{3})+(?:\.\d+)?|\d+(?:[.,]\d+)?`

// Units a number may carry. A number whose unit isn't the field's is never taken for it.
const UNITS = [
  { key: 'mlkg', re: /^ml\s*\/\s*kg\s*\/\s*min|^ml\s*\/\s*min\s*\/\s*kg|^ml\s*·?\s*kg/i },
  { key: 'lmin', re: /^l\s*\/\s*min/i },
  { key: 'w', re: /^(?:w|watts?)\b/i },
  { key: 'wkg', re: /^w\s*\/\s*kg/i },
  { key: 'bpm', re: /^(?:bpm|b\s*\/\s*min|beats)/i },
  { key: 'mmol', re: /^mmol/i },
  { key: 'kcal', re: /^(?:kcal|cal(?:ories)?)\b/i },
  { key: 'pct', re: /^%/ },
  { key: 'kg', re: /^kgs?\b/i },
  { key: 'lb', re: /^(?:lbs?|pounds?)\b/i },
  { key: 'g', re: /^g\b(?!\s*\/)/i },
  { key: 'gcm', re: /^g\s*\/\s*cm/i },
  { key: 'kmh', re: /^km\s*\/\s*h/i },
]
// Which units each kind of number takes, and how to turn them into what's stored.
const MEASURES = {
  watts: { units: { w: 1 }, bare: true },
  hr: { units: { bpm: 1 }, bare: true },
  mmol: { units: { mmol: 1 }, bare: true },
  vo2: { units: { mlkg: 1 }, bare: true },
  kcal: { units: { kcal: 1 }, bare: true },
  ratio: { units: {}, bare: true },
  pct: { units: { pct: 1 }, bare: true },
  mass: { units: { kg: 1, lb: 0.45359237, g: 0.001 }, bare: false },
  bmd: { units: { gcm: 1 }, bare: true },
}

// Each field: the words a report labels it with, and its measure. Lines matching `not` are skipped.
const T1 = String.raw`(?:LT\s*1|LT-?1|AeT|aerobic\s+threshold|first\s+(?:lactate\s+)?threshold|lactate\s+threshold\s*1|LTP\s*1)`
const T2 = String.raw`(?:LT\s*2|LT-?2|AnT|anaerobic\s+threshold|second\s+(?:lactate\s+)?threshold|lactate\s+threshold\s*2|LTP\s*2|MLSS|OBLA)`
const V1 = String.raw`(?:VT\s*1|VT-?1|first\s+ventilatory\s+threshold|ventilatory\s+threshold\s*1|GET)`
const V2 = String.raw`(?:VT\s*2|VT-?2|second\s+ventilatory\s+threshold|ventilatory\s+threshold\s*2|RCP|respiratory\s+compensation(?:\s+point)?)`
const re = s => new RegExp(String.raw`(?:^|[^a-z0-9])(?:${s})(?![a-z0-9])`, 'i')

const SPECS = {
  lactate: {
    lt1Watts: { labels: [re(T1)], measure: 'watts', pair: 'lt1' },
    lt1Hr: { labels: [re(T1)], measure: 'hr', pair: 'lt1' },
    lt2Watts: { labels: [re(T2)], measure: 'watts', pair: 'lt2' },
    lt2Hr: { labels: [re(T2)], measure: 'hr', pair: 'lt2' },
    baseline: { labels: [re(String.raw`(?:resting|rest|baseline)\s+(?:blood\s+)?lactate|lactate\s+at\s+rest`)], measure: 'mmol' },
    peakLactate: { labels: [re(String.raw`(?:peak|max(?:imum)?|highest)\s+(?:blood\s+)?lactate`)], measure: 'mmol' },
  },
  vo2max: {
    vo2max: { labels: [re(String.raw`VO\s*2\s*(?:max|peak)|VO₂\s*(?:max|peak)|maximal\s+oxygen\s+(?:uptake|consumption)|relative\s+VO\s*2`)], measure: 'vo2' },
    vo2Watts: { labels: [re(String.raw`power\s+at\s+VO\s*2\s*max|MAP|maximal\s+aerobic\s+power|peak\s+power|W\s*max|max(?:imum)?\s+power`)], measure: 'watts' },
    maxHr: { labels: [re(String.raw`max(?:imum|imal)?\s+(?:heart\s+rate|HR)|HR\s*max|peak\s+(?:heart\s+rate|HR)`)], measure: 'hr' },
    lt1Watts: { labels: [re(V1)], measure: 'watts', pair: 'lt1' },
    lt1Hr: { labels: [re(V1)], measure: 'hr', pair: 'lt1' },
    lt2Watts: { labels: [re(V2)], measure: 'watts', pair: 'lt2' },
    lt2Hr: { labels: [re(V2)], measure: 'hr', pair: 'lt2' },
  },
  rmr: {
    rmrKcal: { labels: [re(String.raw`RMR|REE|resting\s+metabolic\s+rate|resting\s+energy\s+expenditure|measured\s+RMR`)], measure: 'kcal' },
    rer: { labels: [re(String.raw`RER|RQ|respiratory\s+(?:exchange\s+ratio|quotient)`)], measure: 'ratio' },
  },
  dexa: {
    bodyFatPct: { labels: [re(String.raw`(?:total\s+)?body\s+fat(?:\s+percent(?:age)?)?|total\s+%\s*fat|%\s*fat|fat\s*%|region\s+%\s*fat`)], measure: 'pct', not: /android|gynoid|arm|leg|trunk/i },
    leanMassKg: { labels: [re(String.raw`(?:total\s+)?lean(?:\s+(?:body|soft\s+tissue|tissue))?\s+mass|total\s+lean|lean\s+tissue`)], measure: 'mass', not: /android|gynoid|arm|leg|trunk|appendicular|index/i },
    fatMassKg: { labels: [re(String.raw`(?:total\s+)?fat\s+mass|total\s+fat(?!\s*%)|fat\s+tissue`)], measure: 'mass', not: /android|gynoid|arm|leg|trunk|visceral|index|%/i },
    boneDensity: { labels: [re(String.raw`(?:total\s+)?BMD|bone\s+(?:mineral\s+)?density`)], measure: 'bmd', not: /spine|hip|femur|neck|arm|leg/i },
    tScore: { labels: [re(String.raw`T-?\s*score`)], measure: 'ratio', signed: true },
  },
}

// Words that say which kind of test a report is; the kind with the most wins.
const KIND_WORDS = {
  lactate: /lactate|mmol|\bLT\s*[12]\b|\bMLSS\b|\bOBLA\b/gi,
  vo2max: /VO\s*2\s*max|VO₂|ventilatory|\bVT\s*[12]\b|oxygen uptake|\bRCP\b/gi,
  rmr: /\bRMR\b|resting metabolic|\bREE\b|resting energy/gi,
  dexa: /\bDEXA\b|\bDXA\b|bone mineral|\bBMD\b|T-?score|lean mass|android|gynoid/gi,
}

const parseNumber = (s, signed) => {
  let t = s.replace(/\s/g, '')
  if (/^-?\d{1,3}(,\d{3})+(\.\d+)?$/.test(t)) t = t.replace(/,/g, '')
  else t = t.replace(',', '.')
  const n = Number(t)
  return signed ? n : Math.abs(n)
}
const unitAt = text => UNITS.find(u => u.re.test(text))?.key ?? null

// Every number on a piece of text, with the unit right after it and where it sits. Parts of
// words (VO2, LT1) and of dates (2026-10-02, 3/9/2026) aren't numbers here.
function numbersIn(text, signed) {
  const out = []
  const rx = new RegExp(String.raw`([-−–](?=\s?\d))?\s?(${NUM})`, 'g')
  for (const m of text.matchAll(rx)) {
    const start = m.index + m[0].indexOf(m[2])
    const before = text[start - 1] ?? ''
    const next = text.slice(start + m[2].length)
    if (/[a-z]/i.test(before)) continue
    if (/[-/.]\d/.test(before + text[start - 2]) || /^[-/.]\d/.test(next) || /[/]$/.test(text.slice(0, start))) continue
    const after = next.replace(/^\s*[()[\]]?\s*/, '')
    const sign = signed && m[1] ? -1 : 1
    out.push({ value: sign * parseNumber(m[2], signed), unit: unitAt(after), at: start })
  }
  return out
}

// The order of power and heart rate columns from a header line above a table row, if any.
function columnOrder(lines, i) {
  for (let j = i - 1; j >= Math.max(0, i - 8); j--) {
    const l = lines[j].toLowerCase()
    const p = l.search(/power|watts|\(w\)/), h = l.search(/heart|\bhr\b|bpm/)
    if (p >= 0 && h >= 0) return p < h ? ['watts', 'hr'] : ['hr', 'watts']
  }
  return ['watts', 'hr']
}

function inRange(field, value) {
  return Number.isFinite(value) && value >= field.min && value <= field.max
}

// One field's value from the lines. First, any labelled line (or the line under it) with a
// number in the field's unit; then, where the measure allows, a bare number in range. For a
// threshold row with bare numbers, power and heart rate are told apart by the table's header,
// else power first.
function findField(lines, spec, field) {
  const measure = MEASURES[spec.measure]
  const places = []
  for (let i = 0; i < lines.length; i++) {
    if (spec.not?.test(lines[i])) continue
    const label = spec.labels.map(l => lines[i].match(l)).find(Boolean)
    if (label) places.push({ i, texts: [lines[i].slice(label.index + label[0].length), lines[i + 1] ?? ''] })
  }
  for (const { texts } of places) {
    for (const text of texts) {
      const n = numbersIn(text, spec.signed).find(n => n.unit && n.unit in measure.units && inRange(field, n.value * measure.units[n.unit]))
      if (n) return round(n.value * measure.units[n.unit], field.decimals)
    }
  }
  if (!measure.bare) return null
  for (const { i, texts } of places) {
    for (const text of texts) {
      const nums = numbersIn(text, spec.signed)
      const bare = nums.filter(n => !n.unit)
      if (spec.pair && bare.length >= 2) {
        const pick = bare.filter(n => Number.isInteger(n.value))[columnOrder(lines, i).indexOf(spec.measure)]
        if (pick && inRange(field, pick.value)) return pick.value
        break
      }
      const one = bare.find(n => inRange(field, n.value))
      if (one) return round(one.value, field.decimals)
      if (nums.length) break // a number in another unit sits here: not this one
    }
  }
  return null
}

const round = (n, d) => Math.round(n * 10 ** d) / 10 ** d

// --- date and lab ----------------------------------------------------------------------

const MONTHS = ['jan', 'feb', 'mar', 'apr', 'may', 'jun', 'jul', 'aug', 'sep', 'oct', 'nov', 'dec']
const pad = n => String(n).padStart(2, '0')
const iso = (y, m, d) => (m >= 1 && m <= 12 && d >= 1 && d <= 31 ? `${y}-${pad(m)}-${pad(d)}` : null)

// The first date in a piece of text, as 'YYYY-MM-DD'. 3/4/2026 reads as March 4 (US), 13/4/2026
// as April 13; 4.3.2026 (dots) as 4 March.
export function findDate(text) {
  const s = String(text)
  let m = s.match(/\b(20\d\d)-(\d{1,2})-(\d{1,2})\b/)
  if (m) return iso(m[1], +m[2], +m[3])
  m = s.match(/\b(\d{1,2})\.(\d{1,2})\.(20\d\d)\b/)
  if (m) return iso(m[3], +m[2], +m[1])
  m = s.match(/\b(\d{1,2})\/(\d{1,2})\/(20\d\d|\d\d)\b/)
  if (m) {
    const y = m[3].length === 2 ? `20${m[3]}` : m[3]
    return +m[1] > 12 ? iso(y, +m[2], +m[1]) : iso(y, +m[1], +m[2])
  }
  m = s.match(/\b([a-z]{3,9})\.?\s+(\d{1,2})(?:st|nd|rd|th)?,?\s+(20\d\d)\b/i)
  if (m && MONTHS.includes(m[1].slice(0, 3).toLowerCase())) return iso(m[3], MONTHS.indexOf(m[1].slice(0, 3).toLowerCase()) + 1, +m[2])
  m = s.match(/\b(\d{1,2})(?:st|nd|rd|th)?\s+([a-z]{3,9})\.?,?\s+(20\d\d)\b/i)
  if (m && MONTHS.includes(m[2].slice(0, 3).toLowerCase())) return iso(m[3], MONTHS.indexOf(m[2].slice(0, 3).toLowerCase()) + 1, +m[1])
  return null
}

const DATE_LABEL = /(?:test|scan|exam|visit|assessment|report)?\s*date(?:\s+of\s+(?:test|scan|visit))?|tested\s+on|measured\s+on/i
const LAB_LABEL = /^\s*(?:lab(?:oratory)?|facility|clinic|location|tested\s+at|test\s+(?:centre|center|site)|performed\s+at|provider)\s*[:\-–]\s*(.+)$/i

function findTestDate(lines, today) {
  const ok = d => d && (!today || d <= today)
  for (const line of lines) {
    if (/birth|dob|born/i.test(line)) continue
    if (DATE_LABEL.test(line)) { const d = findDate(line.slice(line.search(DATE_LABEL))); if (ok(d)) return d }
  }
  for (const line of lines) {
    if (/birth|dob|born/i.test(line)) continue
    const d = findDate(line)
    if (ok(d)) return d
  }
  return null
}

function findLab(lines) {
  for (const line of lines) {
    const m = line.match(LAB_LABEL)
    if (m) return m[1].trim().replace(/\s{2,}.*$/, '').slice(0, 120) || null
  }
  return null
}

// --- the report -------------------------------------------------------------------------

// Which kind of test the text is: the kind with the most of its words, else null.
export function guessKind(text) {
  let best = null, most = 0
  for (const [kind, words] of Object.entries(KIND_WORDS)) {
    const n = (String(text).match(words) ?? []).length
    if (n > most) { best = kind; most = n }
  }
  return best
}

// A report's text → { kind, date, lab, results: { key: number, stored metric }, found: [keys] }.
// kind: the one asked for, else the one the words point to, else null. today: dates after it
// aren't the test's.
export function readLabReport(text, { kind = null, today = null } = {}) {
  const lines = String(text ?? '').split(/\r?\n/).map(l => l.replace(/\t+/g, '  ').trim()).filter(Boolean)
  const k = kind ?? guessKind(text)
  const results = {}
  for (const field of LAB_KINDS[k]?.fields ?? []) {
    const spec = SPECS[k]?.[field.key]
    if (!spec) continue
    const v = findField(lines, spec, field)
    if (v != null) results[field.key] = v
  }
  return { kind: k, date: findTestDate(lines, today), lab: findLab(lines), results, found: Object.keys(results) }
}
