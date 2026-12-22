// The item being dragged, following the pointer, with the day it would land on (CIQ-223).
const dayName = iso => {
  const [y, m, d] = iso.split('-').map(Number)
  return new Date(y, m - 1, d).toLocaleDateString('en-US', { weekday: 'short', month: 'short', day: 'numeric' })
}

export default function DragGhost({ drag }) {
  return (
    <div role="status" className="fixed z-[300] pointer-events-none rounded-lg px-2.5 py-1.5 max-w-[200px]"
      style={{ left: drag.x + 12, top: drag.y - 44, backgroundColor: 'var(--color-navy)', color: 'var(--color-white)' }}>
      <p className="text-xs font-semibold truncate">{drag.label}</p>
      <p className="text-[11px]" style={{ color: 'rgb(var(--rgb-white) / 0.75)' }}>
        {drag.over && drag.over !== drag.from ? `Move to ${dayName(drag.over)}` : 'Drag to another day'}
      </p>
    </div>
  )
}
