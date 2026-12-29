import { describe, expect, it } from 'vitest'
import { followCodeFromSearch, followLink, followState, requestsLabel, splitFollows } from './follows'

const rider = (userId, following = null, follower = null, blocked = false) => ({ userId, following, follower, blocked })
const list = [
  rider('both', 'accepted', 'accepted'),
  rider('asking', null, 'pending'),
  rider('asked', 'pending'),
  rider('fan', null, 'accepted'),
  rider('gone', null, null, true),
]
const ids = rows => rows.map(r => r.userId)

describe('follows', () => {
  it('sorts riders into requests, followers, following, asked and blocked', () => {
    const s = splitFollows(list)
    expect(ids(s.requests)).toEqual(['asking'])
    expect(ids(s.followers)).toEqual(['both', 'fan'])
    expect(ids(s.following)).toEqual(['both'])
    expect(ids(s.asked)).toEqual(['asked'])
    expect(ids(s.blocked)).toEqual(['gone'])
  })

  it('says what the Follow button should show', () => {
    expect(followState(list, 'both')).toBe('following')
    expect(followState(list, 'asked')).toBe('requested')
    expect(followState(list, 'fan')).toBe('none')
    expect(followState(list, 'gone')).toBe('blocked')
    expect(followState(list, 'new')).toBe('none')
  })

  it('reads and writes the follow link', () => {
    expect(followLink('https://x.test', '0123456789ab')).toBe('https://x.test/social?friend=0123456789ab')
    expect(followCodeFromSearch('?friend=0123456789AB')).toBe('0123456789ab')
    expect(followCodeFromSearch('?friend=nope')).toBeNull()
    expect(requestsLabel(1)).toBe('1 follow request')
    expect(requestsLabel(2)).toBe('2 follow requests')
  })
})
