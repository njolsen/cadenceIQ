import { describe, it, expect } from 'vitest'
import { friendCodeFromSearch, friendLink, friendState, splitFriends } from './friends'

describe('friends (CIQ-253)', () => {
  it('reads the code from an invite link', () => {
    const link = friendLink('https://x.test', '3f9a0c21b7d4')
    expect(friendCodeFromSearch(new URL(link).search)).toBe('3f9a0c21b7d4')
    expect(friendCodeFromSearch('?friend=3F9A0C21B7D4')).toBe('3f9a0c21b7d4')
    expect(friendCodeFromSearch('?friend=nope')).toBeNull()
    expect(friendCodeFromSearch('?join=3f9a0c21b7d4')).toBeNull()
  })

  it('sorts riders by how you stand with them', () => {
    const list = [{ userId: 'a', state: 'friend' }, { userId: 'b', state: 'incoming' }, { userId: 'c', state: 'blocked' }]
    const s = splitFriends(list)
    expect([s.friends, s.incoming, s.outgoing, s.blocked].map(x => x.map(f => f.userId))).toEqual([['a'], ['b'], [], ['c']])
    expect(friendState(list, 'b')).toBe('incoming')
    expect(friendState(list, 'z')).toBeNull()
  })
})
