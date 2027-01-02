import { useEffect, useRef, useState } from 'react'
import { ImagePlus, X } from 'lucide-react'
import { dealPhotoFileError } from '../../../services/dealPhotosApi'
import { addPicked, PHOTO_MAX, photoCount } from './deals'

// Photos on a listing (CIQ-278): up to 4 of the rider's own, picked here and saved with the form.
// photos: [{ path } saved | { file, url } picked]; urls: signed links for the saved ones.
export default function DealPhotoPicker({ photos, urls = {}, onChange, disabled }) {
  const input = useRef(null)
  const [note, setNote] = useState(null)
  // Local previews are let go when the form closes.
  const latest = useRef(photos)
  useEffect(() => { latest.current = photos }, [photos])
  useEffect(() => () => { for (const p of latest.current) if (p.file) URL.revokeObjectURL(p.url) }, [])

  function pick(e) {
    const files = [...(e.target.files ?? [])]
    e.target.value = ''
    const bad = files.map(dealPhotoFileError).find(Boolean)
    const usable = files.filter(f => !dealPhotoFileError(f))
    const { photos: next, skipped } = addPicked(photos, usable)
    onChange(next)
    setNote(bad ?? (skipped ? `Only ${PHOTO_MAX} photos fit on a listing, so ${skipped === 1 ? 'one was' : `${skipped} were`} left out.` : null))
  }

  function remove(i) {
    const p = photos[i]
    if (p.file) URL.revokeObjectURL(p.url)
    onChange(photos.filter((_, j) => j !== i))
    setNote(null)
  }

  return (
    <fieldset className="sm:col-span-2" data-testid="deal-photo-picker">
      <legend className="block text-[13px]" style={{ color: 'var(--color-text-muted)' }}>
        Photos (optional, your own) · {photoCount(photos)}
      </legend>
      <div className="flex flex-wrap gap-2 mt-1">
        {photos.map((p, i) => {
          const src = p.url ?? urls[p.path]
          return (
            <div key={p.path ?? p.url} className="relative w-20 h-20 rounded overflow-hidden"
              style={{ border: 'var(--border)', backgroundColor: 'var(--color-bg)' }} data-testid="deal-photo-chosen">
              {src && <img src={src} alt={`Photo ${i + 1}`} className="w-full h-full object-cover" />}
              <button type="button" className="absolute top-0.5 right-0.5 rounded-full p-0.5" disabled={disabled}
                style={{ backgroundColor: 'rgb(var(--rgb-navy) / 0.75)', color: 'var(--color-white)' }}
                aria-label={`Remove photo ${i + 1}`} onClick={() => remove(i)}>
                <X size={12} strokeWidth={2} aria-hidden="true" />
              </button>
            </div>
          )
        })}
        {photos.length < PHOTO_MAX && (
          <button type="button" className="w-20 h-20 rounded flex flex-col items-center justify-center gap-1 text-xs"
            style={{ border: '1px dashed var(--color-line)', color: 'var(--color-text-muted)' }}
            onClick={() => input.current?.click()} disabled={disabled} data-testid="deal-photo-add">
            <ImagePlus size={16} strokeWidth={1.75} aria-hidden="true" /> Add
          </button>
        )}
      </div>
      <input ref={input} type="file" accept="image/*" multiple className="hidden" onChange={pick}
        aria-label="Add photos" data-testid="deal-photo-input" />
      <p className="text-xs mt-1" style={{ color: 'var(--color-text-muted)' }}>
        Shrunk before upload, with the photo’s location and camera details taken out. Only riders who can see the listing see them.
      </p>
      {note && <p className="text-xs mt-1" role="alert" style={{ color: 'var(--color-bad-text)' }}>{note}</p>}
    </fieldset>
  )
}
