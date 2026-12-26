import { STATUS, componentWear, deriveStatus } from './garageData'
import { diagramSpots, DRAWING } from './bikeDiagram.js'

const LEGEND = ['good', 'soon', 'now', 'overdue']
const line = { stroke: 'var(--color-faint)', strokeWidth: 3, strokeLinecap: 'round', strokeLinejoin: 'round', fill: 'none' }

// A line drawing of a bike with a dot for each component, coloured by its wear (CIQ-54).
// Clicking a dot opens that component's row (onPick(id)). Parts the drawing doesn't know stay
// in the list only.
export default function BikeDiagram({ bike, components, openId, onPick }) {
  const spots = diagramSpots(components)
  if (spots.length === 0) return null
  const byId = Object.fromEntries(components.map(c => [c.id, c]))
  const { rearHub: [rx, ry], frontHub: [fx, fy], wheelR, bb: [bx, by], seatTop: [sx, sy], headTop: [hx, hy], headBottom: [hbx, hby], saddle: [sdx, sdy], bars: [brx, bry] } = DRAWING

  return (
    <div className="px-5 py-3 flex flex-col sm:flex-row sm:items-center gap-3" style={{ backgroundColor: 'var(--color-white)', borderTop: '0.5px solid rgb(var(--rgb-ink) / 0.07)' }}>
      <svg viewBox="0 0 300 170" className="w-full sm:w-80 shrink-0" role="img" aria-label={`${bike.name}: component wear`}>
        <circle cx={rx} cy={ry} r={wheelR} {...line} strokeWidth={2.5} />
        <circle cx={fx} cy={fy} r={wheelR} {...line} strokeWidth={2.5} />
        {/* frame: chainstay, seatstay, seat tube, top tube, down tube, fork */}
        <path d={`M${rx} ${ry} L${bx} ${by} L${sx} ${sy} L${rx} ${ry} M${sx} ${sy} L${hx} ${hy} L${hbx} ${hby} L${bx} ${by} M${hbx} ${hby} L${fx} ${fy}`} {...line} />
        <path d={`M${sx} ${sy} L${sdx} ${sdy - 4} M${sdx - 12} ${sdy - 4} L${sdx + 10} ${sdy - 4} M${hx} ${hy} L${brx} ${bry} q10 0 8 12`} {...line} />
        <circle cx={bx} cy={by} r={7} {...line} strokeWidth={2} />
        {spots.map(s => {
          const c = byId[s.id]
          const st = STATUS[deriveStatus(componentWear(c, bike).miles, c.limit)]
          const open = openId === s.id
          return (
            <g key={s.id} onClick={() => onPick(s.id)} style={{ cursor: 'pointer' }}>
              <title>{`${s.name}: ${st.label}`}</title>
              <circle cx={s.x} cy={s.y} r={open ? 9 : 7} fill={st.bar} stroke="var(--color-white)" strokeWidth={2} />
            </g>
          )
        })}
      </svg>
      <div className="flex flex-wrap gap-x-3 gap-y-1 text-[11px]" style={{ color: 'var(--color-text-muted)' }}>
        {LEGEND.map(k => (
          <span key={k} className="flex items-center gap-1.5">
            <span className="inline-block w-2 h-2 rounded-full" style={{ backgroundColor: STATUS[k].bar }} />{STATUS[k].label}
          </span>
        ))}
        <span className="w-full">Tap a dot to open that part.</span>
      </div>
    </div>
  )
}
