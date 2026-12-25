import { useEffect, useRef, useState } from 'react'
import { ChevronLeft, ChevronRight, X } from 'lucide-react'

// A listing's photos on its card (CIQ-278): the first larger, the rest beside it; a tap opens
// a viewer (← → move, Esc closes). paths: deal.photos; urls: { path: signed link }. Photos that
// couldn't be signed are left out.
export default function DealPhotos({ title, paths = [], urls = {} }) {
  const shown = paths.filter(p => urls[p])
  const [open, setOpen] = useState(null)
  if (!shown.length) return null
  return (
    <>
      <div className="flex gap-1.5" data-testid="deal-photos">
        {shown.map((p, i) => (
          <button key={p} type="button" onClick={() => setOpen(i)} aria-label={`Open photo ${i + 1} of ${shown.length}`}
            className={`rounded overflow-hidden shrink-0 ${i === 0 ? 'w-32 h-24 sm:w-40 sm:h-28' : 'w-16 h-16 sm:w-20 sm:h-20 self-end'}`}
            style={{ border: 'var(--border)', backgroundColor: 'var(--color-bg)' }} data-testid="deal-photo">
            <img src={urls[p]} alt="" className="w-full h-full object-cover" loading="lazy" />
          </button>
        ))}
      </div>
      {open != null && <PhotoViewer title={title} urls={shown.map(p => urls[p])} start={open} onClose={() => setOpen(null)} />}
    </>
  )
}

function PhotoViewer({ title, urls, start, onClose }) {
  const [i, setI] = useState(start)
  const close = useRef(null)
  const n = urls.length
  useEffect(() => {
    const back = document.activeElement
    close.current?.focus()
    const key = e => {
      if (e.key === 'Escape') onClose()
      if (e.key === 'ArrowRight') setI(v => (v + 1) % n)
      if (e.key === 'ArrowLeft') setI(v => (v - 1 + n) % n)
    }
    window.addEventListener('keydown', key)
    return () => { window.removeEventListener('keydown', key); back?.focus?.() }
  }, [n, onClose])
  return (
    <div role="dialog" aria-modal="true" aria-label={`${title}: photo ${i + 1} of ${n}`} data-testid="deal-photo-viewer"
      className="fixed inset-0 z-50 flex items-center justify-center p-4" style={{ backgroundColor: 'rgb(var(--rgb-black) / 0.85)' }}
      onClick={e => { if (e.target === e.currentTarget) onClose() }}>
      <img src={urls[i]} alt={`${title}, photo ${i + 1} of ${n}`} className="max-w-full max-h-full object-contain rounded" />
      <button ref={close} type="button" onClick={onClose} aria-label="Close" className="absolute top-3 right-3 rounded-full p-2"
        style={{ backgroundColor: 'rgb(var(--rgb-white) / 0.15)', color: 'var(--color-white)' }}>
        <X size={18} strokeWidth={1.75} aria-hidden="true" />
      </button>
      {n > 1 && (
        <>
          <button type="button" onClick={() => setI((i - 1 + n) % n)} aria-label="Previous photo" className="absolute left-3 rounded-full p-2"
            style={{ backgroundColor: 'rgb(var(--rgb-white) / 0.15)', color: 'var(--color-white)' }}>
            <ChevronLeft size={20} strokeWidth={1.75} aria-hidden="true" />
          </button>
          <button type="button" onClick={() => setI((i + 1) % n)} aria-label="Next photo" className="absolute right-3 rounded-full p-2"
            style={{ backgroundColor: 'rgb(var(--rgb-white) / 0.15)', color: 'var(--color-white)' }}>
            <ChevronRight size={20} strokeWidth={1.75} aria-hidden="true" />
          </button>
          <p className="absolute bottom-3 text-xs tabular-nums" style={{ color: 'var(--color-white)' }}>{i + 1} of {n}</p>
        </>
      )}
    </div>
  )
}
