// Shrinking photos in the browser before they're uploaded, so pages stay fast and uploads small.

// The size to draw an image at so its longest side is at most max (never enlarged).
export function scaledSize(width, height, max) {
  const scale = Math.min(1, max / Math.max(width, height))
  return { width: Math.max(1, Math.round(width * scale)), height: Math.max(1, Math.round(height * scale)) }
}

// file (any image the browser can read) → a JPEG Blob with its longest side at most max px.
// Phone photos are drawn the right way up (createImageBitmap follows the EXIF orientation).
export async function shrinkPhoto(file, max = 1600, quality = 0.85) {
  const img = await createImageBitmap(file, { imageOrientation: 'from-image' })
  const { width, height } = scaledSize(img.width, img.height, max)
  const canvas = document.createElement('canvas')
  canvas.width = width
  canvas.height = height
  canvas.getContext('2d').drawImage(img, 0, 0, width, height)
  img.close?.()
  return new Promise((resolve, reject) =>
    canvas.toBlob(b => (b ? resolve(b) : reject(new Error("Couldn't read that photo"))), 'image/jpeg', quality))
}
