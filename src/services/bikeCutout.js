import { MODEL_URL, MODEL_SIZE, inputTensor, normalizeMask, maskImage, keptShare, cutoutWorked, alphaBounds } from '../lib/bgRemoval'
import { scaledSize } from '../lib/images'

// Cuts the bike out of a photo in the browser (CIQ-126). The photo never leaves the device
// for this: onnxruntime-web (MIT) and the u2netp model (Apache-2.0, served from our own
// site) are loaded only the first time a rider asks, then kept for the visit.
// cutOutBike(file, onStage) → a transparent WebP (PNG where the browser can't write WebP),
// cropped to the bike, longest side at most MAX px.

const MAX = 1600
let sessionPromise = null

async function loadSession() {
  const [ort, { default: wasmUrl }] = await Promise.all([
    import('onnxruntime-web/wasm'),
    import('onnxruntime-web/ort-wasm-simd-threaded.wasm?url'),
  ])
  ort.env.wasm.wasmPaths = { wasm: wasmUrl }
  // Threads need a cross-origin-isolated page, which this isn't; one thread is enough here.
  ort.env.wasm.numThreads = 1
  const res = await fetch(MODEL_URL)
  if (!res.ok) throw new Error('model')
  const session = await ort.InferenceSession.create(new Uint8Array(await res.arrayBuffer()), { executionProviders: ['wasm'] })
  return { ort, session }
}

function session() {
  if (!sessionPromise) sessionPromise = loadSession().catch(err => { sessionPromise = null; throw err })
  return sessionPromise
}

function canvas(width, height) {
  const c = document.createElement('canvas')
  c.width = width
  c.height = height
  return c
}

const toBlob = (c, type, quality) => new Promise(resolve => c.toBlob(resolve, type, quality))

// onStage('loading' | 'cutting') reports progress. Throws Error with a message a rider can read.
export async function cutOutBike(file, onStage = () => {}) {
  let img
  try { img = await createImageBitmap(file, { imageOrientation: 'from-image' }) } catch { throw new Error("Couldn't read that photo. Try a JPEG or PNG") }
  const { width, height } = scaledSize(img.width, img.height, MAX)
  const photo = canvas(width, height)
  const pctx = photo.getContext('2d', { willReadFrequently: true })
  pctx.drawImage(img, 0, 0, width, height)
  img.close?.()

  onStage('loading')
  let ort, model
  try { ({ ort, session: model } = await session()) } catch { throw new Error("Couldn't load the background remover on this device") }

  onStage('cutting')
  const small = canvas(MODEL_SIZE, MODEL_SIZE)
  const sctx = small.getContext('2d', { willReadFrequently: true })
  sctx.drawImage(photo, 0, 0, MODEL_SIZE, MODEL_SIZE)
  const input = new ort.Tensor('float32', inputTensor(sctx.getImageData(0, 0, MODEL_SIZE, MODEL_SIZE).data), [1, 3, MODEL_SIZE, MODEL_SIZE])
  let pred
  try {
    const out = await model.run({ [model.inputNames[0]]: input })
    pred = out[model.outputNames[0]].data
  } catch {
    throw new Error("Couldn't remove the background on this device")
  }

  // The 320 × 320 mask, scaled up smoothly to the photo's size, becomes its alpha.
  const maskSmall = canvas(MODEL_SIZE, MODEL_SIZE)
  maskSmall.getContext('2d').putImageData(new ImageData(maskImage(normalizeMask(pred)), MODEL_SIZE, MODEL_SIZE), 0, 0)
  const maskBig = canvas(width, height)
  const mctx = maskBig.getContext('2d', { willReadFrequently: true })
  mctx.imageSmoothingQuality = 'high'
  mctx.drawImage(maskSmall, 0, 0, width, height)
  const maskPx = mctx.getImageData(0, 0, width, height).data
  const pixels = pctx.getImageData(0, 0, width, height)
  const alpha = new Uint8ClampedArray(width * height)
  for (let i = 0; i < alpha.length; i++) {
    alpha[i] = maskPx[i * 4]
    pixels.data[i * 4 + 3] = alpha[i]
  }
  if (!cutoutWorked(keptShare(alpha))) throw new Error("Couldn't find the bike in that photo. Try one with the whole bike against a plain background")
  pctx.putImageData(pixels, 0, 0)

  const box = alphaBounds(alpha, width, height)
  const out = canvas(box.width, box.height)
  out.getContext('2d').drawImage(photo, box.x, box.y, box.width, box.height, 0, 0, box.width, box.height)
  const webp = await toBlob(out, 'image/webp', 0.9)
  const blob = webp?.type === 'image/webp' ? webp : await toBlob(out, 'image/png')
  if (!blob) throw new Error("Couldn't save the cut-out")
  return blob
}
