import { describe, expect, it } from 'vitest'
import { burst, CONFETTI, fadeAt, move } from './confetti'

describe('confetti', () => {
  const pieces = burst(1000, 800, ['a', 'b'], () => 0.5)
  it('shoots up and inwards from both bottom corners, and falls from the top', () => {
    expect(pieces).toHaveLength(CONFETTI.PER_SIDE * 2 + CONFETTI.FALLING)
    const left = pieces[0], right = pieces[CONFETTI.PER_SIDE]
    expect(left).toMatchObject({ x: 0, y: 800 })
    expect(left.vx).toBeGreaterThan(0)
    expect(left.vy).toBeLessThan(0)
    expect(right.vx).toBeCloseTo(-left.vx)
    expect(pieces.at(-1).y).toBeLessThan(0)
  })
  it('waits its turn, then falls no faster than the limit', () => {
    let p = { ...pieces[0], delay: 0.1 }
    expect(move(p, 0.05).y).toBe(800)
    p.delay = 0
    for (let i = 0; i < 300; i++) p = move(p, 1 / 60)
    expect(p.vy).toBe(CONFETTI.FALL_MAX)
  })
  it('fades at the end', () => {
    expect(fadeAt(0)).toBe(1)
    expect(fadeAt(CONFETTI.LASTS_S)).toBe(0)
  })
})
