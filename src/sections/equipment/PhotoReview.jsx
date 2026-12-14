import { useEffect, useState } from 'react'
import { DOWNLOAD_MB } from '../../lib/bgRemoval'

const pill = { backgroundColor: 'rgb(var(--rgb-ink) / 0.06)', color: 'var(--color-text)' }
const primary = { backgroundColor: 'var(--color-blue)', color: 'var(--color-white)' }

const STAGE = {
  loading: `Loading the background remover (${DOWNLOAD_MB} MB, once per visit)…`,
  cutting: 'Removing the background…',
}

// A chosen photo before it's saved (CIQ-126): Remove background runs in this browser, then
// Use cut-out or Keep original. onSave(cutout | null) saves (resolves true / false);
// onCancel drops the photo. The remover (services/bikeCutout.js) is loaded only when asked.
export default function PhotoReview({ file, onSave, onCancel }) {
  const [original, setOriginal] = useState(null)
  const [cutout, setCutout] = useState(null) // { blob, url }
  const [stage, setStage] = useState(null) // 'loading' | 'cutting' | 'saving' | null
  const [error, setError] = useState(null)

  useEffect(() => {
    const url = URL.createObjectURL(file)
    setOriginal(url)
    return () => URL.revokeObjectURL(url)
  }, [file])
  useEffect(() => () => { if (cutout) URL.revokeObjectURL(cutout.url) }, [cutout])

  async function removeBackground() {
    setError(null)
    setStage('loading')
    try {
      const { cutOutBike } = await import('../../services/bikeCutout')
      const blob = await cutOutBike(file, setStage)
      setCutout({ blob, url: URL.createObjectURL(blob) })
    } catch (err) {
      setError(err?.message || "Couldn't remove the background")
    }
    setStage(null)
  }
  async function save(blob) {
    setStage('saving')
    const ok = await onSave(blob)
    if (!ok) setStage(null)
  }

  const busy = Boolean(stage)
  return (
    <div className="flex flex-col gap-3 text-[11px]" aria-live="polite">
      <div className="grid gap-3 sm:grid-cols-2">
        <figure className="flex flex-col gap-1">
          <div className="aspect-[16/10] rounded overflow-hidden" style={{ backgroundColor: 'var(--color-bg)' }}>
            {original && <img src={original} alt="Your photo" className="w-full h-full object-cover" />}
          </div>
          <figcaption style={{ color: 'var(--color-text-muted)' }}>Your photo</figcaption>
        </figure>
        {(cutout || stage === 'loading' || stage === 'cutting') && (
          <figure className="flex flex-col gap-1">
            <div className="aspect-[16/10] rounded overflow-hidden flex items-center justify-center" style={{ backgroundColor: 'var(--color-bg)' }}>
              {cutout
                ? <img src={cutout.url} alt="Your bike, background removed" className="w-full h-full object-contain p-2" />
                : <span className="px-4 text-center" style={{ color: 'var(--color-text-muted)' }}>{STAGE[stage]}</span>}
            </div>
            <figcaption style={{ color: 'var(--color-text-muted)' }}>Background removed</figcaption>
          </figure>
        )}
      </div>

      {error && <p role="alert" style={{ color: 'var(--color-bad-text)' }}>{error}</p>}

      <div className="flex flex-wrap gap-2">
        {cutout ? (
          <>
            <button onClick={() => save(cutout.blob)} disabled={busy} className="px-3 py-1 rounded font-semibold" style={{ ...primary, opacity: busy ? 0.5 : 1 }}>
              {stage === 'saving' ? 'Saving…' : 'Use cut-out'}
            </button>
            <button onClick={() => save(null)} disabled={busy} className="px-3 py-1 rounded" style={pill}>Keep original</button>
          </>
        ) : (
          <>
            <button onClick={removeBackground} disabled={busy} className="px-3 py-1 rounded font-semibold" style={{ ...primary, opacity: busy ? 0.5 : 1 }}>
              {stage === 'loading' || stage === 'cutting' ? 'Removing…' : 'Remove background'}
            </button>
            <button onClick={() => save(null)} disabled={busy} className="px-3 py-1 rounded" style={pill}>
              {stage === 'saving' ? 'Saving…' : 'Use as is'}
            </button>
          </>
        )}
        <button onClick={onCancel} disabled={stage === 'saving'} className="px-3 py-1 rounded" style={{ ...pill, color: 'var(--color-text-muted)' }}>Cancel</button>
      </div>
      <p style={{ color: 'var(--color-text-muted)' }}>
        The background is removed on this device; your photo isn&apos;t sent anywhere for it. Works best with the whole bike in view against a plain wall.
      </p>
    </div>
  )
}
