import { useEffect, useRef, useState } from 'react'
import { dropPlace } from './blockOrder'

// Dragging blocks in the builder (CIQ-244), by mouse or finger: a new one from the palette, or one
// already in the timeline by its handle. Both take `touch-action: none`, so a finger drags at once.
const DRAG = { START_PX: 6, EDGE_PX: 56, SCROLL_PX: 9, REACH_PX: 32 }

// Keeps the click that follows a drag from also adding the block at the end.
function swallowClick() {
  const stop = e => { e.preventDefault(); e.stopPropagation() }
  window.addEventListener('click', stop, { capture: true, once: true })
  setTimeout(() => window.removeEventListener('click', stop, { capture: true }), 50)
}

const scrollParent = el => {
  for (let p = el?.parentElement; p; p = p.parentElement) {
    if (p.scrollHeight > p.clientHeight && /auto|scroll/.test(getComputedStyle(p).overflowY)) return p
  }
  return null
}

// onDrop(what, place). → { listRef (the timeline, its blocks marked data-block),
// drag: { label, x, y, place (null when off the timeline) } | null, dragProps(what, label) }
export function useBlockDrag(onDrop) {
  const [drag, setDrag] = useState(null)
  const listRef = useRef(null)
  const cancelRef = useRef(null)
  useEffect(() => () => cancelRef.current?.(), [])

  function start(e, what, label) {
    if (e.button !== 0 || cancelRef.current) return
    const scroller = scrollParent(listRef.current)
    const origin = { x: e.clientX, y: e.clientY }
    let point = origin, active = false, frame = 0

    const placeAt = () => {
      const box = listRef.current?.getBoundingClientRect()
      const R = DRAG.REACH_PX
      if (!box || point.x < box.left - R || point.x > box.right + R || point.y < box.top - R || point.y > box.bottom + R) return null
      const middles = [...listRef.current.querySelectorAll('[data-block]')].map(el => { const r = el.getBoundingClientRect(); return r.top + r.height / 2 })
      return dropPlace(middles, point.y)
    }
    const show = () => setDrag({ label, ...point, place: placeAt() })
    // Scrolls the form while the block is held near its top or bottom.
    const autoScroll = () => {
      const box = scroller?.getBoundingClientRect()
      const up = box && point.y < Math.max(box.top, 0) + DRAG.EDGE_PX && point.y < origin.y - DRAG.START_PX
      const down = box && point.y > Math.min(box.bottom, window.innerHeight) - DRAG.EDGE_PX && point.y > origin.y + DRAG.START_PX
      const step = up ? -DRAG.SCROLL_PX : down ? DRAG.SCROLL_PX : 0
      if (step) { scroller.scrollTop += step; show() }
      frame = requestAnimationFrame(autoScroll)
    }
    const move = ev => {
      point = { x: ev.clientX, y: ev.clientY }
      if (!active && Math.hypot(point.x - origin.x, point.y - origin.y) > DRAG.START_PX) { active = true; frame = requestAnimationFrame(autoScroll) }
      if (active) show()
    }
    const up = ev => {
      point = { x: ev.clientX, y: ev.clientY }
      const place = active ? placeAt() : null
      if (active) swallowClick()
      end()
      if (place != null) onDrop(what, place)
    }
    const key = ev => { if (ev.key === 'Escape' && active) { ev.stopPropagation(); swallowClick(); end() } }
    const listeners = [[window, 'pointermove', move], [window, 'pointerup', up], [window, 'pointercancel', () => end()], [window, 'keydown', key, true]]
    function end() {
      cancelAnimationFrame(frame)
      for (const [target, type, fn, opts] of listeners) target.removeEventListener(type, fn, opts)
      cancelRef.current = null
      setDrag(null)
    }
    for (const [target, type, fn, opts] of listeners) target.addEventListener(type, fn, opts)
    cancelRef.current = end
  }

  const dragProps = (what, label) => ({
    onPointerDown: e => start(e, what, label),
    onDragStart: e => e.preventDefault(),
    style: { touchAction: 'none' },
  })

  return { listRef, drag, dragProps }
}
