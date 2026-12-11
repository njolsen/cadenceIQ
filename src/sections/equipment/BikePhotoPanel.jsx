import { useRef, useState } from 'react'
import BikeThumb from './BikeThumb'

const pill = { backgroundColor: 'rgb(var(--rgb-ink) / 0.06)', color: 'var(--color-text)' }

// The open bike's photo with Add / Change / Remove (CIQ-65). photo = { url, available,
// onAttach(file), onRemove() }; both resolve true / false (a failure shows the page banner).
// Without sign-in there's nowhere to keep photos, so only the placeholder shows.
export default function BikePhotoPanel({ bike, photo }) {
  const input = useRef(null)
  const [busy, setBusy] = useState(null) // 'upload' | 'remove' | null
  const [confirmRemove, setConfirmRemove] = useState(false)
  const has = Boolean(bike.photoPath)

  async function run(kind, action) {
    setBusy(kind)
    await action()
    setBusy(null)
    setConfirmRemove(false)
  }
  function choose(e) {
    const file = e.target.files?.[0]
    e.target.value = ''
    if (file) run('upload', () => photo.onAttach(file))
  }

  return (
    <div className="px-5 py-3 flex flex-col sm:flex-row sm:items-end gap-3" style={{ borderTop: '0.5px solid rgb(var(--rgb-ink) / 0.08)', backgroundColor: 'var(--color-white)' }}>
      <div className="w-full sm:w-80 aspect-[16/10] relative">
        <BikeThumb url={photo.url} name={bike.name} width="100%" height="100%" rounded="rounded-xl" />
        {has && !photo.url && (
          <span className="absolute inset-0 flex items-center justify-center text-[11px]" style={{ color: 'var(--color-text-muted)' }}>Loading photo…</span>
        )}
      </div>
      <div className="flex flex-col gap-2 text-[11px]">
        {photo.available ? (
          <>
            <input ref={input} type="file" accept="image/*" className="hidden" onChange={choose} aria-label={`Photo of ${bike.name}`} />
            <div className="flex flex-wrap gap-2">
              <button onClick={() => input.current?.click()} disabled={Boolean(busy)} className="px-3 py-1 rounded-full font-semibold"
                style={{ ...pill, color: 'var(--color-blue-text)', opacity: busy ? 0.5 : 1 }}>
                {busy === 'upload' ? 'Uploading…' : has ? 'Change photo' : '+ Add a photo'}
              </button>
              {has && !confirmRemove && (
                <button onClick={() => setConfirmRemove(true)} disabled={Boolean(busy)} className="px-3 py-1 rounded-full" style={{ ...pill, color: 'var(--color-text-muted)' }}>Remove</button>
              )}
              {confirmRemove && (
                <>
                  <button onClick={() => run('remove', photo.onRemove)} disabled={Boolean(busy)} className="px-3 py-1 rounded-full font-semibold"
                    style={{ backgroundColor: 'var(--color-bad)', color: 'var(--color-white)' }}>{busy === 'remove' ? 'Removing…' : 'Remove photo'}</button>
                  <button onClick={() => setConfirmRemove(false)} className="px-3 py-1 rounded-full" style={{ ...pill, color: 'var(--color-text-muted)' }}>Keep</button>
                </>
              )}
            </div>
            <p style={{ color: 'var(--color-text-muted)' }}>Your own photo, kept private to your account. It&apos;s shrunk before upload.</p>
          </>
        ) : (
          <p style={{ color: 'var(--color-text-muted)' }}>Photos are saved with your account: sign in to add one.</p>
        )}
      </div>
    </div>
  )
}
