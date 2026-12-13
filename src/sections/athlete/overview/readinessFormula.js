import {
  WEIGHTS, FRESH_PER_DAY, FORM_AT_LINE, FORM_BELOW, RECOVERY_AT_USUAL, READINESS_CAP, MIN_CTL, lifeText,
} from './readiness'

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
  recovery: 'Not counted: no wearable recovery this morning',
}

function inputs(p, outlook) {
  switch (p.key) {
    case 'fresh': return `${p.value} TSS ÷ CTL ${p.ctl}`
    case 'form': return `${signed(p.value)}% of fitness, line ${signed(p.line)}%${outlook.phase !== 'none' ? ` (${outlook.label.toLowerCase()})` : ''}`
    case 'recovery': return `${p.value} vs ${p.usual ? 'your usual' : 'a typical'} ${p.ref}`
    default: return p.items.length ? p.items.map(i => `${lifeText(i)} ${signed(i.points)}`).join(', ') : 'Nothing booked or reported'
  }
}

export function formulaRows(scores) {
  const by = Object.fromEntries(scores.parts.map(p => [p.key, p]))
  const rows = Object.keys(WEIGHTS).map(key => {
    const p = by[key]
    return p
      ? { key, name: NAMES[key], rule: FORMULA_RULES[key], inputs: inputs(p, scores.outlook), score: p.score, weight: pct(p.weight), points: p.points }
      : { key, name: NAMES[key], rule: FORMULA_RULES[key], inputs: MISSING[key], score: null, weight: null, points: null }
  })
  const counted = scores.parts.length < Object.keys(WEIGHTS).length
    ? ` (the parts counted, weights rescaled from ${Object.entries(WEIGHTS).map(([k, w]) => `${NAMES[k]} ${pct(w)}`).join(', ')})`
    : ''
  const CAP = { illness: 'sick', injury: 'a major injury', recovery: 'a red recovery', noData: 'no rides or wearable to go on' }
  return {
    rows,
    total: `Readiness = ${scores.parts.map(p => `${NAMES[p.key]} ${p.score} × ${pct(p.weight)}`).join(' + ')}${counted}`,
    cap: scores.cap ? `Capped at ${scores.cap.max}: ${CAP[scores.cap.key]}` : null,
    caps: `Caps: sick ${READINESS_CAP.illness.sick}, major injury ${READINESS_CAP.injury.major}, red recovery ${READINESS_CAP.recovery}, nothing but the day ${READINESS_CAP.noData}.`,
  }
}
