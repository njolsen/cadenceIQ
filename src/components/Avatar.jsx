// Photos are cropped to a square and scaled to 160px (a small JPEG data URL, ~10 KB), so a
// phone picture can be saved on the profile row.
const AVATAR_PX = 160
function shrinkImage(file) {
  return createImageBitmap(file).then(img => {
    const side = Math.min(img.width, img.height)
    const canvas = document.createElement('canvas')
    canvas.width = canvas.height = AVATAR_PX
    canvas.getContext('2d').drawImage(img, (img.width - side) / 2, (img.height - side) / 2, side, side, 0, 0, AVATAR_PX, AVATAR_PX)
    return canvas.toDataURL('image/jpeg', 0.85)
  })
}

export default function Avatar({ firstName = '', lastName = '', avatarUrl = null, size = 40, onChange, bgColor = 'var(--color-navy)' }) {
  const initials = `${firstName[0] ?? ''}${lastName[0] ?? ''}`.toUpperCase()
  const fontSize  = Math.round(size * 0.36)

  function handleFileChange(e) {
    const file = e.target.files?.[0]
    if (!file || !onChange) return
    shrinkImage(file).then(onChange).catch(() => {})
  }

  const inner = avatarUrl
    ? <img src={avatarUrl} alt={`${firstName} ${lastName}`}
        className="w-full h-full object-cover" />
    : <span className="font-semibold select-none" style={{ fontSize, color: 'var(--color-white)', letterSpacing: '0.02em' }}>
        {initials}
      </span>

  if (onChange) {
    return (
      <label className="relative cursor-pointer group shrink-0" style={{ width: size, height: size }}>
        <div className="w-full h-full rounded-full overflow-hidden flex items-center justify-center"
          style={{ backgroundColor: bgColor }}>
          {inner}
        </div>
        <div className="absolute inset-0 rounded-full flex items-center justify-center opacity-0 group-hover:opacity-100 transition-opacity"
          style={{ backgroundColor: 'rgb(var(--rgb-black) / 0.45)' }}>
          <span style={{ fontSize: Math.round(size * 0.22), color: 'var(--color-white)' }}>✎</span>
        </div>
        <input type="file" accept="image/*" className="sr-only" onChange={handleFileChange} />
      </label>
    )
  }

  return (
    <div className="rounded-full overflow-hidden flex items-center justify-center shrink-0"
      style={{ width: size, height: size, backgroundColor: bgColor }}>
      {inner}
    </div>
  )
}
