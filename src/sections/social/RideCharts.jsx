import { chartPaths, indexAt } from './rideCharts.js'

const W = 1000
const H = 100
const muted = { color: 'var(--color-text-muted)' }

// The ride's charts (CIQ-248), one below another on a shared axis. Moving along any of them (or
// the slider, for keyboards) picks a point: each chart shows its value there, and the page marks
// it on the map. data: rideCharts(); at / onAt: the point picked.
export default function RideCharts({ data, at, onAt }) {
  const { x, axis, charts } = data
  const i = at ?? 0
  const share = at == null ? null : (x[at] - x[0]) / ((x.at(-1) - x[0]) || 1)
  const pick = e => {
    const box = e.currentTarget.getBoundingClientRect()
    onAt(indexAt(x, (e.clientX - box.left) / box.width))
  }
  return (
    <div className="card p-4 space-y-4">
      {charts.map(c => (
        <figure key={c.key}>
          <figcaption className="flex justify-between items-baseline gap-3">
            <span className="section-title">{c.label}</span>
            <span className="data-value text-[13px]" style={muted}>
              {c.values[i] == null ? '—' : `${c.values[i].toLocaleString('en-US')} ${c.unit}`}
            </span>
          </figcaption>
          <svg viewBox={`0 0 ${W} ${H}`} preserveAspectRatio="none" role="img" aria-label={summary(c)}
            className="w-full h-20 mt-1 cursor-crosshair" style={{ touchAction: 'pan-y', borderBottom: 'var(--border)' }}
            onPointerMove={pick} onPointerDown={pick}>
            <Line x={x} chart={c} />
            {share != null && (
              <line x1={share * W} x2={share * W} y1="0" y2={H} stroke="var(--color-text-muted)" strokeDasharray="4 3"
                vectorEffect="non-scaling-stroke" />
            )}
          </svg>
        </figure>
      ))}
      <div>
        <input type="range" className="w-full" min={0} max={x.length - 1} value={at ?? 0}
          aria-label="Move through the ride" aria-valuetext={axis(x[at ?? 0])}
          onChange={e => onAt(Number(e.target.value))} />
        <p className="flex justify-between gap-3 data-value text-xs" style={muted}>
          <span>{axis(x[0])}</span>
          <span>{at == null ? 'Slide to see each value' : `At ${axis(x[i])}`}</span>
          <span>{axis(x.at(-1))}</span>
        </p>
      </div>
    </div>
  )
}

function Line({ x, chart }) {
  const { line, area } = chartPaths(x, chart.values, W, H, chart.key !== 'alt' && chart.key !== 'hr')
  return (
    <>
      {chart.key === 'alt' && <path d={area} fill="rgb(var(--rgb-icon) / 0.12)" />}
      <path d={line} fill="none" stroke={chart.color} strokeWidth="2" strokeLinejoin="round" vectorEffect="non-scaling-stroke" />
    </>
  )
}

function summary(c) {
  const real = c.values.filter(v => v != null)
  return `${c.label}: ${Math.min(...real)} to ${Math.max(...real)} ${c.unit}`
}
