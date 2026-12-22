import { useEffect, useRef, useState } from 'react'

// Dragging a calendar item to another day (CIQ-223), by mouse or touch. A mouse drags after a
// few pixels; a finger has to hold first, so a swipe still scrolls the month.
export const DRAG = { MOUSE_PX: 6, HOLD_MS: 350, SLOP_PX: 8, EDGE_PX: 56, SCROLL_PX: 9 }

const dayAt = (x, y) => document.elementFromPoint(x, y)?.closest('[data-date]')?.dataset.date ?? null

// Keeps the click that follows a drag from opening the item or the day.
function swallowClick() {
  const stop = e => { e.preventDefault(); e.stopPropagation() }
  window.addEventListener('click', stop, { capture: true, once: true })
  setTimeout(() => window.removeEventListener('click', stop, { capture: true }), 50)
}

// onMove(fromDate, toDate, item). → { drag: { item, label, from, over, x, y } | null, dragProps(date, item, label) }
export function useDragDay(onMove) {
  const [drag, setDrag] = useState(null)
  const cancelRef = useRef(null)
  const holding = useRef(false) // a drag is under way: the page mustn't scroll with the finger
  // Listening from the start: a browser may ignore a touchmove listener added mid-gesture.
  useEffect(() => {
    const holdScroll = e => { if (holding.current) e.preventDefault() }
    document.addEventListener('touchmove', holdScroll, { passive: false })
    return () => { document.removeEventListener('touchmove', holdScroll); cancelRef.current?.() }
  }, [])

  function start(e, from, item, label) {
    if (e.button !== 0 || cancelRef.current) return
    const touch = e.pointerType !== 'mouse'
    const scroller = e.currentTarget.closest('[data-cal-scroll]')
    const origin = { x: e.clientX, y: e.clientY }
    let point = origin
    let active = false
    let frame = 0

    const show = () => setDrag({ item, label, from, over: dayAt(point.x, point.y), ...point })

    // Scrolls the month while the item is held near its top or bottom.
    const autoScroll = () => {
      const box = scroller?.getBoundingClientRect()
      // Only when the drag has headed that way, so picking up an item near an edge holds still.
      // On a phone the month can run past the screen, so its visible part counts.
      const up = box && point.y < Math.max(box.top, 0) + DRAG.EDGE_PX && point.y < origin.y - DRAG.SLOP_PX
      const down = box && point.y > Math.min(box.bottom, window.innerHeight) - DRAG.EDGE_PX && point.y > origin.y + DRAG.SLOP_PX
      const step = up ? -DRAG.SCROLL_PX : down ? DRAG.SCROLL_PX : 0
      if (step) { scroller.scrollTop += step; show() }
      frame = requestAnimationFrame(autoScroll)
    }
    const activate = () => { active = true; holding.current = true; show(); frame = requestAnimationFrame(autoScroll) }
    const hold = touch ? setTimeout(activate, DRAG.HOLD_MS) : 0

    const move = ev => {
      point = { x: ev.clientX, y: ev.clientY }
      if (active) { show(); return }
      const far = Math.hypot(point.x - origin.x, point.y - origin.y)
      if (!touch && far > DRAG.MOUSE_PX) activate()
      else if (touch && far > DRAG.SLOP_PX) end() // a scroll, not a drag
    }
    const up = ev => {
      const to = active ? dayAt(ev.clientX, ev.clientY) : null
      if (active) swallowClick()
      end()
      if (to && to !== from) onMove(from, to, item)
    }
    const key = ev => { if (ev.key === 'Escape') { if (active) swallowClick(); end() } }
    // A long press must not also open the item's menu.
    const noMenu = ev => { if (touch) { ev.preventDefault(); ev.stopPropagation() } }

    const listeners = [
      [window, 'pointermove', move], [window, 'pointerup', up], [window, 'pointercancel', () => end()], [window, 'keydown', key],
      [window, 'contextmenu', noMenu, { capture: true }],
    ]
    function end() {
      clearTimeout(hold)
      cancelAnimationFrame(frame)
      for (const [target, type, fn, opts] of listeners) target.removeEventListener(type, fn, opts)
      cancelRef.current = null
      holding.current = false
      setDrag(null)
    }
    for (const [target, type, fn, opts] of listeners) target.addEventListener(type, fn, opts)
    cancelRef.current = end
  }

  const dragProps = (date, item, label) => ({
    onPointerDown: e => start(e, date, item, label),
    onDragStart: e => e.preventDefault(),
  })

  return { drag, dragProps }
}
