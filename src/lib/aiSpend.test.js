import { describe, it, expect } from 'vitest'
import { spendRows, cacheShare, dollars, modelName } from './aiSpend'

describe('AI spend by job (CIQ-151)', () => {
  it('lists every job with its model, effort, calls, cost and cache share', () => {
    const rows = spendRows({
      models: { story: { model: 'claude-haiku-5-5', effort: 'low' }, chat: { model: 'claude-sonnet-5-5', effort: 'low' }, plan: { model: 'claude-sonnet-5-5', effort: 'medium' } },
      byJob: { chat: { calls: 3, costUsd: 0.0412, inputTokens: 500, cacheReadTokens: 3000, cacheWriteTokens: 1500 } },
    })
    expect(rows.map(r => r.job)).toEqual(['story', 'chat', 'review', 'plan_read', 'plan_build'])
    expect(rows[1]).toEqual({ job: 'chat', label: 'Coach chat', model: 'Sonnet 5.5', effort: 'low', calls: 3, cost: '$0.04', cache: 60 })
    expect(rows[0]).toMatchObject({ model: 'Haiku 5.5', calls: 0, cost: '$0', cache: null })
    expect(rows[2]).toMatchObject({ model: '—', effort: '—' })
    expect(rows[3]).toMatchObject({ model: 'Sonnet 5.5', effort: 'medium' })
  })

  it('formats small amounts and unknown models', () => {
    expect(dollars(0.004)).toBe('<$0.01')
    expect(dollars(1.5)).toBe('$1.50')
    expect(cacheShare({})).toBeNull()
    expect(modelName('claude-new')).toBe('claude-new')
  })
})
