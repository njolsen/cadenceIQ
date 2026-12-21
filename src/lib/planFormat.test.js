import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { AI_PROMPT, EXAMPLE_ROWS, PLAN_COLUMNS, PLAN_DAYS, csvRow } from './planFormat'

const root = new URL('../../', import.meta.url)
const read = path => readFileSync(new URL(path, root), 'utf8')
const header = PLAN_COLUMNS.map(c => c.label).join(',')

// A small CSV reader (quoted fields, doubled quotes): enough to check the example files.
function parseCsv(text) {
  const rows = []; let row = [], field = '', quoted = false
  for (let i = 0; i < text.length; i++) {
    const ch = text[i]
    if (quoted) {
      if (ch === '"' && text[i + 1] === '"') { field += '"'; i++ } else if (ch === '"') quoted = false
      else field += ch
    } else if (ch === '"') quoted = true
    else if (ch === ',') { row.push(field); field = '' }
    else if (ch === '\n') { row.push(field); rows.push(row); row = []; field = '' }
    else field += ch
  }
  if (field || row.length) { row.push(field); rows.push(row) }
  return rows.map(r => Object.fromEntries(PLAN_COLUMNS.map((c, i) => [c.key, r[i] ?? ''])))
}

// The structure column's grammar (STRUCTURE_RULES), as minutes: steps split on ';' outside
// brackets, each '[label words] time target' or 'sets x (steps)'.
const TIME = /^(?:(\d+)h)?(?:(\d+)m)?(?:(\d+)s)?$/
const TARGET = /^(?:Z[1-7](?:-Z[1-7])?|\d{2,3}(?:-\d{2,3})?%)$/
function splitSteps(text) {
  const out = []; let depth = 0, cur = ''
  for (const ch of text) {
    if (ch === '(') depth++
    if (ch === ')') depth--
    if (ch === ';' && depth === 0) { out.push(cur.trim()); cur = '' } else cur += ch
  }
  out.push(cur.trim())
  return out
}
function structureMinutes(text) {
  return splitSteps(text).reduce((sum, step) => {
    const rep = step.match(/^(\d+)x\((.*)\)$/)
    if (rep) return sum + Number(rep[1]) * structureMinutes(rep[2])
    const words = step.split(/\s+/)
    const [time, target] = words.slice(-2)
    const t = time?.match(TIME)
    if (!t || !time || !TARGET.test(target)) throw new Error(`bad step: ${step}`)
    if (words.includes('ramp') && !target.includes('-')) throw new Error(`ramp needs a range: ${step}`)
    return sum + Number(t[1] ?? 0) * 60 + Number(t[2] ?? 0) + Number(t[3] ?? 0) / 60
  }, 0)
}
const hmm = d => { const [h, m] = d.split(':').map(Number); return h * 60 + m }

function checkPlan(rows) {
  for (const r of rows) {
    expect(['', 'session', 'phase', 'week', 'plan']).toContain(r.type)
    if (r.type === 'phase') expect(r.week).toMatch(/^\d+(-\d+)?$/)
    if (r.type === 'week') expect(r.week).toMatch(/^\d+$/)
    if (r.type !== '' && r.type !== 'session') continue
    expect(r.title).not.toBe('')
    if (r.date) expect(r.date).toMatch(/^\d{4}-\d{2}-\d{2}$/)
    else { expect(r.week).toMatch(/^\d+$/); expect(PLAN_DAYS).toContain(r.day) }
    expect(['', 'bike', 'gym', 'mobility']).toContain(r.sport)
    expect(['', 'yes']).toContain(r.key)
    expect(r.duration).toMatch(/^\d+:[0-5]\d$/)
    if (r.structure) expect(Math.round(structureMinutes(r.structure)), r.title).toBe(hmm(r.duration))
  }
}

describe('plan file format', () => {
  it('the downloadable template is the guide\'s example', () => {
    expect(read('public/cadenceiq-plan-template.csv')).toBe([header, ...EXAMPLE_ROWS.map(csvRow)].join('\n') + '\n')
  })

  it('the example rows follow the format, and each structure adds up to its duration', () => {
    checkPlan(parseCsv(read('public/cadenceiq-plan-template.csv')).slice(1))
  })

  it.each(['spring-base.csv', 'coach-dates.csv'])('docs/plan-examples/%s follows the format', file => {
    const text = read(`docs/plan-examples/${file}`)
    expect(text.split('\n')[0]).toBe(header)
    checkPlan(parseCsv(text).slice(1))
  })

  it('quotes values with commas or quotes', () => {
    expect(csvRow({ title: 'Squats, core', notes: 'say "go"' })).toBe(',,,,"Squats, core",,,,,,"say ""go"""')
  })

  it('the AI prompt names every column and includes the example', () => {
    expect(AI_PROMPT).toContain(header)
    expect(AI_PROMPT).toContain(csvRow(EXAMPLE_ROWS[4]))
  })

  it('rejects a step without a target', () => {
    expect(() => structureMinutes('10m; 3x(5m Z4; 5m Z1)')).toThrow('bad step')
  })
})
