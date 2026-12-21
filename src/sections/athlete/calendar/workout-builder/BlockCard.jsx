import DurInput from './DurInput'
import Stepper from './Stepper'
import { INTERVAL_TYPES, zoneColor, blockShape, blockMinutes, fmtMin } from './workoutMath'

// One block in the workout timeline: its shape, length and settings.
// onUpdate(patch) changes the block; onRemove takes it out.
export default function BlockCard({ block, ftp, onUpdate, onRemove }) {
  const it    = INTERVAL_TYPES.find(t => t.id === block.type)
  const shape = blockShape(block)
  const tot   = shape.reduce((s, x) => s + x.dur, 0)
  const dur   = blockMinutes(block)
  const MH    = 24
  const isStructured = ['hard_easy','hard_harder_easy','ramp_up','ramp_down'].includes(block.type)

  return (
    <div className="rounded-xl overflow-hidden"
      style={{ border: 'var(--border)', backgroundColor: 'var(--color-white)' }}>

      {/* Header row */}
      <div className="flex items-center gap-2.5 px-3 py-2" style={{ borderBottom: isStructured ? '0.5px solid rgb(var(--rgb-ink) / 0.06)' : 'none', backgroundColor: isStructured ? 'rgb(var(--rgb-ink) / 0.02)' : 'transparent' }}>
        <div style={{ display: 'flex', height: MH + 'px', gap: '1.5px', alignItems: 'flex-end', flexShrink: 0 }}>
          {shape.map((s, si) => (
            <div key={si} style={{
              width: Math.max((s.dur / tot) * 36, 2) + 'px',
              height: Math.max(s.v * MH, 2) + 'px',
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
              <div className="flex items-center gap-1.5">
                <p className="text-[10px]" style={{ color: 'var(--color-text-muted)' }}>% FTP</p>
                <Stepper
                  val={block.ftpPct ?? 60}
                  suffix="%"
                  onDec={() => onUpdate({ ftpPct: Math.max(10, (block.ftpPct ?? 60) - 5) })}
                  onInc={() => onUpdate({ ftpPct: Math.min(120, (block.ftpPct ?? 60) + 5) })}
                  minW="w-10"
                />
                {ftp > 0 && (
                  <span className="data-value text-[10px]" style={{ color: 'var(--color-text-muted)' }}>
                    {Math.round((block.ftpPct ?? 60) / 100 * ftp)}w
                  </span>
                )}
              </div>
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
              <div className="flex items-center gap-1.5">
                <p className="text-[10px]" style={{ color: 'var(--color-text-muted)' }}>Work % FTP</p>
                <Stepper val={block.workFtpPct ?? 95} suffix="%"
                  onDec={() => onUpdate({ workFtpPct: Math.max(50, (block.workFtpPct ?? 95) - 5) })}
                  onInc={() => onUpdate({ workFtpPct: Math.min(150, (block.workFtpPct ?? 95) + 5) })}
                  minW="w-10" />
                {ftp > 0 && <span className="data-value text-[10px]" style={{ color: 'var(--color-text-muted)' }}>{Math.round((block.workFtpPct ?? 95) / 100 * ftp)}w</span>}
              </div>
              <div className="flex items-center gap-1.5">
                <p className="text-[10px]" style={{ color: 'var(--color-text-muted)' }}>Rest % FTP</p>
                <Stepper val={block.restFtpPct ?? 55} suffix="%"
                  onDec={() => onUpdate({ restFtpPct: Math.max(10, (block.restFtpPct ?? 55) - 5) })}
                  onInc={() => onUpdate({ restFtpPct: Math.min(100, (block.restFtpPct ?? 55) + 5) })}
                  minW="w-10" />
                {ftp > 0 && <span className="data-value text-[10px]" style={{ color: 'var(--color-text-muted)' }}>{Math.round((block.restFtpPct ?? 55) / 100 * ftp)}w</span>}
              </div>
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
              <div className="flex items-center gap-1.5">
                <p className="text-[10px]" style={{ color: 'var(--color-text-muted)' }}>Hard % FTP</p>
                <Stepper val={block.hardFtpPct ?? 85} suffix="%"
                  onDec={() => onUpdate({ hardFtpPct: Math.max(50, (block.hardFtpPct ?? 85) - 5) })}
                  onInc={() => onUpdate({ hardFtpPct: Math.min(150, (block.hardFtpPct ?? 85) + 5) })}
                  minW="w-10" />
                {ftp > 0 && <span className="data-value text-[10px]" style={{ color: 'var(--color-text-muted)' }}>{Math.round((block.hardFtpPct ?? 85) / 100 * ftp)}w</span>}
              </div>
              <div className="flex items-center gap-1.5">
                <p className="text-[10px]" style={{ color: 'var(--color-text-muted)' }}>Harder % FTP</p>
                <Stepper val={block.harderFtpPct ?? 100} suffix="%"
                  onDec={() => onUpdate({ harderFtpPct: Math.max(50, (block.harderFtpPct ?? 100) - 5) })}
                  onInc={() => onUpdate({ harderFtpPct: Math.min(150, (block.harderFtpPct ?? 100) + 5) })}
                  minW="w-10" />
                {ftp > 0 && <span className="data-value text-[10px]" style={{ color: 'var(--color-text-muted)' }}>{Math.round((block.harderFtpPct ?? 100) / 100 * ftp)}w</span>}
              </div>
              <div className="flex items-center gap-1.5">
                <p className="text-[10px]" style={{ color: 'var(--color-text-muted)' }}>Easy % FTP</p>
                <Stepper val={block.easyFtpPct ?? 50} suffix="%"
                  onDec={() => onUpdate({ easyFtpPct: Math.max(10, (block.easyFtpPct ?? 50) - 5) })}
                  onInc={() => onUpdate({ easyFtpPct: Math.min(100, (block.easyFtpPct ?? 50) + 5) })}
                  minW="w-10" />
                {ftp > 0 && <span className="data-value text-[10px]" style={{ color: 'var(--color-text-muted)' }}>{Math.round((block.easyFtpPct ?? 50) / 100 * ftp)}w</span>}
              </div>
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
              <div className="flex items-center gap-1.5">
                <p className="text-[10px]" style={{ color: 'var(--color-text-muted)' }}>{block.type === 'ramp_up' ? 'Start' : 'Start'} % FTP</p>
                <Stepper
                  val={block.type === 'ramp_up' ? (block.ftpLow ?? 35) : (block.ftpHigh ?? 88)}
                  suffix="%"
                  onDec={() => block.type === 'ramp_up'
                    ? onUpdate({ ftpLow: Math.max(10, (block.ftpLow ?? 35) - 5) })
                    : onUpdate({ ftpHigh: Math.max(40, (block.ftpHigh ?? 88) - 5) })}
                  onInc={() => block.type === 'ramp_up'
                    ? onUpdate({ ftpLow: Math.min(80, (block.ftpLow ?? 35) + 5) })
                    : onUpdate({ ftpHigh: Math.min(150, (block.ftpHigh ?? 88) + 5) })}
                  minW="w-10"
                />
                {ftp > 0 && (
                  <span className="data-value text-[10px]" style={{ color: 'var(--color-text-muted)' }}>
                    {Math.round((block.type === 'ramp_up' ? (block.ftpLow ?? 35) : (block.ftpHigh ?? 88)) / 100 * ftp)}w
                  </span>
                )}
              </div>
              <span className="text-xs mt-0" style={{ color: 'var(--color-text-muted)' }}>→</span>
              <div className="flex items-center gap-1.5">
                <p className="text-[10px]" style={{ color: 'var(--color-text-muted)' }}>End % FTP</p>
                <Stepper
                  val={block.type === 'ramp_up' ? (block.ftpHigh ?? 88) : (block.ftpLow ?? 35)}
                  suffix="%"
                  onDec={() => block.type === 'ramp_up'
                    ? onUpdate({ ftpHigh: Math.max(40, (block.ftpHigh ?? 88) - 5) })
                    : onUpdate({ ftpLow: Math.max(10, (block.ftpLow ?? 35) - 5) })}
                  onInc={() => block.type === 'ramp_up'
                    ? onUpdate({ ftpHigh: Math.min(150, (block.ftpHigh ?? 88) + 5) })
                    : onUpdate({ ftpLow: Math.min(80, (block.ftpLow ?? 35) + 5) })}
                  minW="w-10"
                />
                {ftp > 0 && (
                  <span className="data-value text-[10px]" style={{ color: 'var(--color-text-muted)' }}>
                    {Math.round((block.type === 'ramp_up' ? (block.ftpHigh ?? 88) : (block.ftpLow ?? 35)) / 100 * ftp)}w
                  </span>
                )}
              </div>
            </div>
          </>
        )}
      </div>
    </div>
  )
}
