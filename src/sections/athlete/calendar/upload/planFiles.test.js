import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { PlanFileError, parseDelimited, planText, readPlanFile } from './planFiles'
import { pdfPages, pdfPagesText, pdfTextToRows } from './planPdf'
import { readPlan } from './planRead'

const example = name => { const b = readFileSync(new URL(`../../../../../docs/plan-examples/${name}`, import.meta.url)); return b.buffer.slice(b.byteOffset, b.byteOffset + b.length) }
const summary = plan => ({
  name: plan.name, phases: plan.phases, weeks: plan.weeks, weeksCount: plan.weeksCount,
  sessions: plan.sessions.map(s => [s.planWeek, s.day, s.title, s.item.type, s.minutes, s.key, s.item.tss, s.issues.length]),
})

describe('reading plan files (CIQ-86 examples)', () => {
  it('reads the same plan from .csv, .xlsx, .docx and .pdf', async () => {
    const csv = readPlan(await readPlanFile('spring-base.csv', example('spring-base.csv')), 'spring-base.csv')
    expect(csv.ok).toBe(true)
    expect(csv.name).toBe('Spring base 4 weeks')
    expect(csv.sessions).toHaveLength(18)
    expect(csv.phases).toEqual([
      { name: 'Base', startWeek: 1, endWeek: 3, focus: 'Aerobic volume and sweet spot' },
      { name: 'Recovery', startWeek: 4, endWeek: 4, focus: 'Absorb the work' },
    ])
    expect(csv.weeks.map(w => w.tssTarget)).toEqual([380, 420, 460, 250])
    expect(csv.sessions.every(s => !s.issues.length)).toBe(true)
    for (const file of ['spring-base.xlsx', 'spring-base.docx']) {
      expect(summary(readPlan(await readPlanFile(file, example(file)), file)), file).toEqual(summary(csv))
    }
    const pdfjs = await import('pdfjs-dist/legacy/build/pdf.mjs')
    const pdf = readPlan(pdfTextToRows(await pdfPages(pdfjs, example('spring-base.pdf'))), 'spring-base.pdf')
    expect(summary(pdf)).toEqual(summary(csv))
  }, 20000)

  it('reads a plan given by dates, with planned TSS and a ride without structure', async () => {
    const plan = readPlan(await readPlanFile('coach-dates.csv', example('coach-dates.csv')), 'coach-dates.csv')
    expect(plan.name).toBe('Coach Sam\'s build, block 2')
    expect(plan.allDated).toBe(true)
    expect(plan.datedStart).toBe('2027-03-01')
    expect(plan.weeksCount).toBe(2)
    const group = plan.sessions.find(s => s.title === 'Group ride')
    expect(group.issues).toEqual(['No intensity given. We guessed Z3.'])
    expect(group.guess).toEqual({ duration: '2:30', structure: '2h30m Z3' })
    const ou = plan.sessions.find(s => s.title === 'Over-unders')
    expect(ou.item.tss).toBe(80) // the plan's own number
    expect(ou.minutes).toBe(70)
    expect(ou.planWeek).toBe(2)
  })

  it('refuses other files plainly', async () => {
    await expect(readPlanFile('plan.doc', new ArrayBuffer(4))).rejects.toThrow(PlanFileError)
    await expect(readPlanFile('plan.png', new ArrayBuffer(4))).rejects.toThrow('Choose a .csv')
    await expect(readPlanFile('plan.xlsx', new TextEncoder().encode('not a zip').buffer)).rejects.toThrow('damaged')
    expect(() => pdfTextToRows([[]])).toThrow('no text')
  })
})

describe('parseDelimited', () => {
  it('reads quoted fields, CRLF and a BOM', () => {
    expect(parseDelimited('﻿a,b\r\n"x, y","say ""hi"""\r\n')).toEqual([['a', 'b'], ['x, y', 'say "hi"']])
  })
  it('reads semicolon-separated files (structure quoted)', () => {
    expect(parseDelimited('type;week;title\n;1;"10m Z2; 5m Z1"\n')).toEqual([['type', 'week', 'title'], ['', '1', '10m Z2; 5m Z1']])
  })
})

describe('pdfTextToRows', () => {
  const item = (str, x, y) => ({ str, x, y, w: str.length * 3 })
  const header = ['type', 'week', 'day', 'title', 'duration', 'structure'].map((s, i) => item(s, i * 60, 500))
  it('puts words under the header columns and joins wrapped lines', () => {
    const rows = pdfTextToRows([[
      item('My plan', 0, 560), ...header,
      item('1', 60, 480), item('Tue', 120, 480), item('Sweet', 180, 480), item('spot', 200, 480), item('1:15', 240, 480), item('10m Z2;', 300, 480),
      item('5m Z1', 300, 471),
      item('1', 60, 455), item('Sat', 120, 455), item('Long', 180, 455), item('3:00', 240, 455), item('3h Z2', 300, 455),
    ]])
    expect(rows).toEqual([
      ['type', 'week', 'day', 'title', 'duration', 'structure'],
      ['', '1', 'Tue', 'Sweet spot', '1:15', '10m Z2; 5m Z1'],
      ['', '1', 'Sat', 'Long', '3:00', '3h Z2'],
    ])
  })
})

describe('a plan file as text, for AI reading (CIQ-88)', () => {
  it('gives the text of every kind of file, tables as tab-separated rows', async () => {
    const csv = await planText('spring-base.csv', example('spring-base.csv'))
    expect(csv.split('\n')[0]).toMatch(/^type,week,day/)
    const xlsx = await planText('spring-base.xlsx', example('spring-base.xlsx'))
    expect(xlsx.split('\n')[0]).toMatch(/^type\tweek\tday/)
    expect(xlsx).toContain('Spring base 4 weeks')
    const docx = await planText('spring-base.docx', example('spring-base.docx'))
    expect(docx).toMatch(/type\tweek\tday/)
    expect(docx).toContain('Spring base 4 weeks')
    const pdfjs = await import('pdfjs-dist/legacy/build/pdf.mjs')
    const pdf = pdfPagesText(await pdfPages(pdfjs, example('spring-base.pdf')))
    expect(pdf).toContain('Spring base 4 weeks')
    expect(pdf.split('\n').length).toBeGreaterThan(18)
  })

  it('says when a PDF has no text, and refuses old formats', async () => {
    expect(() => pdfPagesText([[], []])).toThrow(PlanFileError)
    await expect(planText('plan.doc', new ArrayBuffer(4))).rejects.toThrow(/\.docx/)
  })
})
