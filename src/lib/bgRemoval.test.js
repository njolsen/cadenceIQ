import { describe, it, expect } from 'vitest'
import { inputTensor, normalizeMask, alphaOf, maskImage, keptShare, cutoutWorked, alphaBounds, photoExtension, isCutout, LOW, HIGH } from './bgRemoval'

describe('inputTensor', () => {
  it('scales by the brightest value and normalises each channel into its own plane', () => {
    // 2 × 2: one white pixel, three black
    const rgba = new Uint8ClampedArray([255, 255, 255, 255, 0, 0, 0, 255, 0, 0, 0, 255, 0, 0, 0, 255])
    const t = inputTensor(rgba, 2)
    expect(t).toHaveLength(12)
    expect(t[0]).toBeCloseTo((1 - 0.485) / 0.229) // R of the white pixel
    expect(t[4]).toBeCloseTo((1 - 0.456) / 0.224) // G plane starts at n = 4
    expect(t[1]).toBeCloseTo(-0.485 / 0.229)
    expect(t[9]).toBeCloseTo(-0.406 / 0.225)
  })
  it('copes with an all-black picture', () => {
    const t = inputTensor(new Uint8ClampedArray(4 * 4), 2)
    expect(t.every(Number.isFinite)).toBe(true)
  })
})

describe('normalizeMask', () => {
  it('stretches to 0..1', () => {
    expect(Array.from(normalizeMask([2, 4, 6]))).toEqual([0, 0.5, 1])
  })
  it('a flat map is all background', () => {
    expect(Array.from(normalizeMask([3, 3]))).toEqual([0, 0])
  })
})

describe('alphaOf', () => {
  it('fades between LOW and HIGH', () => {
    expect(alphaOf(0)).toBe(0)
    expect(alphaOf(LOW)).toBe(0)
    expect(alphaOf(HIGH)).toBe(255)
    expect(alphaOf(1)).toBe(255)
    expect(alphaOf((LOW + HIGH) / 2)).toBe(128)
  })
})

describe('maskImage', () => {
  it('draws the alpha as grey, fully opaque', () => {
    expect(Array.from(maskImage([0, 1]))).toEqual([0, 0, 0, 255, 255, 255, 255, 255])
  })
})

describe('keptShare / cutoutWorked', () => {
  it('counts pixels at least half kept', () => {
    expect(keptShare([0, 127, 128, 255])).toBe(0.5)
    expect(keptShare([])).toBe(0)
  })
  it('nothing or everything kept means no bike was found', () => {
    expect(cutoutWorked(0.01)).toBe(false)
    expect(cutoutWorked(0.3)).toBe(true)
    expect(cutoutWorked(0.99)).toBe(false)
  })
})

describe('alphaBounds', () => {
  it('boxes the kept pixels, padded and clipped to the picture', () => {
    const w = 100, h = 50
    const alpha = new Uint8ClampedArray(w * h)
    for (let y = 10; y < 40; y++) for (let x = 20; x < 70; x++) alpha[y * w + x] = 255
    // 50 px wide → pad 2
    expect(alphaBounds(alpha, w, h)).toEqual({ x: 18, y: 8, width: 54, height: 34 })
  })
  it('stays inside the edges', () => {
    const alpha = new Uint8ClampedArray(10 * 10).fill(255)
    expect(alphaBounds(alpha, 10, 10)).toEqual({ x: 0, y: 0, width: 10, height: 10 })
  })
  it('null when nothing is kept', () => {
    expect(alphaBounds(new Uint8ClampedArray(4), 2, 2)).toBeNull()
  })
})

describe('photo types', () => {
  it('extension by type', () => {
    expect(photoExtension('image/webp')).toBe('webp')
    expect(photoExtension('image/png')).toBe('png')
    expect(photoExtension('image/jpeg')).toBe('jpg')
  })
  it('cut-outs are the WebP / PNG photos', () => {
    expect(isCutout('u/b/x.webp')).toBe(true)
    expect(isCutout('u/b/x.PNG')).toBe(true)
    expect(isCutout('u/b/x.jpg')).toBe(false)
    expect(isCutout(null)).toBe(false)
  })
})
