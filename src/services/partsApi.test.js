import { describe, it, expect, beforeEach } from 'vitest'
import { loadParts, addPart, updatePart, removePart, addBuild, updateBuild, removeBuild } from './partsApi'

// Local-only mode (no Supabase keys in tests): parts and builds live in localStorage.
const store = {}
globalThis.localStorage = {
  getItem: k => (k in store ? store[k] : null),
  setItem: (k, v) => { store[k] = String(v) },
}

describe('parts and builds, local-only (CIQ-54)', () => {
  beforeEach(() => { for (const k of Object.keys(store)) delete store[k] })

  it('saves parts with cleaned fields and prices as numbers', async () => {
    const p = await addPart(null, { name: '  Ultegra Di2 ', type: 'Groupset', brand: ' ', price: '1799.99' })
    expect(p).toMatchObject({ name: 'Ultegra Di2', brand: '', status: 'owned', price: 1799.99, buildId: null, buildSlot: null })
    const edited = await updatePart(null, p.id, { status: 'wishlist', price: '' })
    expect(edited).toMatchObject({ status: 'wishlist', price: null })
    expect((await loadParts(null)).parts).toHaveLength(1)
    await removePart(null, p.id)
    expect((await loadParts(null)).parts).toHaveLength(0)
  })

  it('places a part in a build slot, and removing the build keeps the part', async () => {
    const b = await addBuild(null, { name: 'Climber', bikeType: 'Road', budget: '6000', slots: ['Frameset', 'Wheels'] })
    expect(b).toMatchObject({ budget: 6000, slots: ['Frameset', 'Wheels'] })
    const p = await addPart(null, { name: 'Zipp 303', type: 'Wheels' })
    expect(await updatePart(null, p.id, { buildId: b.id, buildSlot: 'Wheels' })).toMatchObject({ buildId: b.id, buildSlot: 'Wheels' })
    expect((await updateBuild(null, b.id, { slots: ['Frameset'] })).slots).toEqual(['Frameset'])
    await removeBuild(null, b.id)
    const { parts, builds } = await loadParts(null)
    expect(builds).toHaveLength(0)
    expect(parts[0]).toMatchObject({ name: 'Zipp 303', buildId: null, buildSlot: null })
  })

  it('keeps a wishlist link only when it is plain https, and where it came from (CIQ-276)', async () => {
    const p = await addPart(null, { name: 'Aeroad', type: 'Bike', status: 'wishlist', url: ' https://shop.example/aeroad ', fromDeal: 'link' })
    expect(p).toMatchObject({ type: 'Bike', status: 'wishlist', url: 'https://shop.example/aeroad', fromDeal: 'link' })
    expect(await updatePart(null, p.id, { url: 'javascript:alert(1)' })).toMatchObject({ url: null, fromDeal: 'link' })
    const plain = await addPart(null, { name: 'Chain', type: 'Chain' })
    expect(plain).toMatchObject({ url: null, fromDeal: null })
  })
})
