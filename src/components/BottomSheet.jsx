import { useEffect, useRef } from 'react'
import { createPortal } from 'react-dom'
import { X } from 'lucide-react'

// A sheet that rises from the bottom of the screen (CIQ-308, the app's menus): a title, a close
// button, Esc and a tap outside close it, and focus moves into it and back afterwards.
export default function BottomSheet({ title, onClose, children, testId }) {
  const box = useRef(null)
  useEffect(() => {
    const before = document.activeElement
    box.current?.querySelector('button')?.focus()
    const key = e => { if (e.key === 'Escape') onClose() }
    window.addEventListener('keydown', key)
    return () => { window.removeEventListener('keydown', key); before?.focus?.() }
  }, [onClose])
  return createPortal(
    <div className="fixed inset-0 z-50 flex items-end justify-center" style={{ backgroundColor: 'rgb(var(--rgb-navy) / 0.45)' }} onClick={onClose}>
      <div ref={box} role="dialog" aria-modal="true" aria-label={title} data-testid={testId}
        className="w-full max-w-lg rounded-t-2xl px-4 pt-3 pb-5 space-y-3" style={{ backgroundColor: 'var(--color-white)' }}
        onClick={e => e.stopPropagation()}>
        <div className="mx-auto w-9 h-1 rounded-full" aria-hidden="true" style={{ backgroundColor: 'var(--color-line)' }} />
        <div className="flex items-center justify-between gap-3">
          <h2 className="text-[17px] font-bold" style={{ color: 'var(--color-text)' }}>{title}</h2>
          <button type="button" onClick={onClose} aria-label="Close" className="p-1 -m-1"><X size={18} style={{ color: 'var(--color-text-muted)' }} /></button>
        </div>
        {children}
      </div>
    </div>,
    document.body,
  )
}
