import { describe, it, expect } from 'vitest'
import { scaledSize } from './images'

describe('scaledSize', () => {
  it('shrinks the longest side to the limit and keeps the shape', () => {
    expect(scaledSize(4032, 3024, 1600)).toEqual({ width: 1600, height: 1200 })
    expect(scaledSize(3024, 4032, 1600)).toEqual({ width: 1200, height: 1600 })
  })
  it('never enlarges a small photo', () => {
    expect(scaledSize(800, 600, 1600)).toEqual({ width: 800, height: 600 })
  })
  it('keeps at least one pixel', () => {
    expect(scaledSize(10000, 1, 100)).toEqual({ width: 100, height: 1 })
  })
})
