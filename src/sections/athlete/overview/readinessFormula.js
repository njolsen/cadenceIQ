import {
  WEIGHTS, FRESH_PER_DAY, FORM_AT_LINE, FORM_BELOW, RECOVERY_AT_USUAL, READINESS_CAP, MIN_CTL, lifeText,
} from './readiness'
import { ESTIMATE_WEIGHTS, USUAL_SCORE, POINTS_PER_SD, BASELINE_DAYS, MIN_DAYS, ESTIMATED_BY } from '../../../lib/recoveryEstimate'

// The readiness formula written out for the rider (CIQ-124), from the same constants as
// dayScores(), with today's inputs. ReadinessFormula.jsx draws it.
// scores: dayScores() → { rows: [{ key, name, rule, inputs, score | null, weight | null, points | null }],
//   total: 'Readiness = …', cap: text | null }
const pct = w => `${Math.round(w * 100)}%`
const signed = n => (n < 0 ? `−${-n}` : `${n}`)

export const FORMULA_RULES = {
  fresh: `100 − ${FRESH_PER_DAY} × yesterday's TSS ÷ fitness (CTL, your average day)`,
  form: `100 when fresh (form ≥ 0%), ${FORM_AT_LINE} at the phase's line, −${FORM_BELOW} per % below it`,
  recovery: `${RECOVERY_AT_USUAL} + this morning's recovery − your 30-day average`,
  life: '100 − calendar (5 per booked hour over 4) − stress − injury − illness',
}
const NAMES = { fresh: 'Fresh', form: 'Form', recovery: 'Recovery', life: 'Life' }
const MISSING = {
  fresh: `Not counted: too few rides yet (fitness under ${MIN_CTL})`,
  form: `Not counted: too few rides yet (fitness under ${MIN_CTL})`,
  recovery: `Not counted: no recovery from your wearable this morning yet (a watch without its own score needs ${MIN_DAYS} days of readings first)`,
}
// A wearable without its own recovery score (CIQ-169): how CadenceIQ works one out.
export const ESTIMATE_RULE = `Your wearable gives no recovery score, so it's ${ESTIMATED_BY}: ${USUAL_SCORE} + ${POINTS_PER_SD} × how far this morning sits from your own last ${BASELINE_DAYS} days, in your usual day-to-day spread (HRV ${pct(ESTIMATE_WEIGHTS.hrv)}, resting heart rate ${pct(ESTIMATE_WEIGHTS.rhr)}, sleep ${pct(ESTIMATE_WEIGHTS.sleep)}), 1–99`

// No wearable at all (CIQ-167): said once, here, as what one would add, never as missing data.
export const NO_WEARABLE = 'No wearable connected, so the other parts share its weight and nothing counts against you. A wearable would add this morning\'s recovery against your usual (Settings → Connections).'

function inputs(p, outlook) {
  switch (p.key) {
    case 'fresh': return `${p.value} TSS ÷ CTL ${p.ctl}`
    case 'form': return `${signed(p.value)}% of fitness, line ${signed(p.line)}%${outlook.phase !== 'none' ? ` (${outlook.label.toLowerCase()})` : ''}`
    case 'recovery': return `${p.value}${p.estimated ? ` (${ESTIMATED_BY})` : ''} vs ${p.usual ? 'your usual' : 'a typical'} ${p.ref}`
    default: return p.items.length ? p.items.map(i => `${lifeText(i)} ${signed(i.points)}`).join(', ') : 'Nothing booked or reported'
  }
}

export function formulaRows(scores, { wearable = true } = {}) {
  const by = Object.fromEntries(scores.parts.map(p => [p.key, p]))
  const rows = Object.keys(WEIGHTS).map(key => {
    const p = by[key]
    return p
      ? { key, name: NAMES[key], rule: p.estimated ? `${FORMULA_RULES[key]}. ${ESTIMATE_RULE}` : FORMULA_RULES[key], inputs: inputs(p, scores.outlook), score: p.score, weight: pct(p.weight), points: p.points }
      : { key, name: NAMES[key], rule: FORMULA_RULES[key], inputs: key === 'recovery' && !wearable ? NO_WEARABLE : MISSING[key], score: null, weight: null, points: null }
  })
  const counted = scores.parts.length < Object.keys(WEIGHTS).length
    ? ` (the parts counted, weights rescaled from ${Object.entries(WEIGHTS).map(([k, w]) => `${NAMES[k]} ${pct(w)}`).join(', ')})`
    : ''
  const CAP = { illness: scores.cap?.level === 'severe' ? 'very sick' : 'sick', injury: { severe: 'an injury you can\'t train with', major: 'a major injury', minor: 'a minor injury' }[scores.cap?.level] ?? 'an injury', recovery: 'a red recovery', noData: 'only your day to go on (no rides yet and no wearable)' }
  return {
    rows,
    total: `Readiness = ${scores.parts.map(p => `${NAMES[p.key]} ${p.score} × ${pct(p.weight)}`).join(' + ')}${counted}`,
    cap: scores.cap ? `Capped at ${scores.cap.max}: ${CAP[scores.cap.key]}` : null,
    caps: `Caps: sick ${READINESS_CAP.illness.sick}, very sick ${READINESS_CAP.illness.severe}, minor injury ${READINESS_CAP.injury.minor}, major injury ${READINESS_CAP.injury.major}, can't train ${READINESS_CAP.injury.severe}, red recovery ${READINESS_CAP.recovery}, nothing but the day ${READINESS_CAP.noData}.`,
  }
}
