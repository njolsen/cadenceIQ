import { useState } from 'react'
import { toDec, toHHMM, toLabel } from './dayTime'

// Waking-day timeline bar using unified blocks array
// ride: { start, end } in decimal hours, drawn in blue over the free window it sits in.
function buildSegs(wake, bed, blocks, windows, ride) {
  const BLOCK_COLOR = { work: 'rgb(var(--rgb-ink) / 0.28)', school: 'rgb(var(--rgb-ink) / 0.28)', social: 'rgb(var(--rgb-ink) / 0.28)', family: 'rgb(var(--rgb-ink) / 0.28)', other: 'rgb(var(--rgb-ink) / 0.28)' }
  const BLOCK_LABEL = { work: 'Work', school: 'School', social: 'Social', family: 'Family', other: 'Other' }
  const wD = toDec(wake), bD = toDec(bed), span = bD - wD
  // Clamp blocks to the waking day — skip anything starting after bed, trim anything ending past bed
  const clampedBlocks = blocks
    .filter(b => toDec(b.start) < bD && toDec(b.end) > wD)
    .map(b => ({ ...b, start: toHHMM(Math.max(toDec(b.start), wD)), end: toHHMM(Math.min(toDec(b.end), bD)) }))
  const raw = [
    ...clampedBlocks.map(b => ({
      start: toDec(b.start), end: toDec(b.end),
      color: BLOCK_COLOR[b.type] ?? 'rgb(var(--rgb-ink) / 0.20)',
      label: b.label || BLOCK_LABEL[b.type] || 'Block',
      kind: 'block',
    })),
    ...windows.flatMap(w => {
      // The free window around the ride: the parts before and after it stay free.
      const parts = ride && ride.start < w.end && ride.end > w.start
        ? [[w.start, ride.start], [ride.end, w.end]].filter(([a, b]) => b - a > 0.01)
        : [[w.start, w.end]]
      return parts.map(([a, b]) => ({ start: a, end: b, color: 'var(--color-good)', label: `${Math.round((b - a) * 10) / 10}h`, kind: 'gap' }))
    }),
    ...(ride ? [{ start: ride.start, end: ride.end, color: 'var(--color-blue)', label: 'ride', kind: 'ride' }] : []),
  ].sort((a, b) => a.start - b.start)
  const segs = []
  let cur = wD
  for (const block of raw) {
    if (block.start > cur) segs.push({ start: cur, end: block.start, color: 'rgb(var(--rgb-ink) / 0.07)', label: null, kind: 'filler' })
    segs.push(block)
    cur = Math.max(cur, block.end)
  }
  if (cur < bD) segs.push({ start: cur, end: bD, color: 'rgb(var(--rgb-ink) / 0.07)', label: null, kind: 'filler' })
  return { segs, span }
}

// The Overview's day line (CIQ-100): a thin bar, free time as a calm green tint, commitments
// grey, the picked ride solid blue, and an hour scale under it.
function DayLine({ segs, wD, bD, span, height }) {
  const first = Math.ceil(wD / 3) * 3
  const ticks = []
  for (let h = first; h < bD - 0.5; h += 3) if (h - wD > 0.5) ticks.push(h)
  const pct = h => `${((h - wD) / span) * 100}%`
  const color = s => (s.kind === 'gap' ? 'rgb(var(--rgb-good) / 0.35)' : s.kind === 'filler' ? 'rgb(var(--rgb-ink) / 0.06)' : s.color)
  return (
    <div className="flex-1 min-w-0">
      <div className="rounded-sm overflow-hidden flex gap-px" style={{ height }} role="img"
        aria-label={segs.filter(s => s.kind !== 'filler').map(s => `${s.kind === 'gap' ? 'free' : s.kind === 'ride' ? 'ride' : s.label} ${toLabel(s.start)}–${toLabel(s.end)}`).join(', ') || 'No times yet'}>
        {segs.map((s, i) => (
          <div key={i} title={`${s.kind === 'gap' ? 'Free' : s.kind === 'ride' ? 'Ride' : s.label ?? ''} ${toLabel(s.start)}–${toLabel(s.end)}`}
            style={{ flex: Math.max((s.end - s.start) / span, 0.01), backgroundColor: color(s) }} />
        ))}
      </div>
      <div className="relative h-4 mt-1 data-value text-[11px]" style={{ color: 'var(--color-text-muted)' }}>
        <span className="absolute left-0">{toLabel(wD)}</span>
        {ticks.map(h => <span key={h} className="absolute hidden sm:block" style={{ left: pct(h), transform: 'translateX(-50%)' }}>{toLabel(h)}</span>)}
        <span className="absolute right-0">{toLabel(bD)}</span>
      </div>
    </div>
  )
}

// height: the bar's height in px; below 30 it's the thin day line with an hour scale.
export default function MiniTimeline({ wake, bed, blocks, windows, ride = null, height = 36, dark = false }) {
  const wD = toDec(wake), bD = toDec(bed)
  const { segs: rawSegs, span } = buildSegs(wake, bed, blocks, windows, ride)
  const [hoveredIdx, setHoveredIdx] = useState(null)
  if (height < 30 && !dark) return <DayLine segs={rawSegs} wD={wD} bD={bD} span={span} height={height} />

  // On dark backgrounds swap the near-black committed/filler colors to white-tinted
  const segs = dark ? rawSegs.map(s => ({
    ...s,
    color: s.kind === 'gap' || s.kind === 'ride' ? s.color      // keep green / blue
         : s.kind === 'block'  ? 'rgb(var(--rgb-white) / 0.22)'     // visible on dark
         :                       'rgb(var(--rgb-white) / 0.07)',     // filler
  })) : rawSegs

  const labelSegs = height < 30 ? [] : segs.filter(s => s.kind === 'gap' && s.label)

  const labelColor     = dark ? 'rgb(var(--rgb-white) / 0.90)' : 'var(--color-good-text)'
  const subLabelColor  = dark ? 'rgb(var(--rgb-white) / 0.60)' : 'var(--color-text-muted)'
  const timeLabelColor = dark ? 'rgb(var(--rgb-white) / 0.30)' : 'rgb(var(--rgb-ink) / 0.30)'

  return (
    <div className="flex-1 min-w-0 flex flex-col gap-1">
      {/* Outer wrapper: relative but NO overflow-hidden so tooltip can escape upward */}
      <div className="relative" style={{ height }}>

        {/* Layer 1 — colored segments, clipped to rounded bar shape */}
        <div className={`absolute inset-0 ${height < 30 ? 'rounded-full' : 'rounded-xl'} overflow-hidden flex gap-px`}>
          {segs.map((s, i) => (
            <div key={i} style={{ flex: Math.max((s.end - s.start) / span, 0.01), backgroundColor: s.color, transition: 'flex 0.3s ease' }} />
          ))}
        </div>

        {/* Layer 2 — gap labels, overflow visible so narrow segments still show full text */}
        <div className="absolute inset-0 pointer-events-none" style={{ overflow: 'visible' }}>
          {labelSegs.map((s, i) => {
            const centerPct = ((s.start + s.end) / 2 - wD) / span * 100
            return (
              <div key={i} className="absolute flex flex-col"
                style={{ left: `${centerPct}%`, top: '50%', transform: 'translate(-50%, -50%)', alignItems: 'center' }}>
                <span className="data-value font-semibold leading-none" style={{ fontSize: 9, whiteSpace: 'nowrap', color: labelColor }}>{s.label}</span>
                <span className="leading-none mt-0.5" style={{ fontSize: 8, color: subLabelColor, opacity: 0.75 }}>free</span>
              </div>
            )
          })}
        </div>

        {/* Layer 3 — hover zones + tooltip, NOT clipped so tooltip floats above bar */}
        <div className="absolute inset-0 flex rounded-xl" style={{ cursor: 'default' }}>
          {segs.map((s, i) => {
            const hrs = Math.round((s.end - s.start) * 10) / 10
            const show = hoveredIdx === i && s.kind !== 'filler'
            return (
              <div key={i} className="relative"
                style={{ flex: Math.max((s.end - s.start) / span, 0.01) }}
                onMouseEnter={() => setHoveredIdx(i)}
                onMouseLeave={() => setHoveredIdx(null)}
              >
                {show && (
                  <div className="absolute pointer-events-none"
                    style={{ bottom: 'calc(100% + 5px)', left: '50%', transform: 'translateX(-50%)', zIndex: 10 }}>
                    <div className="data-value px-1.5 py-0.5 rounded-md font-semibold"
                      style={{ fontSize: 10, whiteSpace: 'nowrap', backgroundColor: 'var(--color-navy)', color: 'var(--color-white)' }}>
                      {s.kind === 'ride' ? 'ride · ' : ''}{hrs}h
                    </div>
                  </div>
                )}
              </div>
            )
          })}
        </div>

      </div>
      <div className="flex justify-between">
        <span className="data-value text-[9px]" style={{ color: timeLabelColor }}>{toLabel(wD)}</span>
        <span className="data-value text-[9px]" style={{ color: timeLabelColor }}>{toLabel(bD)}</span>
      </div>
    </div>
  )
}
