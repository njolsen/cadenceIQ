import { describe, expect, it } from 'vitest'
import { layoutSteps } from './editSteps'
import { ghostSpot, groundAt, groundPoints, heightOf, riddenGround, TERRAIN } from './terrain'

const steps = layoutSteps([{ dur: 300, v: 0.5 }, { dur: 120, v: 1.1 }, { dur: 300, v: 0.5 }])

describe('terrain', () => {
  it('is higher where the workout is harder', () => {
    expect(groundAt(steps, 100)).toBeCloseTo(heightOf(0.5))
    expect(groundAt(steps, 360)).toBeCloseTo(heightOf(1.1))
    expect(heightOf(3)).toBe(1)
    expect(heightOf(0)).toBe(0)
  })
  it('climbs smoothly: the same height on both sides of a step\'s start', () => {
    expect(groundAt(steps, 299.99)).toBeCloseTo(groundAt(steps, 300), 2)
    expect(groundAt(steps, 300)).toBeCloseTo((heightOf(0.5) + heightOf(1.1)) / 2)
    expect(groundAt(steps, 5000)).toBeCloseTo(heightOf(0.5))
    expect(groundAt([], 10)).toBe(0)
  })
  it('gives points with both ends', () => {
    const pts = groundPoints(t => groundAt(steps, t), 0, 10)
    expect(pts.map(p => p[0])).toEqual([0, 4, 8, 10])
  })
  it('draws a free ride from its own power', () => {
    const trace = [...Array(60).fill({ power: 100 }), ...Array(60).fill({ power: 200 })]
    const g = riddenGround(trace, 200)
    expect(g).toHaveLength(120)
    expect(g[59]).toBeCloseTo(heightOf(0.5))
    expect(g[119]).toBeCloseTo(heightOf(1))
  })
  it('puts the ghost behind a rider who has done more work', () => {
    expect(ghostSpot(TERRAIN.GHOST_KJ)).toBe(-1)
    expect(ghostSpot(-5)).toBeCloseTo(0.2)
    expect(ghostSpot(null)).toBeNull()
  })
})
