import { describe, it, expect } from 'vitest'
import { spendRows, cacheShare, dollars, modelName, handoverLine, tierRows, peakModelsLine } from './aiSpend'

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

  it('shows the chat starting small and how often it hands over (CIQ-153)', () => {
    const models = { chat_first: { model: 'claude-haiku-5-5', effort: 'low' }, chat: { model: 'claude-sonnet-5-5', effort: 'low' } }
    expect(spendRows({ models }).find(r => r.job === 'chat').model).toBe('Haiku 5.5 → Sonnet 5.5')
    expect(spendRows({ models: { chat: models.chat } }).find(r => r.job === 'chat').model).toBe('Sonnet 5.5')
    expect(handoverLine({ chat: { calls: 12, handedOver: 3, costUsd: 0.36 } })).toBe('Handed over 3 of 12 questions (25%) · $0.03 a question')
    expect(handoverLine({ chat: { calls: 0 } })).toBeNull()
    expect(handoverLine({})).toBeNull()
  })

  it('formats small amounts and unknown models', () => {
    expect(dollars(0.004)).toBe('<$0.01')
    expect(dollars(1.5)).toBe('$1.50')
    expect(cacheShare({})).toBeNull()
    expect(modelName('claude-new')).toBe('claude-new')
  })
})

describe('AI spend by tier (CIQ-160)', () => {
  it('lists each tier with calls, riders and cost per rider', () => {
    const rows = tierRows({ free: { calls: 0, costUsd: 0, riders: 0 }, base: { calls: 40, costUsd: 0.8, riders: 4 }, peak: { calls: 10, costUsd: 0.5, riders: 1 }, unknown: { calls: 0, costUsd: 0, riders: 0 } })
    expect(rows.map(r => r.tier)).toEqual(['free', 'base', 'peak'])
    expect(rows[0]).toEqual({ tier: 'free', label: 'Free', calls: 0, riders: 0, cost: '$0', perRider: '—' })
    expect(rows[1]).toEqual({ tier: 'base', label: 'Base', calls: 40, riders: 4, cost: '$0.80', perRider: '$0.20' })
    expect(tierRows({ unknown: { calls: 2, costUsd: 0.1, riders: 1 } }).at(-1)).toMatchObject({ label: 'Before tiers', calls: 2 })
  })

  it("says which models Peak's jobs run on", () => {
    expect(peakModelsLine({ chat: 'claude-opus-5-5', review: 'claude-opus-5-5', plan: 'claude-opus-5-5' })).toBe('Peak: coach chat, weekly review and plans on Opus 5.5')
    expect(peakModelsLine({ chat: 'claude-opus-5-5', plan: 'claude-sonnet-5-5' })).toBe('Peak: coach chat on Opus 5.5; plans on Sonnet 5.5')
    expect(peakModelsLine({})).toBeNull()
  })
})
