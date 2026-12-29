import { describe, expect, it } from 'vitest'
import { suggestedRiders } from './suggestions'

const tester = userId => ({ userId, firstName: userId })

describe('suggestedRiders', () => {
  it('offers followers first, then testers, each once, never yourself or anyone followed or blocked', () => {
    const follows = [
      { userId: 'fan', following: null, follower: 'accepted' },
      { userId: 'done', following: 'accepted', follower: 'accepted' },
      { userId: 'asked', following: 'pending', follower: null },
      { userId: 'out', blocked: true },
    ]
    const testers = ['me', 'fan', 'new', 'done', 'asked', 'out'].map(tester)
    expect(suggestedRiders(testers, follows, 'me').map(r => [r.userId, r.followsYou]))
      .toEqual([['fan', true], ['new', false]])
  })
})
