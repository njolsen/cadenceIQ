// Cutting a bike out of its photo (CIQ-126): the pure steps around the model, no browser APIs,
// so they're tested. The model is U²-Net small (u2netp, Apache-2.0, public/models/u2netp.onnx):
// a 320 × 320 RGB picture in, a 320 × 320 "how likely is this pixel the subject" map out.
// services/bikeCutout.js runs it in the browser with onnxruntime-web.

export const MODEL_URL = '/models/u2netp.onnx'
export const MODEL_SIZE = 320
// What the first use downloads, compressed: the model (~4.2 MB) + onnxruntime's wasm (~3.8 MB).
export const DOWNLOAD_MB = 8
const MEAN = [0.485, 0.456, 0.406]
const STD = [0.229, 0.224, 0.225]

// Mask values below LOW are background, above HIGH the bike; in between fades, so edges
// (spokes, cables) stay soft instead of jagged.
export const LOW = 0.15
export const HIGH = 0.6
// Pixels kept around the bike when the cut-out is cropped, as a share of its longer side.
export const PAD = 0.04

// RGBA pixels (MODEL_SIZE × MODEL_SIZE, as from getImageData) → the model's input: planar
// RGB floats scaled by the brightest channel value, then normalised the ImageNet way
// (the same as rembg's u2netp session).
export function inputTensor(rgba, size = MODEL_SIZE) {
  const n = size * size
  let max = 0
  for (let i = 0; i < n; i++) {
    const p = i * 4
    max = Math.max(max, rgba[p], rgba[p + 1], rgba[p + 2])
  }
  const scale = max > 0 ? max : 1
  const out = new Float32Array(3 * n)
  for (let i = 0; i < n; i++) {
    const p = i * 4
    for (let c = 0; c < 3; c++) out[c * n + i] = (rgba[p + c] / scale - MEAN[c]) / STD[c]
  }
  return out
}

// The model's raw map → 0..1, stretched so its lowest value is 0 and highest 1.
export function normalizeMask(pred) {
  let lo = Infinity
  let hi = -Infinity
  for (const v of pred) { if (v < lo) lo = v; if (v > hi) hi = v }
  const span = hi - lo
  const out = new Float32Array(pred.length)
  if (!(span > 0)) return out
  for (let i = 0; i < pred.length; i++) out[i] = (pred[i] - lo) / span
  return out
}

// 0..1 mask value → alpha 0..255 with the LOW / HIGH fade.
export function alphaOf(m) {
  if (m <= LOW) return 0
  if (m >= HIGH) return 255
  return Math.round(((m - LOW) / (HIGH - LOW)) * 255)
}

// Mask → 8-bit grey RGBA (for drawing it on a canvas and scaling it up to the photo's size).
export function maskImage(mask) {
  const out = new Uint8ClampedArray(mask.length * 4)
  for (let i = 0; i < mask.length; i++) {
    const a = alphaOf(mask[i])
    out[i * 4] = a
    out[i * 4 + 1] = a
    out[i * 4 + 2] = a
    out[i * 4 + 3] = 255
  }
  return out
}

// How much of the picture the mask keeps (0..1); a cut-out that keeps almost nothing, or
// almost everything, didn't find a bike.
export function keptShare(alpha) {
  let kept = 0
  for (const a of alpha) if (a >= 128) kept++
  return alpha.length ? kept / alpha.length : 0
}
export const cutoutWorked = share => share >= 0.02 && share <= 0.95

// The box around every pixel with alpha ≥ 128 in a width × height alpha array, padded by
// PAD and kept inside the picture: { x, y, width, height }, or null when nothing is kept.
export function alphaBounds(alpha, width, height) {
  let x0 = width, y0 = height, x1 = -1, y1 = -1
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      if (alpha[y * width + x] >= 128) {
        if (x < x0) x0 = x
        if (x > x1) x1 = x
        if (y < y0) y0 = y
        if (y > y1) y1 = y
      }
    }
  }
  if (x1 < 0) return null
  const pad = Math.round(Math.max(x1 - x0 + 1, y1 - y0 + 1) * PAD)
  const x = Math.max(0, x0 - pad)
  const y = Math.max(0, y0 - pad)
  return { x, y, width: Math.min(width, x1 + pad + 1) - x, height: Math.min(height, y1 + pad + 1) - y }
}

// The file extension for a photo's type: cut-outs are WebP (PNG where the browser can't
// write WebP, e.g. Safari), other photos JPEG.
export function photoExtension(type) {
  if (type === 'image/webp') return 'webp'
  if (type === 'image/png') return 'png'
  return 'jpg'
}

// A photo saved as WebP or PNG is a cut-out (transparent background).
export const isCutout = path => /\.(webp|png)$/i.test(path ?? '')
