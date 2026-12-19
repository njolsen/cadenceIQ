// The coach's take beside today's choices (CIQ-83): one sentence and up to three reasons from
// yesterday, the body and the week. Pure and rules-based; while the coach is on, aiStory.js
// swaps in Claude's wording for the sentence and the body reason (CIQ-71), never the ride ones.

import { formatTss } from '../../../lib/tss'
import { targetWords } from '../season/weekTarget'
import { forecastLine, forecastOff } from '../season/raceForecast'
import { lowerFirst, signed } from './story'

const LEVEL = { rest: 0, easy: 1, endurance: 2, hard: 3, long: 3 }
const RIDE_NOUN = { easy: 'easy spin', endurance: 'endurance ride', hard: 'hard session', long: 'long ride' }

// coachTake({ result, factors, yesterday }) → { sentence, reasons: [string], reasonKinds, option, matches }
// reasonKinds: yesterday | body | race | week for each reason (yesterday, race and week come
// from rides; race = an A / B race's projected form off target, CIQ-142).
// result: todayOptions(); factors: adviceFactors() (strongest first); yesterday: recap().yesterday
// | null. option: the coach's own version to offer ("Use coach's version"), null when the coach
// agrees with one of the three choices (`matches`).
export function coachTake({ result, factors = [], yesterday = null }) {
  const { options, coach, week, usualWeek, last7Tss, race } = result
  const by = Object.fromEntries(options.map(o => [o.role, o]))
  const plan = by.plan ?? null
  const mine = coach.option ?? by[coach.matches]
  const easing = Boolean(plan) && (coach.matches === 'easier' || Boolean(coach.option))

  let sentence
  if (coach.matches === 'plan') sentence = 'Ride the plan as written.'
  else if (coach.matches === 'pick') sentence = mine.kind === 'rest' ? 'Take the day off.' : `Go with my pick: ${lowerFirst(mine.name)}.`
  else if (coach.matches === 'easier') sentence = mine.kind === 'rest' ? 'Skip the plan and take the day off.' : `Go easier than the plan: ${lowerFirst(mine.name)}.`
  else if (coach.change) sentence = `Ride the plan, trimmed: ${coach.change}.`
  else sentence = mine.kind === 'rest' ? 'Skip the plan and take the day off.' : `Swap the plan for ${lowerFirst(mine.name)}.`

  const reasons = [], reasonKinds = []
  const add = (kind, r) => { reasons.push(r); reasonKinds.push(kind) }
  // Yesterday.
  const ride = yesterday?.rides?.length ? yesterday.actual : null
  if (yesterday) {
    if (!ride || ride.kind === 'rest') add('yesterday', 'Yesterday was a rest day, so the legs should be fresh.')
    else {
      const tss = yesterday.rides.reduce((s, r) => s + (r.tss || 0), 0)
      const estimated = yesterday.rides.some(r => r.tssEstimated)
      const what = `Yesterday's ${RIDE_NOUN[ride.kind] ?? 'ride'} (${formatTss(tss, estimated)} TSS)`
      add('yesterday', LEVEL[ride.kind] >= 3 ? `${what} still needs absorbing.` : `${what} left little fatigue.`)
    }
  }
  // The body: the strongest input behind the advice (the worst one when easing off).
  const factor = (easing ? factors.find(f => f.tone === 'bad') : null) ?? factors[0]
  if (factor) add('body', `${factor.text}.`)
  // A close A / B race that the plan gets you to too tired or too fresh comes before the week.
  const forecast = race?.days > 0 && race.days <= 14 && forecastOff(race.forecast) ? forecastLine(race.forecast) : null
  if (forecast) add('race', `${race.name} in ${race.days} day${race.days === 1 ? '' : 's'}: ${forecast}.`)
  // What the coach's version saves, or the week.
  else if (coach.option && plan && plan.tomorrowTsb != null && coach.option.tomorrowTsb != null) {
    add('week', `Tomorrow's form ${signed(coach.option.tomorrowTsb)} instead of ${signed(plan.tomorrowTsb)} with the full plan.`)
  } else if (week?.target) {
    add('week', `This week: ${week.doneTss} of ${week.target.tss} TSS so far (${targetWords(week.target)}).`)
  } else if (usualWeek && last7Tss != null) {
    add('week', `${last7Tss} TSS in the last 7 days against a usual week of ${usualWeek}.`)
  }
  return { sentence, reasons: reasons.slice(0, 3), reasonKinds: reasonKinds.slice(0, 3), option: coach.option, matches: coach.matches }
}

// On the Overview's timeline (CIQ-193) yesterday's ride and the body already have their own
// steps above the coach's call, so its reasons keep only what they don't say: a race off
// target, or the week / tomorrow's form.
export const SAID_ABOVE = ['yesterday', 'body']
export function takeReasons(take) {
  return take.reasons.filter((_, i) => !SAID_ABOVE.includes(take.reasonKinds?.[i]))
}
