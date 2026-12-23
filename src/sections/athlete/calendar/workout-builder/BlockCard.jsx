import { GripVertical } from 'lucide-react'
import DurInput from './DurInput'
import PctField from './PctField'
import Stepper from './Stepper'
import { INTERVAL_TYPES, zoneColor, blockShape, blockMinutes, fmtMin } from './workoutMath'

// One block in the workout timeline: its shape, length and settings.
// onUpdate(patch) changes the block; onRemove takes it out. The handle drags it to another place
// (handleProps), or moves it with the arrow keys (onStep(-1 | 1)).
export default function BlockCard({ block, ftp, onUpdate, onRemove, handleProps, onStep }) {
  const it    = INTERVAL_TYPES.find(t => t.id === block.type)
  const shape = blockShape(block)
  const tot   = shape.reduce((s, x) => s + x.dur, 0)
  const dur   = blockMinutes(block)
  const MH    = 24
  const isStructured = ['hard_easy','hard_harder_easy','ramp_up','ramp_down'].includes(block.type)

  return (
    <div data-block className="rounded-xl overflow-hidden"
      style={{ border: 'var(--border)', backgroundColor: 'var(--color-white)' }}>

      {/* Header row */}
      <div className="flex items-center gap-2.5 px-3 py-2" style={{ borderBottom: isStructured ? '0.5px solid rgb(var(--rgb-ink) / 0.06)' : 'none', backgroundColor: isStructured ? 'rgb(var(--rgb-ink) / 0.02)' : 'transparent' }}>
        <button type="button" {...handleProps} aria-label={`Move ${it?.label}`} title="Drag, or use the up and down arrow keys"
          onKeyDown={e => {
            const by = e.key === 'ArrowUp' ? -1 : e.key === 'ArrowDown' ? 1 : 0
            if (by) { e.preventDefault(); onStep(by) }
          }}
          className="-ml-1.5 p-0.5 flex-shrink-0 cursor-grab" style={{ ...handleProps.style, color: 'var(--color-faint)' }}>
          <GripVertical size={16} strokeWidth={1.75} />
        </button>
        <div style={{ display: 'flex', height: MH + 'px', gap: '1.5px', alignItems: 'flex-end', flexShrink: 0 }}>
          {shape.map((s, si) => (
            <div key={si} style={{
              width: Math.max((s.dur / tot) * 36, 2) + 'px',
              height: Math.max(Math.min(s.v, 1.5) * MH, 2) + 'px',
              backgroundColor: zoneColor(s.v),
              borderRadius: '1px 1px 0 0',
            }} />
          ))}
        </div>
        <p className="text-xs font-semibold flex-1">{it?.label}</p>
        <span className="data-value text-xs font-semibold px-2 py-0.5 rounded flex-shrink-0"
          style={{ backgroundColor: 'rgb(var(--rgb-blue) / 0.10)', color: 'var(--color-blue-text)' }}>
          {fmtMin(dur)}
        </span>
        <button onClick={onRemove}
          className="w-5 h-5 rounded-full flex items-center justify-center text-[10px] ml-0.5 flex-shrink-0"
          style={{ backgroundColor: 'rgb(var(--rgb-ink) / 0.06)', color: 'var(--color-text-muted)' }}>✕</button>
      </div>

      {/* Config row — duration + intensity for simple types, interval config for structured */}
      <div className="px-3 py-2 space-y-2">
        {!isStructured && (
          <>
            <div className="flex items-center gap-4 flex-wrap">
              <div className="flex items-center gap-1.5">
                <p className="text-[10px]" style={{ color: 'var(--color-text-muted)' }}>Duration</p>
                <DurInput
                  val={block.durationMin}
                  onChange={v => onUpdate({ durationMin: v })}
                  minVal={0.25}
                  maxVal={180}
                />
              </div>
              <PctField label="% FTP" value={block.ftpPct ?? 60} ftp={ftp} onChange={v => onUpdate({ ftpPct: v })} />
            </div>
          </>
        )}

        {block.type === 'hard_easy' && (
          <>
            <div className="flex items-center gap-3 flex-wrap">
              <div>
                <p className="text-[10px] mb-1" style={{ color: 'var(--color-text-muted)' }}>Sets</p>
                <Stepper val={block.sets ?? 4} suffix=""
                  onDec={() => onUpdate({ sets: Math.max(1, (block.sets ?? 4) - 1) })}
                  onInc={() => onUpdate({ sets: Math.min(20, (block.sets ?? 4) + 1) })} />
              </div>
              <span className="text-xs mt-4" style={{ color: 'var(--color-text-muted)' }}>×</span>
              <div>
                <p className="text-[10px] mb-1" style={{ color: 'var(--color-text-muted)' }}>Work</p>
                <DurInput val={block.workMin ?? 4}
                  onChange={v => onUpdate({ workMin: v })} />
              </div>
              <div>
                <p className="text-[10px] mb-1" style={{ color: 'var(--color-text-muted)' }}>Rest</p>
                <DurInput val={block.restMin ?? 2}
                  onChange={v => onUpdate({ restMin: v })} />
              </div>
              <p className="text-[10px] mt-4 data-value" style={{ color: 'var(--color-text-muted)' }}>
                = {fmtMin(dur)} total
              </p>
            </div>
            <div className="flex items-center gap-4 flex-wrap pt-1" style={{ borderTop: '0.5px solid rgb(var(--rgb-ink) / 0.06)' }}>
              <PctField label="Work % FTP" value={block.workFtpPct ?? 95} ftp={ftp} onChange={v => onUpdate({ workFtpPct: v })} />
              <PctField label="Rest % FTP" value={block.restFtpPct ?? 55} ftp={ftp} onChange={v => onUpdate({ restFtpPct: v })} />
            </div>
          </>
        )}

        {block.type === 'hard_harder_easy' && (
          <>
            <div className="flex items-center gap-3 flex-wrap">
              <div>
                <p className="text-[10px] mb-1" style={{ color: 'var(--color-text-muted)' }}>Sets</p>
                <Stepper val={block.sets ?? 3} suffix=""
                  onDec={() => onUpdate({ sets: Math.max(1, (block.sets ?? 3) - 1) })}
                  onInc={() => onUpdate({ sets: Math.min(10, (block.sets ?? 3) + 1) })} />
              </div>
              <span className="text-xs mt-4" style={{ color: 'var(--color-text-muted)' }}>×</span>
              <div>
                <p className="text-[10px] mb-1" style={{ color: 'var(--color-text-muted)' }}>Hard</p>
                <DurInput val={block.hardMin ?? 3}
                  onChange={v => onUpdate({ hardMin: v })} />
              </div>
              <div>
                <p className="text-[10px] mb-1" style={{ color: 'var(--color-text-muted)' }}>Harder</p>
                <DurInput val={block.harderMin ?? 2}
                  onChange={v => onUpdate({ harderMin: v })} />
              </div>
              <div>
                <p className="text-[10px] mb-1" style={{ color: 'var(--color-text-muted)' }}>Easy</p>
                <DurInput val={block.easyMin ?? 2}
                  onChange={v => onUpdate({ easyMin: v })} />
              </div>
              <p className="text-[10px] mt-4 data-value" style={{ color: 'var(--color-text-muted)' }}>
                = {fmtMin(dur)} total
              </p>
            </div>
            <div className="flex items-center gap-4 flex-wrap pt-1" style={{ borderTop: '0.5px solid rgb(var(--rgb-ink) / 0.06)' }}>
              <PctField label="Hard % FTP" value={block.hardFtpPct ?? 85} ftp={ftp} onChange={v => onUpdate({ hardFtpPct: v })} />
              <PctField label="Harder % FTP" value={block.harderFtpPct ?? 100} ftp={ftp} onChange={v => onUpdate({ harderFtpPct: v })} />
              <PctField label="Easy % FTP" value={block.easyFtpPct ?? 50} ftp={ftp} onChange={v => onUpdate({ easyFtpPct: v })} />
            </div>
          </>
        )}

        {(block.type === 'ramp_up' || block.type === 'ramp_down') && (
          <>
            <div className="flex items-center gap-3 flex-wrap">
              <div>
                <p className="text-[10px] mb-1" style={{ color: 'var(--color-text-muted)' }}>Steps</p>
                <Stepper val={block.steps ?? 4} suffix=""
                  onDec={() => onUpdate({ steps: Math.max(2, (block.steps ?? 4) - 1) })}
                  onInc={() => onUpdate({ steps: Math.min(12, (block.steps ?? 4) + 1) })} />
              </div>
              <span className="text-xs mt-4" style={{ color: 'var(--color-text-muted)' }}>×</span>
              <div>
                <p className="text-[10px] mb-1" style={{ color: 'var(--color-text-muted)' }}>Per step</p>
                <DurInput val={block.stepMin ?? 5}
                  onChange={v => onUpdate({ stepMin: v })} />
              </div>
              <p className="text-[10px] mt-4 data-value" style={{ color: 'var(--color-text-muted)' }}>
                = {fmtMin(dur)} total
              </p>
            </div>
            <div className="flex items-center gap-4 flex-wrap pt-1" style={{ borderTop: '0.5px solid rgb(var(--rgb-ink) / 0.06)' }}>
              <PctField label="Start % FTP" value={block.type === 'ramp_up' ? (block.ftpLow ?? 35) : (block.ftpHigh ?? 88)} ftp={ftp}
                onChange={v => onUpdate(block.type === 'ramp_up' ? { ftpLow: v } : { ftpHigh: v })} />
              <span className="text-xs" style={{ color: 'var(--color-text-muted)' }}>→</span>
              <PctField label="End % FTP" value={block.type === 'ramp_up' ? (block.ftpHigh ?? 88) : (block.ftpLow ?? 35)} ftp={ftp}
                onChange={v => onUpdate(block.type === 'ramp_up' ? { ftpHigh: v } : { ftpLow: v })} />
            </div>
          </>
        )}

        {/* CIQ-202: ride this block on a gradient (no ERG); its % FTP stays as a guide */}
        <label className="flex items-center gap-2 text-[11px] pt-1" style={{ color: 'var(--color-text-muted)' }}>
          <input type="checkbox" checked={Boolean(block.feel)} onChange={e => onUpdate({ feel: e.target.checked || undefined })} />
          Ride by feel: a gradient you change with − / +, no ERG
        </label>
      </div>
    </div>
  )
}
