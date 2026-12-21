// Build my plan (CIQ-92): the questions a coach asks before writing a plan, and the prompt that
// turns the answers into a plan file in the CadenceIQ format (lib/planFormat.js). The rider pastes
// the prompt into an AI chat of their own and uploads the reply (CIQ-87); the app calls no AI.
// Only what the rider typed or chose goes into the prompt: numbers from their rides are shown as
// hints beside the questions, never copied in (Strava's terms don't allow its data in AI models).
import { PLAN_DAYS, formatInstructions } from './planFormat.js'
import { toIsoDate } from './dates.js'
import { weightToDisplay } from './units.js'

const EXPERIENCE = ['Under a year', '1–3 years', '3–5 years', 'Over 5 years']
export const TESTS = [
  { value: 'ramp', label: 'Ramp test', prompt: 'a ramp test (1-minute steps to exhaustion; FTP = 75% of the best minute)' },
  { value: '20min', label: '20-minute test', prompt: 'a 20-minute all-out test after an opener (FTP = 95% of its average power)' },
  { value: '8min', label: '2 × 8-minute test', prompt: 'two 8-minute all-out efforts with 10 minutes easy between (FTP = 90% of their average)' },
  { value: 'field', label: 'Hard efforts in rides', prompt: 'no formal test: hard efforts in normal rides (an all-out 5 and 20 minutes inside a key session)' },
  { value: 'none', label: 'No testing', prompt: 'no testing: keep the FTP I gave and leave tests out' },
]
const RETEST = ['At the start of each block', 'Every 6 weeks', 'Only at the start']
const SETTING = ['Mostly indoors', 'A mix', 'Mostly outdoors']
const STRENGTH = ['None', 'Once a week', 'Twice a week', 'Three times a week']

// The form, section by section. type: text | textarea | number | date | choice | days | check.
// hint: a key of the hints intakeHints() gives (shown beside the question, never sent).
export const INTAKE_SECTIONS = [
  {
    key: 'goals', title: 'Goals',
    fields: [
      { key: 'mainGoal', label: 'What do you want next season to be about?', type: 'textarea', required: true, placeholder: 'e.g. Win a Cat 3 crit, finish a 200-mile gravel race under 12 hours, raise my FTP to 300 W' },
      { key: 'events', label: 'Your target events', type: 'textarea', placeholder: 'Name, date and A / B / C for each', help: 'Filled from your season. A races are the ones to peak for.' },
      { key: 'measure', label: 'How will you know it went well?', type: 'text', placeholder: 'e.g. top 10, a time, a power number' },
    ],
  },
  {
    key: 'start', title: 'Starting point',
    fields: [
      { key: 'ftp', label: 'FTP (W)', type: 'number', min: 50, max: 600, help: 'From your profile. Leave it empty if you don\'t know it: the plan then starts with an FTP test.' },
      { key: 'ftpUnknown', label: 'I don\'t know my FTP', type: 'check' },
      { key: 'weight', label: 'Weight', type: 'number', unit: 'weight', min: 30, max: 450 },
      { key: 'hoursNow', label: 'Hours a week you ride now', type: 'number', min: 0, max: 40, step: 0.5, hint: 'hours' },
      { key: 'tssNow', label: 'TSS a week now, if you know it', type: 'number', min: 0, max: 2000, hint: 'tss' },
      { key: 'experience', label: 'Years of structured training', type: 'choice', options: EXPERIENCE },
      { key: 'recently', label: 'Anything that set you back lately?', type: 'text', placeholder: 'Time off, illness, a crash' },
    ],
  },
  {
    key: 'testing', title: 'Testing',
    fields: [
      { key: 'testMethod', label: 'How do you prefer to test FTP?', type: 'choice', options: TESTS.map(t => t.label) },
      { key: 'retest', label: 'How often to retest', type: 'choice', options: RETEST },
    ],
  },
  {
    key: 'commitment', title: 'Commitment',
    fields: [
      { key: 'startDate', label: 'Plan starts', type: 'date', required: true, help: 'Week 1 is the Monday-to-Sunday week of this date.' },
      { key: 'weeks', label: 'Weeks', type: 'number', min: 4, max: 52, required: true, help: 'To your A race when there is one.' },
      { key: 'hoursPlanned', label: 'Hours a week you can train', type: 'number', min: 1, max: 40, step: 0.5, required: true },
      { key: 'trainingDays', label: 'Days you can train', type: 'days' },
      { key: 'longDay', label: 'Long ride day', type: 'choice', options: PLAN_DAYS },
      { key: 'weekdayMax', label: 'Longest weekday session (minutes)', type: 'number', min: 20, max: 300, step: 5 },
      { key: 'setting', label: 'Indoors or out', type: 'choice', options: SETTING },
    ],
  },
  {
    key: 'life', title: 'Life',
    fields: [
      { key: 'work', label: 'Work and family', type: 'textarea', placeholder: 'e.g. Office job 8–5, two kids, mornings are best' },
      { key: 'busy', label: 'Busy weeks, travel or holidays ahead', type: 'textarea', placeholder: 'e.g. Away 10–17 March, no bike' },
    ],
  },
  {
    key: 'health', title: 'Strength and health',
    fields: [
      { key: 'strength', label: 'Strength training', type: 'choice', options: STRENGTH },
      { key: 'mobility', label: 'Stretching, mobility or PT', type: 'choice', options: STRENGTH },
      { key: 'lab', label: 'Lab test results (lactate or VO2 max)', type: 'textarea', placeholder: 'e.g. Lactate test Nov 2026: LT1 190 W / 138 bpm, LT2 272 W / 168 bpm' },
      { key: 'injuries', label: 'Injuries or limits to work around', type: 'textarea', placeholder: 'e.g. Sore knee on long climbs' },
      { key: 'recovery', label: 'Sleep and recovery', type: 'text', placeholder: 'e.g. 7 hours on weeknights, recover slowly after racing' },
    ],
  },
  {
    key: 'preferences', title: 'Preferences',
    fields: [
      { key: 'likes', label: 'Sessions you like or want more of', type: 'text', placeholder: 'e.g. Over-unders, long gravel rides' },
      { key: 'dislikes', label: 'Sessions you\'d rather avoid', type: 'text', placeholder: 'e.g. Long indoor endurance' },
      { key: 'notes', label: 'Anything else your coach should know', type: 'textarea' },
    ],
  },
]

const FIELDS = INTAKE_SECTIONS.flatMap(s => s.fields)
const MAX_TEXT = 1000

// Saved answers → only known fields, trimmed, numbers in range, days from PLAN_DAYS.
export function cleanIntake(raw) {
  const out = {}
  for (const f of FIELDS) {
    const v = raw?.[f.key]
    if (f.type === 'days') {
      if (Array.isArray(v)) out[f.key] = PLAN_DAYS.filter(d => v.includes(d))
    } else if (f.type === 'number') {
      const n = v === '' || v == null ? NaN : Number(v)
      if (Number.isFinite(n) && n >= f.min && n <= f.max) out[f.key] = n
    } else if (f.type === 'date') {
      if (typeof v === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(v)) out[f.key] = v
    } else if (f.type === 'choice') {
      if (f.options.includes(v)) out[f.key] = v
    } else if (f.type === 'check') {
      if (v === true) out[f.key] = true
    } else if (typeof v === 'string' && v.trim()) {
      out[f.key] = v.trim().slice(0, MAX_TEXT)
    }
  }
  return out
}

// What's missing before the prompt can be copied: the required fields' labels.
export function intakeMissing(answers) {
  const a = cleanIntake(answers)
  return FIELDS.filter(f => f.required && a[f.key] == null).map(f => f.label)
}

function mondayOf(iso) {
  const d = new Date(`${iso}T12:00:00`)
  d.setDate(d.getDate() - ((d.getDay() + 6) % 7))
  return toIsoDate(d)
}
function addDays(iso, n) {
  const d = new Date(`${iso}T12:00:00`)
  d.setDate(d.getDate() + n)
  return toIsoDate(d)
}
const dateText = iso => new Date(`${iso}T12:00:00`).toLocaleDateString('en-US', { weekday: 'short', month: 'short', day: 'numeric', year: 'numeric' })

// The first answers for a rider with nothing saved, from what they entered in the app:
// profile FTP and weight (in their units), the season's upcoming races, a start date (next
// Monday) and a length (to the first A race, else 12 weeks). Ride numbers are hints only.
export function intakePrefill({ profile, races, today }) {
  const next = mondayOf(today) === today ? today : addDays(mondayOf(today), 7)
  const upcoming = (races ?? []).filter(r => r.date >= today).sort((a, b) => a.date.localeCompare(b.date))
  const aRace = upcoming.find(r => r.priority === 'A Race')
  const weeks = aRace ? Math.min(52, Math.max(4, Math.floor(Math.round((new Date(`${aRace.date}T12:00:00`) - new Date(`${next}T12:00:00`)) / 864e5) / 7) + 1)) : 12
  const answers = {
    startDate: next,
    weeks,
    events: upcoming.slice(0, 12).map(r => `${r.name}, ${dateText(r.date)}, ${r.priority?.[0] ?? 'C'}`).join('\n'),
  }
  if (profile?.ftp) answers.ftp = profile.ftp
  if (profile?.weight) answers.weight = weightToDisplay(profile.weight, profile.units)
  return cleanIntake(answers)
}

// Hints from the rider's own rides, shown beside the questions (never in the prompt).
// rides: [{ date, est_tss, moving_time_s }]; the last 6 full Monday-to-Sunday weeks.
export function intakeHints(rides, today) {
  const thisWeek = mondayOf(today)
  const from = addDays(thisWeek, -42)
  const weeks = new Map()
  for (const r of rides ?? []) {
    if (!r.date || r.date < from || r.date >= thisWeek) continue
    const w = weeks.get(mondayOf(r.date)) ?? { tss: 0, s: 0 }
    w.tss += Number(r.est_tss) || 0
    w.s += Number(r.moving_time_s) || 0
    weeks.set(mondayOf(r.date), w)
  }
  const ridden = [...weeks.values()].filter(w => w.s > 0)
  if (ridden.length < 2) return {}
  const avg = k => ridden.reduce((a, w) => a + w[k], 0) / ridden.length
  return {
    hours: `Your rides: about ${Math.round(avg('s') / 1800) / 2} h a week (last 6 weeks)`,
    tss: `Your rides: about ${Math.round(avg('tss') / 5) * 5} TSS a week (last 6 weeks)`,
  }
}

const line = (label, value) => (value == null || value === false || value === '' || (Array.isArray(value) && !value.length) ? null : `- ${label}: ${Array.isArray(value) ? value.join(', ') : value}`)

// No FTP yet (CIQ-138): the FTP is empty or "I don't know my FTP" is ticked. A ticked box wins
// over a number, since the rider says the number isn't one they trust.
export const ftpUnknown = a => Boolean(a.ftpUnknown) || a.ftp == null

// The test to open the plan with when there's no FTP: the rider's preferred formal test, else a ramp test.
const firstTest = a => TESTS.find(t => t.label === a.testMethod && ['ramp', '20min', '8min'].includes(t.value)) ?? TESTS[0]

// The brief: every answer the rider gave, under the form's headings. Empty ones are left out.
function brief(a, units) {
  const weightUnit = units === 'metric' ? 'kg' : 'lb'
  const test = TESTS.find(t => t.label === a.testMethod)
  const parts = [
    ['Goals', [line('Main goal', a.mainGoal), a.events && `- Target events (A = peak for it, B = ride it well without a full taper, C = train through):\n${a.events.split('\n').map(l => `  - ${l}`).join('\n')}`, line('Success looks like', a.measure)]],
    ['Starting point', [line('FTP', ftpUnknown(a) ? 'I don\'t know it yet' : `${a.ftp} W`), line('Weight', a.weight && `${a.weight} ${weightUnit}`),
      line('Riding now', a.hoursNow != null && `${a.hoursNow} hours a week`), line('Weekly TSS now', a.tssNow),
      line('Years of structured training', a.experience), line('Recent setbacks', a.recently)]],
    ['Testing', [line('Test method', ftpUnknown(a) && test?.value === 'none' ? null : test?.prompt), line('Retest', a.testMethod === 'No testing' ? null : a.retest)]],
    ['Time available', [line('Hours a week I can train', a.hoursPlanned), line('Days I can train', a.trainingDays),
      line('Long ride day', a.longDay), line('Longest weekday session', a.weekdayMax && `${a.weekdayMax} minutes`), line('Indoors or out', a.setting)]],
    ['Life', [line('Work and family', a.work), line('Busy weeks, travel or holidays', a.busy)]],
    ['Strength and health', [line('Strength training', a.strength), line('Stretching, mobility or PT', a.mobility), line('Lab test results', a.lab), line('Injuries or limits', a.injuries), line('Sleep and recovery', a.recovery)]],
    ['Preferences', [line('Sessions I like', a.likes), line('Sessions to avoid', a.dislikes), line('Other notes', a.notes)]],
  ]
  return parts.map(([h, ls]) => [h, ls.filter(Boolean)]).filter(([, ls]) => ls.length)
    .map(([h, ls]) => `${h}\n${ls.join('\n')}`).join('\n\n')
}

// The prompt to paste into an AI chat: who to be, the brief, how to build the plan, then the
// file format. answers: the form's (cleaned here); units: the profile's, for weight.
export function intakePrompt(answers, { units } = {}) {
  const a = cleanIntake(answers)
  const weeks = a.weeks ?? 12
  const start = a.startDate
  const aRaces = (a.events ?? '').split('\n').filter(l => /,\s*A\s*$/.test(l))
  const plan = [
    `The plan is ${weeks} weeks long${start ? `. Week 1 is the week of Monday ${dateText(mondayOf(start))}` : ''}${start ? `, so week ${weeks} ends on Sunday ${dateText(addDays(mondayOf(start), weeks * 7 - 1))}` : ''}. Use week and day for every session, not dates.`,
    aRaces.length
      ? 'Periodise backward from the A event(s): base, then build, then a short peak, a taper and race week, so I arrive fresh and at my best. After an A event, an easy recovery week. Work out each event\'s plan week from its date and put it on its day as a session row titled with the event name and "Race" in notes.'
      : 'With no A event, build steadily: base, then build blocks, ending with a lighter week.',
    'Load in 3-week build / 1-week recovery cycles (2:1 if I say I recover slowly). Start the first week near what I ride now and grow the weekly load by no more than 5–10% a week.',
    'Stay inside the hours I can train and only use the days I can train, with the long ride on my long ride day and weekday sessions no longer than my limit. Plan around my busy weeks and travel: lighter or no riding then.',
    'Each week has one to three key sessions (key = yes); everything else is easy endurance or recovery. Keep most of the time in Z1–Z2.',
    ftpUnknown(a)
      ? `I don't know my FTP yet, so the plan starts by finding it: in week 1, the day after an easy day, schedule ${firstTest(a).prompt} as a key session (key = yes) with "FTP test" in the title. Before it, only easy riding by feel (RPE 3–4 out of 10, able to talk; structure in Z1–Z2 only) and no session in % of FTP. Then retest every 6–8 weeks, at the start of a block, as sessions with "FTP test" in the title.`
      : a.testMethod && a.testMethod !== 'No testing' ? 'Schedule the FTP tests I asked for as sessions with "FTP test" in the title, after an easier day.' : null,
    a.strength && a.strength !== 'None' ? `Add strength sessions (sport gym) ${a.strength.toLowerCase()} on days that don't spoil the next key session; lighter in peak and taper.` : null,
    a.mobility && a.mobility !== 'None' ? `Add stretching / mobility / PT sessions (sport mobility, about 20 minutes, blank structure) ${a.mobility.toLowerCase()}, on rest or easy days, with the exercises in notes as "name: amount" separated by semicolons.` : null,
    a.lab ? 'Use my lab test results to set the intensities: LT1 is the top of Z2 (keep endurance rides below it) and LT2 is threshold (Z4 work sits just under or at it), and say in the notes when a session is set from them.' : null,
    'Work around my injuries and limits, and favour the sessions I like where they do the same job.',
    'Name every phase (type phase rows) and give every week a TSS target (type week rows) that its sessions add up to.',
  ].filter(Boolean)

  return `You are an experienced cycling coach. Write a training plan for me from the brief below, as a table a training app can read exactly.

My brief
${brief(a, units)}

How to build the plan
${plan.map(p => `- ${p}`).join('\n')}

The file
${formatInstructions({
    tssRule: 'your estimate of the session\'s TSS (hours × intensity factor² × 100, at my FTP). On a week row, the week\'s target.',
    extraRules: ['Name the plan after my main goal (a type plan row).', 'Reply with the plan file only: no explanation before or after it.'],
  })}`
}
