import { describe, it, expect } from 'vitest'
import { diagramSpots, DRAWING } from './bikeDiagram.js'

const at = (names) => diagramSpots(names.map((name, i) => ({ id: String(i), name })))

describe('diagramSpots', () => {
  it('places common parts by name', () => {
    const [chain, cassette, front, rear, tape] = at(['Chain', 'Cassette (11-28)', 'Front Tyre (GP5000)', 'Rear Tyre', 'Bar Tape'])
    expect([cassette.x, cassette.y]).toEqual(DRAWING.rearHub)
    expect(front.x).toBeGreaterThan(rear.x)
    expect([tape.x, tape.y]).toEqual(DRAWING.bars)
    expect(chain.x).toBeLessThan(DRAWING.bb[0])
  })

  it('tells a chainring from a chain', () => {
    const [ring] = at(['Chainring 52/36'])
    expect([ring.x, ring.y]).toEqual(DRAWING.bb)
  })

  it('puts rear brakes behind and other brakes on the front wheel', () => {
    const [rear, front, disc] = at(['Rear Brake Pads', 'Brake Pads (Rim)', 'Brake Pads (disc)'])
    expect(rear.x).toBeLessThan(150)
    expect(front.x).toBeGreaterThan(150)
    expect(disc.x).toBe(front.x)
    expect(disc.y).not.toBe(front.y) // nudged apart, both visible
  })

  it('leaves unknown parts off the drawing', () => {
    expect(at(['Spare tube kit', 'Chain']).map(s => s.name)).toEqual(['Chain'])
  })
})
