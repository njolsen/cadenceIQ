// The CadenceIQ plan file format (CIQ-86): the one definition of what a plan file holds.
// The guide (calendar/PlanFileGuide.jsx), the template (public/cadenceiq-plan-template.csv),
// docs/plan-format.md and the upload (CIQ-87) all follow it; plain code reads the file, no AI.

// One table, one row per line of the plan. `type` says what the row is; a blank type is a session.
//   plan    the plan's name (title); optional, the file name is used otherwise
//   phase   a block of weeks: week = '1-4', title = its name, notes = its focus
//   week    a week's target: week = 3, tss = the week's TSS target, notes = a note for the week
//   session a workout: week + day (or date), title, duration, structure, key, notes, tss
export const PLAN_COLUMNS = [
  { key: 'type', label: 'type', help: 'session (or blank), phase, week or plan' },
  { key: 'week', label: 'week', help: 'Plan week, 1 = the first week. A phase uses a range: 1-4' },
  { key: 'day', label: 'day', help: 'Mon, Tue, Wed, Thu, Fri, Sat or Sun' },
  { key: 'date', label: 'date', help: 'Instead of week + day: the date as YYYY-MM-DD' },
  { key: 'title', label: 'title', help: 'Session name (or the phase or plan name)' },
  { key: 'sport', label: 'sport', help: 'bike (or blank), gym or mobility' },
  { key: 'duration', label: 'duration', help: 'Total time as h:mm, e.g. 1:30' },
  { key: 'structure', label: 'structure', help: 'Steps separated by ; (see below). Blank for gym, mobility or a free ride' },
  { key: 'key', label: 'key', help: 'yes for the week\'s key sessions, else blank' },
  { key: 'tss', label: 'tss', help: 'Optional. A session\'s planned TSS, or a week row\'s target' },
  { key: 'notes', label: 'notes', help: 'Anything else: cues, cadence, fuelling. A phase\'s focus' },
]

export const PLAN_DAYS = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun']

// Training zones by % of FTP (Coggan), and the % the upload rides each one at.
export const PLAN_ZONES = [
  { zone: 'Z1', name: 'Active recovery', range: 'under 55%', pct: 50 },
  { zone: 'Z2', name: 'Endurance', range: '56–75%', pct: 65 },
  { zone: 'Z3', name: 'Tempo', range: '76–90%', pct: 83 },
  { zone: 'Z4', name: 'Threshold', range: '91–105%', pct: 98 },
  { zone: 'Z5', name: 'VO2 max', range: '106–120%', pct: 113 },
  { zone: 'Z6', name: 'Anaerobic', range: '121–150%', pct: 130 },
  { zone: 'Z7', name: 'Sprint', range: 'over 150%', pct: 160 },
]

// The structure column, step by step.
export const STRUCTURE_RULES = [
  ['A step', 'a time and a target: 10m Z2, 20m 88-94%, 30s 150%'],
  ['Time', 'h, m or s: 1h, 45m, 1h30m, 30s'],
  ['Target', 'a zone (Z1–Z7, or a range like Z2-Z3) or % of FTP (95% or 88-94%). A range means ride inside it'],
  ['Repeats', 'sets x (steps): 4x(8m 100%; 4m Z1)'],
  ['Labels', 'optional words before the time: warm-up 15m Z1-Z2, cool-down 10m Z1'],
  ['Ramps', 'ramp, then a range: ramp 10m 50-75% (from the first number to the second)'],
]

// A short plan, used as the guide's example (the template and docs show the same rows).
export const EXAMPLE_ROWS = [
  { type: 'plan', title: 'Spring base' },
  { type: 'phase', week: '1-3', title: 'Base', notes: 'Aerobic volume' },
  { type: 'phase', week: '4', title: 'Recovery', notes: 'Absorb the work' },
  { type: 'week', week: '1', tss: '380' },
  { week: '1', day: 'Tue', title: 'Sweet spot 3x10', duration: '1:15', structure: 'warm-up 15m Z1-Z2; 3x(10m 88-94%; 5m Z1); cool-down 15m Z1', key: 'yes' },
  { week: '1', day: 'Thu', title: 'Endurance', duration: '1:30', structure: '90m Z2' },
  { week: '1', day: 'Fri', title: 'Strength', sport: 'gym', duration: '0:45', notes: 'Squats, deadlifts, core' },
  { week: '1', day: 'Fri', title: 'Hip mobility', sport: 'mobility', duration: '0:20', notes: 'Hip flexor stretch: 2 x 45 s each side; Pigeon pose: 2 x 60 s each side; Foam roll quads' },
  { week: '1', day: 'Sat', title: 'Long ride', duration: '3:00', structure: '3h Z2', key: 'yes', notes: 'Fuel 60 g carbs an hour' },
]

export const PLAN_FILE_TYPES = 'a spreadsheet (.xlsx or .csv), a Word table (.docx) or a PDF with a table'

const HEADER = PLAN_COLUMNS.map(c => c.label).join(',')
const ZONE_TEXT = 'Coggan: Z1 under 55% FTP, Z2 56-75%, Z3 76-90%, Z4 91-105%, Z5 106-120%, Z6 121-150%, Z7 over 150%'

// The file format as prompt text, shared by the conversion prompt below and Build my plan's
// prompt (lib/planIntake.js). tssRule: what to do with the tss column.
export function formatInstructions({ tssRule, extraRules = [] }) {
  return `Output a CSV file with these columns, in this order, and nothing else:
${HEADER}

Rows:
- One row per workout session (leave type blank). Use week (1 = the first week) and day (Mon, Tue, Wed, Thu, Fri, Sat, Sun). If the plan uses calendar dates instead, fill date as YYYY-MM-DD and leave week and day blank.
- One row with type "plan" and the plan's name in title.
- One row per phase or block: type "phase", week as a range like 1-4, the phase name in title and its focus in notes.
- If the plan gives a weekly load target in TSS, one row per week: type "week", week number, the target in tss.
- Rest days get no row.

Session columns:
- title: the session's name, short (e.g. "Sweet spot 3x10").
- sport: "bike" for any ride, "gym" for strength training, "mobility" for stretching, mobility, yoga or physical therapy (PT) work.
- duration: total time as h:mm (1:30 = 90 minutes).
- structure: the ride's steps separated by semicolons. Each step is a time (h, m or s: 1h30m, 10m, 30s) and a target, either a power zone Z1 to Z7 (${ZONE_TEXT}) or a percentage of FTP like 95% or 88-94%. Repeats are written sets x (steps), e.g. 4x(8m 100%; 4m Z1). You may start a step with warm-up, cool-down or ramp (ramp 10m 50-75% climbs from 50% to 75%). Convert heart-rate or effort (RPE) targets to the matching power zone. Leave structure blank for gym and mobility sessions and for rides with no set structure, and say what to do in notes.
- key: "yes" for the week's key sessions (the ones the plan says matter most, such as the main interval session and the long ride), otherwise blank.
- tss: ${tssRule}
- notes: anything else from the plan for that session (cadence, terrain, fuelling, alternatives). For a mobility session, list its exercises as name: amount, separated by semicolons (e.g. Hip flexor stretch: 2 x 45 s each side; Pigeon pose: 2 x 60 s each side).

Rules:
${[...extraRules, 'Put any text that contains a comma in double quotes.', 'Reply with the CSV as a downloadable file named plan.csv. If you can\'t make files, reply with only the CSV in one code block.'].map(r => `- ${r}`).join('\n')}

Example rows:
${HEADER}
${EXAMPLE_ROWS.map(csvRow).join('\n')}`
}

// Pasted into any AI chat together with the original plan. Plain text, no app data in it.
export const AI_PROMPT = `Turn the training plan I'm sharing into a table that a training app can read exactly.

${formatInstructions({
  tssRule: 'the session\'s TSS if the plan states it, otherwise blank. Don\'t estimate it.',
  extraRules: [
    'Keep every session in the plan and don\'t add, merge or change any, with one exception: if I tell you I don\'t know my FTP, add an FTP test in the first week before any % FTP sessions (a ramp test titled "FTP test", key = yes, structure warm-up 10m Z1-Z2; ramp 20m 50-120%; cool-down 10m Z1, the day after an easy day).',
  ],
})}`

// A row as one CSV line in PLAN_COLUMNS order, quoting values that need it.
export function csvRow(row) {
  return PLAN_COLUMNS.map(c => {
    const v = row[c.key] ?? ''
    return /[",\n]/.test(v) ? `"${v.replace(/"/g, '""')}"` : v
  }).join(',')
}
