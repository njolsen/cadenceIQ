// The workout library the plan builder fills weeks with (CIQ-183). Pure, no AI. Each session
// is written in the plan file's structure syntax (lib/planFormat.js), so a built plan reads,
// scores and edits exactly like an uploaded one: planRead.js turns the steps into builder
// blocks and lib/tss.js scores them. Change a session here and every built plan follows.
import { parseStructure } from '../upload/planRead'
import { asWorkout } from '../../overview/planVariants'

const WARM_UP = 15 // minutes, every key session
const COOL_DOWN = 10
const wrap = main => `warm-up ${WARM_UP}m Z1-Z2; ${main}; cool-down ${COOL_DOWN}m Z1`

// Interval sessions: what's ridden, how hard, and the steps from easiest (level 0) to hardest.
// A block's weeks move up a level each week; a session that doesn't fit the day drops a level,
// then (when no level fits whole) sets, down to MIN_SETS.
export const MIN_SETS = 2
export const INTERVALS = {
  tempo: {
    name: 'Tempo', target: '76-87%', rest: 'Z2', focus: 'Aerobic strength, steady and controlled',
    levels: [{ sets: 3, work: 10, rest: 5 }, { sets: 3, work: 12, rest: 5 }, { sets: 3, work: 15, rest: 5 }, { sets: 2, work: 25, rest: 5 }],
  },
  sweetSpot: {
    name: 'Sweet spot', target: '88-94%', rest: 'Z1', focus: 'Just under threshold: hard but sustainable',
    levels: [{ sets: 3, work: 10, rest: 5 }, { sets: 3, work: 12, rest: 5 }, { sets: 3, work: 15, rest: 5 }, { sets: 3, work: 20, rest: 5 }],
  },
  threshold: {
    name: 'Threshold', target: '95-100%', rest: 'Z1', focus: 'At FTP: even pacing, the last minute as hard as the first',
    levels: [{ sets: 4, work: 8, rest: 4 }, { sets: 3, work: 12, rest: 5 }, { sets: 2, work: 20, rest: 8 }, { sets: 3, work: 15, rest: 6 }],
  },
  vo2: {
    name: 'VO2', target: '110-120%', rest: 'Z1', focus: 'Hard, close to all-out for the time: equal recovery between',
    levels: [{ sets: 5, work: 3, rest: 3 }, { sets: 6, work: 3, rest: 3 }, { sets: 5, work: 4, rest: 4 }, { sets: 6, work: 4, rest: 4 }],
  },
  overUnders: {
    name: 'Over-unders', target: null, rest: 'Z1', focus: 'Race surges: 95% with a minute over threshold each set',
    levels: [{ sets: 3, work: 4, rest: 4 }, { sets: 4, work: 4, rest: 4 }, { sets: 4, work: 6, rest: 4 }],
  },
  sprints: {
    name: 'Sprints', target: '150%', rest: 'Z2', focus: 'All-out 15-second sprints, fully recovered between',
    levels: [{ sets: 6, work: 0.25, rest: 4.75 }, { sets: 8, work: 0.25, rest: 4.75 }],
  },
}

const time = min => {
  const s = Math.round(min * 60)
  const m = Math.floor(s / 60), sec = s % 60
  return `${m ? `${m}m` : ''}${sec ? `${sec}s` : ''}` || '0m'
}

// One level of an interval session → { title, structure, notes }.
function intervalText(type, { sets, work, rest }) {
  const t = INTERVALS[type]
  if (type === 'overUnders') {
    // Each set: (work − 1) minutes at 95%, one minute at 108%, then the rest.
    return {
      title: `Over-unders ${sets}×${work}`,
      structure: wrap(`${sets}x(${time(work - 1)} 95%; 1m 108%; ${time(rest)} ${t.rest})`),
      notes: t.focus,
    }
  }
  const main = `${sets}x(${time(work)} ${t.target}; ${time(rest)} ${t.rest})`
  if (type === 'sprints') return { title: `Sprints ${sets}×15s`, structure: wrap(`20m Z2; ${main}`), notes: t.focus }
  return { title: `${t.name} ${sets}×${work}`, structure: wrap(main), notes: t.focus }
}

// The structure's minutes and TSS (FTP-free: % of FTP steps), through the upload's reader.
export function scoreSession(session) {
  const { blocks, minutes } = parseStructure(session.structure)
  return { ...session, minutes: Math.round(minutes), tss: asWorkout(session.title, blocks).tss }
}

// An interval session at `level` (or easier) that fits in `maxMin` minutes, scored; null when
// even MIN_SETS of the easiest level don't fit.
export function intervalSession(type, level, maxMin) {
  const levels = INTERVALS[type].levels
  const top = Math.min(level, levels.length - 1)
  const tryOne = (l, sets) => {
    const s = scoreSession({ ...intervalText(type, { ...levels[l], sets }), kind: 'key', type })
    return s.minutes <= maxMin ? s : null
  }
  for (let l = top; l >= 0; l--) { const s = tryOne(l, levels[l].sets); if (s) return s }
  for (let l = top; l >= 0; l--) {
    for (let sets = levels[l].sets - 1; sets >= MIN_SETS; sets--) { const s = tryOne(l, sets); if (s) return s }
  }
  return null
}

// Steady sessions: the minutes are the builder's to choose.
export const steady = {
  recovery: min => scoreSession({ title: 'Recovery spin', structure: `${min}m Z1`, notes: 'Very easy: spin the legs, no efforts', kind: 'easy', type: 'recovery' }),
  endurance: min => scoreSession({ title: 'Endurance', structure: `${min}m Z2`, notes: 'Steady Z2: conversational', kind: 'easy', type: 'endurance' }),
  // A long ride; with tempo (build and peak) two 15-minute tempo efforts sit in the middle.
  long: (min, { tempo = false } = {}) => {
    if (tempo && min >= TEMPO_LONG_MIN) {
      const before = Math.round((min - 40) / 10) * 5, after = min - 40 - before
      return scoreSession({ title: 'Long ride with tempo', structure: `${before}m Z2; 2x(15m Z3; 5m Z2); ${after}m Z2`, notes: 'Fuel 60–90 g of carbs an hour', kind: 'long', type: 'long' })
    }
    return scoreSession({ title: 'Long ride', structure: `${min}m Z2`, notes: 'Fuel 60–90 g of carbs an hour', kind: 'long', type: 'long' })
  },
}
export const TEMPO_LONG_MIN = 120

// Race week and races.
export const openers = () => scoreSession({ title: 'Openers', structure: wrap('3x(1m 110%; 4m Z1); 3x(15s 150%; 2m45s Z1)'), notes: 'Short and sharp: wake the legs up for tomorrow', kind: 'opener', type: 'openers' })
export const race = (name, priority) => scoreSession({ title: name, structure: '1h30m Z3-Z4', notes: `Race (${priority}): the time is a placeholder, change it to the race's`, kind: 'race', type: 'race' })

// FTP tests (CIQ-138): titles isFtpTest() recognises; testKind() reads the kind back.
export const FTP_TEST_SESSIONS = {
  ramp: { title: 'FTP test (ramp)', structure: 'warm-up 10m Z1-Z2; ramp 20m 50-120%; cool-down 10m Z1', notes: 'Ramp test: 1-minute steps until you can\'t hold the power. Your FTP is 75% of your best minute.' },
  '20min': { title: 'FTP test (20 min)', structure: 'warm-up 15m Z1-Z2; 3x(1m 110%; 2m Z1); 5m Z2; 20m 100%; cool-down 15m Z1', notes: '20 minutes as hard as you can hold, evenly paced. Your FTP is 95% of its average power.' },
  '8min': { title: 'FTP test (2 × 8 min)', structure: 'warm-up 15m Z1-Z2; 2x(8m 105%; 10m Z1); cool-down 5m Z1', notes: 'Two 8-minute efforts as hard as you can hold. Your FTP is 90% of their average power.' },
}
export const ftpTest = kind => scoreSession({ ...(FTP_TEST_SESSIONS[kind] ?? FTP_TEST_SESSIONS.ramp), kind: 'key', type: 'test' })

// Strength (sport gym): not scored in TSS.
export const STRENGTH_MIN = 45
export const strength = () => ({ title: 'Strength', sport: 'gym', minutes: STRENGTH_MIN, tss: 0, notes: 'Squats, deadlifts, lunges, core. Lighter in peak and taper.', kind: 'gym', type: 'strength' })

// PT and mobility (sport mobility, CIQ-214): not scored in TSS; notes = exercises as 'name: amount; …',
// which the upload's reader turns into the item's exercise list.
export const MOBILITY_MIN = 20
export const mobility = () => ({ title: 'Mobility', sport: 'mobility', minutes: MOBILITY_MIN, tss: 0, notes: 'Hip flexor stretch: 2 x 45 s each side; Hamstring stretch: 2 x 45 s each side; Pigeon pose: 2 x 60 s each side; Foam roll quads and glutes: 5 min', kind: 'mobility', type: 'mobility' })
