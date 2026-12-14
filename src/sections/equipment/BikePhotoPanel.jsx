import { useRef, useState } from 'react'
import BikeThumb from './BikeThumb'
import PhotoReview from './PhotoReview'
import { isCutout } from '../../lib/bgRemoval'

const pill = { backgroundColor: 'rgb(var(--rgb-ink) / 0.06)', color: 'var(--color-text)' }

// The open bike's photo with Add / Change / Remove (CIQ-65) and Remove background (CIQ-126).
// photo = { url, available, onAttach(file, cutout), onRemove() }; both resolve true / false
// (a failure shows the page banner). A chosen photo goes through PhotoReview before it's
// saved. Without sign-in there's nowhere to keep photos, so only the placeholder shows.
export default function BikePhotoPanel({ bike, photo }) {
  const input = useRef(null)
  const [busy, setBusy] = useState(null) // 'remove' | 'fetch' | null
  const [confirmRemove, setConfirmRemove] = useState(false)
  const [chosen, setChosen] = useState(null) // the File being reviewed
  const [fetchError, setFetchError] = useState(null)
  const has = Boolean(bike.photoPath)
  const cutout = isCutout(bike.photoPath)

  function choose(e) {
    const file = e.target.files?.[0]
    e.target.value = ''
    if (file) setChosen(file)
  }
  async function remove() {
    setBusy('remove')
    await photo.onRemove()
    setBusy(null)
    setConfirmRemove(false)
  }
  // Remove the background from the photo already saved: fetch it back, then review as new.
  async function reviewCurrent() {
    setFetchError(null)
    setBusy('fetch')
    try {
      const res = await fetch(photo.url)
      if (!res.ok) throw new Error()
      const blob = await res.blob()
      setChosen(new File([blob], 'bike.jpg', { type: blob.type || 'image/jpeg' }))
    } catch {
      setFetchError("Couldn't open the saved photo. Try again, or choose it again with Change photo")
    }
    setBusy(null)
  }
  async function save(blob) {
    const ok = await photo.onAttach(chosen, blob)
    if (ok) setChosen(null)
    return ok
  }

  return (
    <div className="px-5 py-3 flex flex-col sm:flex-row sm:items-end gap-3" style={{ borderTop: '0.5px solid rgb(var(--rgb-ink) / 0.08)', backgroundColor: 'var(--color-white)' }}>
      {chosen ? (
        <div className="w-full max-w-2xl">
          <PhotoReview file={chosen} onSave={save} onCancel={() => setChosen(null)} />
        </div>
      ) : (
        <>
          <div className="w-full sm:w-80 aspect-[16/10] relative">
            <BikeThumb url={photo.url} name={bike.name} width="100%" height="100%" rounded="rounded-xl" cutout={cutout} />
            {has && !photo.url && (
              <span className="absolute inset-0 flex items-center justify-center text-[11px]" style={{ color: 'var(--color-text-muted)' }}>Loading photo…</span>
            )}
          </div>
          <div className="flex flex-col gap-2 text-[11px]">
            {photo.available ? (
              <>
                <input ref={input} type="file" accept="image/*" className="hidden" onChange={choose} aria-label={`Photo of ${bike.name}`} />
                <div className="flex flex-wrap gap-2">
                  <button onClick={() => input.current?.click()} disabled={Boolean(busy)} className="px-3 py-1 rounded font-semibold"
                    style={{ ...pill, color: 'var(--color-blue-text)', opacity: busy ? 0.5 : 1 }}>
                    {has ? 'Change photo' : '+ Add a photo'}
                  </button>
                  {has && !cutout && photo.url && !confirmRemove && (
                    <button onClick={reviewCurrent} disabled={Boolean(busy)} className="px-3 py-1 rounded" style={{ ...pill, opacity: busy ? 0.5 : 1 }}>
                      {busy === 'fetch' ? 'Opening…' : 'Remove background'}
                    </button>
                  )}
                  {has && !confirmRemove && (
                    <button onClick={() => setConfirmRemove(true)} disabled={Boolean(busy)} className="px-3 py-1 rounded" style={{ ...pill, color: 'var(--color-text-muted)' }}>Remove</button>
                  )}
                  {confirmRemove && (
                    <>
                      <button onClick={remove} disabled={Boolean(busy)} className="px-3 py-1 rounded font-semibold"
                        style={{ backgroundColor: 'var(--color-bad)', color: 'var(--color-white)' }}>{busy === 'remove' ? 'Removing…' : 'Remove photo'}</button>
                      <button onClick={() => setConfirmRemove(false)} className="px-3 py-1 rounded" style={{ ...pill, color: 'var(--color-text-muted)' }}>Keep</button>
                    </>
                  )}
                </div>
                {fetchError && <p role="alert" style={{ color: 'var(--color-bad-text)' }}>{fetchError}</p>}
                <p style={{ color: 'var(--color-text-muted)' }}>Your own photo, kept private to your account. It&apos;s shrunk before upload.</p>
              </>
            ) : (
              <p style={{ color: 'var(--color-text-muted)' }}>Photos are saved with your account: sign in to add one.</p>
            )}
          </div>
        </>
      )}
    </div>
  )
}
