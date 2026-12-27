import { describe, expect, it } from 'vitest'
import { suggestedFriends } from './suggestions'

const groups = [{ id: 'a', name: 'Crew' }, { id: 'b', name: 'Club' }]
const rider = userId => ({ userId, firstName: userId })
const names = list => list.map(m => [m.userId, m.groupName])

describe('suggestedFriends', () => {
  const rosters = { a: ['me', 'sam', 'alex', 'jo'].map(rider), b: ['sam', 'kit', 'lee'].map(rider) }
  const friends = [{ userId: 'alex', state: 'friend' }, { userId: 'jo', state: 'blocked' }, { userId: 'kit', state: 'outgoing' }]

  it('offers group-mates once, never me or anyone already added, asked or blocked', () => {
    expect(names(suggestedFriends([], groups, rosters, friends, 'me'))).toEqual([['sam', 'Crew'], ['lee', 'Club']])
  })
  it('puts beta testers first, with their group when there is one', () => {
    const testers = ['lee', 'pat', 'alex', 'me'].map(rider)
    expect(names(suggestedFriends(testers, groups, rosters, friends, 'me'))).toEqual([['lee', 'Club'], ['pat', null], ['sam', 'Crew']])
  })
  it('is empty with no testers or groups', () => {
    expect(suggestedFriends([], [], {}, [], 'me')).toEqual([])
  })
})
