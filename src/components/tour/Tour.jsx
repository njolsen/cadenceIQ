import { useEffect, useId, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { placeTip, targetRect } from '../../lib/tour'

const PAD = 6

// The tour's coach marks (CIQ-191): the screen dimmed except the step's element, and a dialog
// beside it with Back / Next / Skip and the step dots. Keyboard: ← → move, Esc skips, Tab stays
// in the dialog, focus goes to each step's title and back where it was at the end.
// steps: the TOUR_STEPS whose element is on the page; onEnd(): finished or skipped.
export default function Tour({ steps, onEnd }) {
  const [index, setIndex] = useState(0)
  const [pos, setPos] = useState(null) // { rect, tip } once measured
  const tipRef = useRef(null)
  const titleRef = useRef(null)
  const id = useId()
  const step = steps[index]
  const last = index === steps.length - 1

  useEffect(() => {
    const before = document.activeElement
    return () => before?.focus?.()
  }, [])

  useEffect(() => {
    let frame = 0
    const measure = () => {
      cancelAnimationFrame(frame)
      frame = requestAnimationFrame(() => {
        const found = targetRect(step.target)
        const box = tipRef.current?.getBoundingClientRect()
        if (!found || !box) return
        const view = { width: window.innerWidth, height: window.innerHeight }
        setPos({ rect: found.rect, tip: placeTip(found.rect, { width: 340, height: box.height }, view) })
      })
    }
    targetRect(step.target)?.el.scrollIntoView({ block: 'center', inline: 'nearest' })
    measure()
    titleRef.current?.focus()
    window.addEventListener('resize', measure)
    window.addEventListener('scroll', measure, true)
    return () => {
      cancelAnimationFrame(frame)
      window.removeEventListener('resize', measure)
      window.removeEventListener('scroll', measure, true)
    }
  }, [step.target])

  const next = () => (last ? onEnd() : setIndex(i => i + 1))
  const back = () => setIndex(i => Math.max(0, i - 1))

  // Esc and the arrows work wherever focus is while the tour is open.
  useEffect(() => {
    function onKey(e) {
      if (e.key === 'Escape') { e.preventDefault(); onEnd() }
      else if (e.key === 'ArrowRight') { e.preventDefault(); if (last) onEnd(); else setIndex(i => i + 1) }
      else if (e.key === 'ArrowLeft') { e.preventDefault(); setIndex(i => Math.max(0, i - 1)) }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [last, onEnd])

  function onKeyDown(e) {
    if (e.key === 'Tab') {
      const items = [...tipRef.current.querySelectorAll('button:not([disabled])')]
      const first = items[0]
      const end = items[items.length - 1]
      if (e.shiftKey && (document.activeElement === first || document.activeElement === titleRef.current)) { e.preventDefault(); end.focus() }
      else if (!e.shiftKey && document.activeElement === end) { e.preventDefault(); first.focus() }
    }
  }

  const r = pos?.rect
  const tip = pos?.tip
  return createPortal(
    <div className="fixed inset-0 z-[70]" data-feedback-ui="">
      {r ? (
        <div aria-hidden="true" className="fixed rounded-md pointer-events-none transition-all duration-200"
          style={{ top: r.top - PAD, left: r.left - PAD, width: r.width + 2 * PAD, height: r.height + 2 * PAD,
            boxShadow: '0 0 0 9999px rgb(var(--rgb-navy) / 0.55)', outline: '2px solid var(--color-blue)' }} />
      ) : (
        <div aria-hidden="true" className="fixed inset-0" style={{ backgroundColor: 'rgb(var(--rgb-navy) / 0.55)' }} />
      )}
      <div ref={tipRef} role="dialog" aria-modal="true" aria-labelledby={`${id}-t`} aria-describedby={`${id}-b`} onKeyDown={onKeyDown}
        className="fixed rounded-lg p-4 flex flex-col gap-2"
        style={{ top: tip?.top ?? 0, left: tip?.left ?? 0, width: tip?.width ?? 340, opacity: tip ? 1 : 0,
          backgroundColor: 'var(--color-surface)', border: 'var(--border)', boxShadow: '0 12px 40px rgb(var(--rgb-black) / 0.3)' }}>
        <p className="label">Tour · {index + 1} of {steps.length}</p>
        <h2 id={`${id}-t`} ref={titleRef} tabIndex={-1} className="font-semibold text-base outline-none">{step.title}</h2>
        <p id={`${id}-b`} className="text-sm" style={{ color: 'var(--color-text-muted)' }}>{step.body}</p>
        <div className="flex items-center justify-between gap-3 pt-2">
          <div className="flex gap-1.5" aria-hidden="true">
            {steps.map((s, i) => (
              <span key={s.target} className="w-1.5 h-1.5 rounded-full"
                style={{ backgroundColor: i === index ? 'var(--color-blue)' : 'rgb(var(--rgb-ink) / 0.15)' }} />
            ))}
          </div>
          <div className="flex items-center gap-2">
            {!last && <button onClick={onEnd} className="text-sm px-2 min-h-[40px]" style={{ color: 'var(--color-text-muted)' }}>Skip tour</button>}
            {index > 0 && <button onClick={back} className="btn-ghost min-h-[40px]">Back</button>}
            <button onClick={next} className="btn-primary min-h-[40px]">{last ? 'Done' : 'Next'}</button>
          </div>
        </div>
      </div>
    </div>,
    document.body,
  )
}
