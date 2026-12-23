import { describe, expect, it } from 'vitest'
import { audienceOf, sharingChanges } from './sharing'

const groups = [{ id: 'a', mine: { shareRides: true } }, { id: 'b', mine: { shareRides: false } }]

describe('ride sharing', () => {
  it('reads the audience from what’s saved', () => {
    expect(audienceOf({ friends: true }, [])).toBe('friends')
    expect(audienceOf({ friends: false }, groups)).toBe('groups')
    expect(audienceOf({ friends: false }, [groups[1]])).toBe('me')
  })

  it('changes only the groups whose switch moves', () => {
    expect(sharingChanges('me', new Set(['a']), groups)).toEqual({ friends: false, changes: [{ groupId: 'a', share: false }] })
    expect(sharingChanges('friends', new Set(['a', 'b']), groups)).toEqual({ friends: true, changes: [{ groupId: 'b', share: true }] })
    expect(sharingChanges('groups', new Set(['a']), groups)).toEqual({ friends: false, changes: [] })
  })
})
