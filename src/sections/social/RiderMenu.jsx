import { useEffect, useRef, useState } from 'react'
import { MoreHorizontal } from 'lucide-react'

// The rarely wanted actions on a rider (CIQ-313), kept apart from the ones people tap all day:
// a "More" button that opens a small menu. actions: [{ label, onClick }]; the page confirms the
// risky ones itself, so a menu item is never the last step.
export default function RiderMenu({ name, actions, busy = false }) {
  const [open, setOpen] = useState(false)
  const box = useRef(null)

  useEffect(() => {
    if (!open) return undefined
    const away = e => { if (!box.current?.contains(e.target)) setOpen(false) }
    const esc = e => { if (e.key === 'Escape') setOpen(false) }
    document.addEventListener('pointerdown', away)
    document.addEventListener('keydown', esc)
    return () => { document.removeEventListener('pointerdown', away); document.removeEventListener('keydown', esc) }
  }, [open])

  return (
    <span ref={box} className="relative">
      <button type="button" aria-label={`More for ${name}`} aria-haspopup="menu" aria-expanded={open} disabled={busy}
        onClick={() => setOpen(o => !o)}
        className="btn-ghost min-h-11 min-w-11 sm:min-h-8 sm:min-w-8 justify-center px-2">
        <MoreHorizontal size={18} strokeWidth={1.75} aria-hidden="true" />
      </button>
      {open && (
        <ul role="menu" className="absolute right-0 top-full mt-1 z-20 w-36 rounded-lg py-1"
          style={{ backgroundColor: 'var(--color-white)', border: 'var(--border)', boxShadow: '0 4px 16px rgb(var(--rgb-black) / 0.12)' }}>
          {actions.map(a => (
            <li key={a.label} role="none">
              <button type="button" role="menuitem" className="w-full text-left px-4 py-3 sm:py-2 text-sm font-medium hover:bg-black/[0.04]"
                style={{ color: 'var(--color-text)' }} onClick={() => { setOpen(false); a.onClick() }}>
                {a.label}
              </button>
            </li>
          ))}
        </ul>
      )}
    </span>
  )
}
