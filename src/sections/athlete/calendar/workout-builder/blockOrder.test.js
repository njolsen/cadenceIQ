import { describe, expect, it } from 'vitest'
import { dropPlace, insertBlock, moveBlock } from './blockOrder'

const list = ['a', 'b', 'c'].map(id => ({ id }))
const ids = blocks => blocks.map(b => b.id).join('')

describe('placing blocks', () => {
  it('puts a new block where it is dropped', () => {
    expect(ids(insertBlock(list, 0, { id: 'x' }))).toBe('xabc')
    expect(ids(insertBlock(list, 2, { id: 'x' }))).toBe('abxc')
    expect(ids(insertBlock(list, 3, { id: 'x' }))).toBe('abcx')
  })

  it('moves a block up or down', () => {
    expect(ids(moveBlock(list, 'c', 0))).toBe('cab')
    expect(ids(moveBlock(list, 'a', 3))).toBe('bca')
    expect(ids(moveBlock(list, 'a', 2))).toBe('bac')
  })

  it('leaves the list alone when nothing would change', () => {
    expect(moveBlock(list, 'b', 1)).toBe(list)
    expect(moveBlock(list, 'b', 2)).toBe(list)
    expect(moveBlock(list, 'a', -1)).toBe(list)
    expect(moveBlock(list, 'c', 4)).toBe(list)
    expect(moveBlock(list, 'z', 0)).toBe(list)
  })

  it('finds the place under the pointer', () => {
    expect(dropPlace([20, 60, 100], 5)).toBe(0)
    expect(dropPlace([20, 60, 100], 70)).toBe(2)
    expect(dropPlace([20, 60, 100], 500)).toBe(3)
    expect(dropPlace([], 50)).toBe(0)
  })
})
