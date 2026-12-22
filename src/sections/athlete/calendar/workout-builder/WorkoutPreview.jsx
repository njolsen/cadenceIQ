import { ZONE_LEGEND, zoneColor } from './workoutMath'

const PH = 52

// The whole workout as zone-coloured bars, with its estimated TSS.
export default function WorkoutPreview({ segments, tss }) {
  const total = segments.reduce((s, x) => s + x.dur, 0)
  const tallest = Math.max(1.15, ...segments.map(x => x.v)) // a sprint mustn't run off the top
  return (
    <div className="rounded-xl overflow-hidden" style={{ backgroundColor: 'rgb(var(--rgb-ink) / 0.03)', border: 'var(--border)', padding: '10px 12px 8px' }}>
      <div className="flex items-center justify-between mb-2">
        <p className="section-title">Workout shape</p>
        {tss > 0 && (
          <span className="data-value text-[11px] font-semibold px-2 py-0.5 rounded"
            style={{ backgroundColor: 'rgb(var(--rgb-blue) / 0.10)', color: 'var(--color-blue-text)' }}>
            ~{tss} TSS
          </span>
        )}
      </div>
      <div style={{ display: 'flex', height: PH + 'px', gap: '2px', alignItems: 'flex-end' }}>
        {segments.map((s, i) => (
          <div key={i} style={{
            flex: s.dur / total,
            height: Math.max(Math.min(s.v / tallest, 1) * PH, 3) + 'px',
            backgroundColor: zoneColor(s.v),
            borderRadius: '2px 2px 0 0',
            minWidth: '3px',
          }} />
        ))}
      </div>
      <div style={{ height: '1px', backgroundColor: 'rgb(var(--rgb-ink) / 0.10)', margin: '0 0 4px' }} />
      <div className="flex items-center justify-between">
        <span className="data-value text-[9px]" style={{ color: 'var(--color-text-muted)' }}>Start</span>
        <div className="flex items-center gap-2.5">
          {ZONE_LEGEND.map(([c,l]) => (
            <span key={l} className="flex items-center gap-1 text-[9px]" style={{ color: 'var(--color-text-muted)' }}>
              <span style={{ width: 6, height: 6, borderRadius: 1, backgroundColor: c, display: 'inline-block' }} />{l}
            </span>
          ))}
        </div>
        <span className="data-value text-[9px]" style={{ color: 'var(--color-text-muted)' }}>Finish</span>
      </div>
    </div>
  )
}
