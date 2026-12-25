import { describe, expect, it } from 'vitest'
import { suggestedFriends } from './suggestions'

const groups = [{ id: 'a', name: 'Crew' }, { id: 'b', name: 'Club' }]
const rider = userId => ({ userId, firstName: userId })

describe('suggestedFriends', () => {
  it('offers group-mates once, never me or anyone already added, asked or blocked', () => {
    const rosters = { a: ['me', 'sam', 'alex', 'jo'].map(rider), b: ['sam', 'kit', 'lee'].map(rider) }
    const friends = [{ userId: 'alex', state: 'friend' }, { userId: 'jo', state: 'blocked' }, { userId: 'kit', state: 'outgoing' }]
    expect(suggestedFriends(groups, rosters, friends, 'me').map(m => [m.userId, m.groupName])).toEqual([['sam', 'Crew'], ['lee', 'Club']])
  })
  it('is empty with no groups', () => {
    expect(suggestedFriends([], {}, [], 'me')).toEqual([])
  })
})
