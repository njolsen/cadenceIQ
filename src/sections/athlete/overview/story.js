// The Overview's story (CIQ-82): what the rider did yesterday, what that means for today, and
// the call, in plain sentences. Pure and rules-based (no AI): built from recap() (yesterday),
// dayScores() + adviceFactors() (the body and the day) and todayOptions() (the call). While the
// coach is on, aiStory.js swaps in Claude's wording for the lines that don't come from rides
// (CIQ-71); this stays as the fallback and for every line built from rides.

import { formatTss } from '../../../lib/tss'
import { formLabel } from './recap'
import { toLabel } from './dayTime'
import { minutesText } from './todayPlan'
import { coachCall } from './todayOptions'
import { forecastLine } from '../season/raceForecast'

const LEVEL = { rest: 0, easy: 1, endurance: 2, hard: 3, long: 3 }
const durationText = s => minutesText(Math.round(s / 60))
// 'Only 6.2 h…' → 'only 6.2 h…', but 'HRV …' stays.
export const lowerFirst = s => (/^[A-Z]([a-z]| [a-z])/.test(s) ? s[0].toLowerCase() + s.slice(1) : s) // 'A minor injury' too
export const signed = v => (v > 0 ? `+${v}` : `${v}`)

// ', as advised' / ', harder than your pick (Rest day)' …, from recap's yesterday.
function versus(y) {
  const what = y.picked ? 'your pick' : 'advised'
  if (y.adherence === 'followed') return y.picked ? ', as picked' : ', as advised'
  if (y.adherence === 'harder') return `, harder than ${what} (${y.advice})`
  if (y.adherence === 'easier') return `, easier than ${what} (${y.advice})`
  return ''
}

const RIDE_PHRASE = {
  easy: d => `an easy ${d} spin`,
  endurance: d => `${d} of endurance`,
  hard: d => `a hard ${d} session`,
  long: d => `a long ${d} ride`,
}

function comment(kind, intensityFactor, isToday) {
  if (kind === 'hard') return isToday ? 'Real work: expect some fatigue in the legs today.' : 'Real work, with fatigue carried into the next day.'
  if (kind === 'long') return 'A big day of volume for the aerobic base.'
  if (kind === 'endurance') return intensityFactor != null && intensityFactor < 0.75 ? 'Kept nicely aerobic.' : 'Steady aerobic work.'
  if (kind === 'easy') return 'Easy enough to count as recovery.'
  return null
}

// yesterdayStory(y, isToday) → { text, adherence, stats: [{ label, value }], garmin }
// garmin: Garmin's attribution for rides a Garmin device recorded ('Garmin Edge 840'), or null (CIQ-114).
// y: recap().yesterday; isToday: false when the Overview shows an earlier day. The ride is described from our own numbers (TSS, IF, NP, average HR),
// whichever source recorded it. stats skip what wasn't measured (no IF / NP without power).
export function yesterdayStory(y, isToday = true) {
  const rides = y.rides ?? []
  const garmin = [...new Set(rides.map(r => r.garmin).filter(Boolean))].join(', ') || null
  const seconds = rides.reduce((s, r) => s + r.seconds, 0)
  if (!rides.length || y.actual.kind === 'rest') {
    const text = rides.length
      ? `Only ${durationText(seconds)} on the bike: a rest day${versus(y)}.`
      : `A rest day${versus(y)}.`
    return { text, adherence: y.adherence, stats: y.recovery != null ? [{ label: 'recovery', value: `${y.recovery}%` }] : [], garmin }
  }
  const main = rides.reduce((a, b) => (b.tss > a.tss ? b : a))
  const kind = y.actual.kind
  const several = rides.length > 1 ? ` over ${rides.length} rides` : ''
  const text = `You rode ${RIDE_PHRASE[kind](durationText(seconds))}${several}${versus(y)}. ${comment(kind, main.intensityFactor, isToday) ?? ''}`.trim()

  const tss = rides.reduce((s, r) => s + r.tss, 0)
  const stats = [{ label: 'TSS', value: formatTss(tss, rides.some(r => r.tssEstimated)) }]
  if (main.intensityFactor != null) stats.push({ label: 'IF', value: main.intensityFactor.toFixed(2) })
  if (main.np != null) stats.push({ label: 'NP', value: `${main.np} W` })
  if (main.hr != null) stats.push({ label: 'avg HR', value: `${main.hr}` })
  return { text, adherence: y.adherence, stats, garmin }
}

const VERB = { rest: 'Take a rest day', easy: 'Keep it easy', endurance: 'Ride steady', hard: 'A good day to go hard', long: 'Go long' }

// todayStory({ scores, options, choice, planned, factors, race, saved }) →
//   { headline, lines: [string], kinds: [string], chips: [{ label, value, tone }] }
// kinds: what each line is about, body | form | plan | time | race | raceForm (form and
// raceForm come from rides: raceForm is the race line with its projected form, CIQ-142).
// scores: dayScores(); options: todayOptions() | null; choice: today's saved pick | null;
// planned: { name, minutes, tss, kind } (plannedWorkout of today's bike workout) | null;
// factors: adviceFactors() (strongest first); race: nextRace() + { forecast } (today only) | null;
// saved: the readiness snapshot saved with a past day (its advice wins over a recompute).
// tone is 'good' | 'medium' | 'bad' | 'neutral' (only what hurts gets a colour).
// off: a day off for time off (CIQ-182), whatever the advice says.
export function todayStory({ scores, options = null, choice = null, planned = null, factors = [], race = null, saved = null, off = false }) {
  const best = scores.windows?.[0] ?? null
  const call = coachCall(options)

  // The call: the pick when there is one, else the advice.
  let headline
  if (choice) headline = choice.kind === 'rest' ? 'Rest day today, as you picked' : `Today: ${choice.label}, your pick`
  else if (off) headline = 'Time off: no training today'
  else if (!call || call.kind === 'rest') {
    const rec = saved?.rec ?? scores.rec
    headline = rec.kind === 'rest' ? `${VERB.rest} today` : rec.label
  }
  else if (call.planned) headline = `Ride your plan: ${call.name}`
  else if (planned && call.role === 'coach' && LEVEL[planned.kind] === LEVEL[call.kind]) headline = `Trim your plan: ${call.name}`
  else if (planned && LEVEL[planned.kind] > LEVEL[call.kind]) headline = `Ease off: ${lowerFirst(call.name)} instead of ${planned.name}`
  else headline = `${VERB[call.kind]}: ${lowerFirst(call.name)}`
  if (!choice && call && call.kind !== 'rest' && best && !headline.startsWith('Ease off')) headline += ` from ${toLabel(best.start)}`

  const lines = [], kinds = []
  const add = (kind, line) => { lines.push(line); kinds.push(kind) }
  // The body and the day: the strongest reasons behind the advice.
  if (factors.length) {
    const [first, ...rest] = factors.map(f => f.text)
    add('body', `${first}${rest.length ? `, ${rest.map(lowerFirst).join(' and ')}` : ''}.`)
  }
  // Load.
  if (options?.form != null) {
    const heavy = options.usualWeek && options.last7Tss > options.usualWeek * 1.2
    add('form', `Form is ${signed(options.form)}, ${formLabel(options.form)}${heavy ? ', after a heavier week than usual' : ''}.`)
  }
  // The calendar and the plan.
  if (planned) {
    const what = `${planned.name}${planned.minutes ? ` (${minutesText(planned.minutes)}${planned.tss != null ? `, ~${planned.tss} TSS` : ''})` : ''}`
    if (call?.planned) add('plan', `Your calendar has ${what}, and it fits today.`)
    else if (call && LEVEL[planned.kind] > LEVEL[call.kind]) add('plan', `Your calendar has ${what}; today calls for less.`)
    else if (call?.role === 'coach') add('plan', `Your calendar has ${what}; today calls for a trimmed version.`)
    else add('plan', `Your calendar has ${what}.`)
  }
  // Time: the calendar's free window.
  if (best) add('time', `Your longest free window is ${minutesText(Math.round(best.duration * 60))}, ${toLabel(best.start)}–${toLabel(best.end)}.`)
  else add('time', 'No free window today.')
  if (race && race.days <= 14) {
    const projected = race.days > 0 ? forecastLine(race.forecast) : null
    if (race.days === 0) add('race', `Race day: ${race.name}.`)
    else if (projected) add('raceForm', `${race.name} is in ${race.days} day${race.days === 1 ? '' : 's'}: ${projected}.`)
    else add('race', `${race.name} is in ${race.days} day${race.days === 1 ? '' : 's'}.`)
  }

  // The numbers that drive it.
  const chips = []
  if (options?.form != null) chips.push({ label: 'form', value: signed(options.form), tone: options.form <= -30 ? 'bad' : options.form <= -10 ? 'medium' : 'neutral' })
  if (best) chips.push({ label: 'free', value: `${toLabel(best.start)}–${toLabel(best.end)}`, tone: 'neutral' })
  return { headline, lines, kinds, chips }
}
