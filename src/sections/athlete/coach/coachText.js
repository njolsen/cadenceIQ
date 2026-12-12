// The coach chat (CIQ-72): plain helpers for the panel.

// An answer's text → blocks to draw: { type: 'p', parts } or { type: 'list', items: [parts] },
// where parts are [{ text, bold }]. Claude writes light markdown (paragraphs, '-' / '*' / '1.'
// lists, **bold**, '#' headings); anything else shows as written. No HTML is ever produced.
export function answerBlocks(text) {
  const blocks = []
  let list = null
  for (const raw of String(text ?? '').split('\n')) {
    const line = raw.trim()
    const item = line.match(/^(?:[-*•]|\d+[.)])\s+(.*)$/)
    if (item) {
      if (!list) { list = { type: 'list', items: [] }; blocks.push(list) }
      list.items.push(inline(item[1]))
      continue
    }
    list = null
    if (!line) continue
    const heading = line.match(/^#{1,6}\s+(.*)$/)
    blocks.push({ type: 'p', parts: heading ? [{ text: heading[1], bold: true }] : inline(line) })
  }
  return blocks
}

function inline(s) {
  return s.split(/(\*\*[^*]+\*\*)/).filter(Boolean).map(p => (p.startsWith('**') && p.endsWith('**') && p.length > 4 ? { text: p.slice(2, -2), bold: true } : { text: p, bold: false }))
}

// What the coach looked at, as one line: 'Looked at rides 1–7 Dec, recovery 1–7 Dec'.
export function seenLine(seen = []) {
  return seen.length ? `Looked at ${seen.join(', ')}` : 'Answered without looking anything up'
}

// Questions to start with, from the story: they show while the conversation is empty.
export const STARTERS = [
  'Why was my readiness low this week?',
  'Am I on track for my A race?',
  'How has my fitness changed this month?',
  'Should I ride hard tomorrow?',
]

// Where to look while the coach is off: { key, label, why } (key → AthleteSection's place).
export const ELSEWHERE = [
  { key: 'overview', label: "Why? on today's Overview", why: 'the reasons behind today’s advice and what would change it' },
  { key: 'Journal', label: 'Analytics › Journal', why: 'readiness and advice against what you rode, day by day' },
  { key: 'Load', label: 'Analytics › Load', why: 'fitness, fatigue and form over time' },
  { key: 'Health', label: 'Analytics › Health', why: 'recovery, HRV, resting heart rate and sleep' },
  { key: 'calendar', label: 'Training & Racing Calendar', why: 'your plan, races and the projected form on race day' },
]
