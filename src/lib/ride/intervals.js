// Which interval of its set the rider is on, and what the team car shouts during one (the lap
// screen, CIQ-233). Pure.
export const INTERVALS = {
  WORK: 0.76,      // a step at this share of FTP or more can be an interval (Z3 and up); easier is rest
  HARD: 0.88,      // a lone step this hard counts as an interval too
  MAX_BETWEEN: 2,  // most steps between two intervals of one set
}

const same = (a, b) => Math.abs(a.v - b.v) < 0.005
const between = (steps, a, b) => steps.slice(a + 1, b)

// The set a work step belongs to: [positions]. Repeats inside one builder block count as that
// block's set; repeats written out as single steps are a set while the gaps between them match.
function setOf(steps, at) {
  const step = steps[at]
  const matches = steps.map((s, i) => i).filter(i => same(steps[i], step))
  const inBlock = matches.filter(i => step.block != null && steps[i].block === step.block)
  if (inBlock.length > 1) return inBlock
  let run = [], gap = null
  for (const i of matches) {
    if (run.length) {
      const g = between(steps, run.at(-1), i)
      const dur = g.reduce((sum, s) => sum + s.dur, 0)
      if (g.length < 1 || g.length > INTERVALS.MAX_BETWEEN || (gap != null && dur !== gap)) {
        if (run.includes(at)) break
        run = []; gap = null
      } else gap = dur
    }
    run.push(i)
  }
  return run
}

// → { n, of, rest } for the step at this index: interval n of its set of `of`, or the rest after
// it (rest: true). null when it isn't part of a set.
export function intervalSet(steps, index) {
  const step = steps[index]
  if (!step) return null
  const rest = step.v < INTERVALS.WORK
  let at = index
  while (rest && at >= 0 && index - at <= INTERVALS.MAX_BETWEEN && steps[at].v < INTERVALS.WORK) at--
  if (at < 0 || steps[at].v < INTERVALS.WORK) return null
  const set = setOf(steps, at)
  return set.length > 1 ? { n: set.indexOf(at) + 1, of: set.length, rest } : null
}

// Is this step an effort: part of a set of intervals, or hard on its own?
export function isEffort(steps, index) {
  const step = steps[index]
  if (!step || step.v < INTERVALS.WORK) return false
  return step.v >= INTERVALS.HARD || intervalSet(steps, index) != null
}

// ---- The team car -------------------------------------------------------------------------

export const CAR = {
  DRIVE_S: 14,      // how long it takes to drive past
  START_AT: 3,      // first pass, seconds into the interval
  MIN_STEP: 20,     // no car for anything shorter
  MIN_HALF: 60,     // a halfway pass from this long
  MIN_END: 90,      // and one near the end from this long
  END_LEFT: 20,
}

export const SHOUTS = {
  start: ['Settle in. Find your rhythm!', 'Nice and smooth, you have this!', 'Allez! Hold that wheel!', 'Relax the shoulders and drive!'],
  half: ['Halfway! Keep it rolling!', 'That is the climb half done!', 'Looking strong, stay on it!', 'Breathe deep, keep turning!'],
  end: ['Almost there, do not sit up!', 'Seconds left, give it everything!', 'Push to the line!', 'Finish it off, go go go!'],
  last: ['Last one! Empty the tank!', 'Final effort, make it count!'],
}

// The car's pass under way `into` seconds of a `dur`-second interval: { key, text } or null.
// pick varies the words from one interval to the next; last = the set's final interval.
export function carShout({ dur, into, pick = 0, last = false }) {
  if (dur < CAR.MIN_STEP) return null
  const passes = [
    ['start', CAR.START_AT, true],
    ['half', Math.floor(dur / 2), dur >= CAR.MIN_HALF],
    ['end', dur - CAR.END_LEFT, dur >= CAR.MIN_END],
  ]
  const pass = passes.find(([, at, on]) => on && into >= at && into < at + CAR.DRIVE_S)
  if (!pass) return null
  const words = SHOUTS[last && pass[0] === 'start' ? 'last' : pass[0]]
  return { key: pass[0], text: words[pick % words.length] }
}

// The shout for the ride as it stands: only during an effort of a workout.
export function currentShout({ where, steps, open }) {
  const step = where.step
  if (!step || open || where.done || !isEffort(steps, step.index)) return null
  const set = intervalSet(steps, step.index)
  return carShout({ dur: step.dur, into: where.into, pick: step.index, last: set != null && set.n === set.of })
}
