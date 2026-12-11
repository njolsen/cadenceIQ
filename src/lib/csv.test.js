import { describe, it, expect } from 'vitest'
import { toCsv } from './csv'

describe('toCsv', () => {
  it('writes a header from every key and quotes what needs it', () => {
    const csv = toCsv([
      { date: '2026-12-11', note: 'Felt "good", legs fresh' },
      { date: '2026-12-10', blocks: [{ start: 9 }], extra: null },
    ])
    expect(csv).toBe('date,note,blocks,extra\r\n'
      + '2026-12-11,"Felt ""good"", legs fresh",,\r\n'
      + '2026-12-10,,"[{""start"":9}]",\r\n')
  })

  it('keeps line breaks inside a quoted cell', () => {
    expect(toCsv([{ a: 'one\ntwo' }])).toBe('a\r\n"one\ntwo"\r\n')
  })
})
