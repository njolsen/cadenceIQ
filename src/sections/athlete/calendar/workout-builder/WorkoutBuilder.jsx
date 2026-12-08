import { useState } from 'react'
import DurInput from './DurInput'
import { plannedTss } from '../../../../lib/tss'
import { INTERVAL_TYPES, ATHLETE_FTP, zoneColor, fmtDurShort } from './workoutMath'

export default function WorkoutBuilder({ dateStr, existing, onClose, onSave, ftp = ATHLETE_FTP }) {
  const d = new Date(dateStr + 'T00:00:00')
  const dayLabel = d.toLocaleDateString('en-US', { weekday: 'long', month: 'long', day: 'numeric' })

  function fmtMin(min) {
    if (!min) return '0m'
    if (min < 1) return `${Math.round(min * 60)}s`
    const h = Math.floor(min / 60), m = Math.floor(min % 60), s = Math.round((min % 1) * 60)
    if (h > 0) return m > 0 ? `${h}h ${m}m` : `${h}h`
    return s > 0 ? `${m}m ${s}s` : `${m}m`
  }

  // Returns shape segments for a block, using its live interval config
  function getBlockShape(b) {
    const s = b.sets ?? 4, st = b.steps ?? 4
    switch (b.type) {
      case 'hard_easy':
        return Array.from({ length: s }, () => [
          { dur: b.workMin ?? 4, v: (b.workFtpPct ?? 95) / 100 },
          { dur: b.restMin ?? 2, v: (b.restFtpPct ?? 55) / 100 },
        ]).flat()
      case 'hard_harder_easy':
        return Array.from({ length: s }, () => [
          { dur: b.hardMin ?? 3,   v: (b.hardFtpPct ?? 85) / 100 },
          { dur: b.harderMin ?? 2, v: (b.harderFtpPct ?? 100) / 100 },
          { dur: b.easyMin ?? 2,   v: (b.easyFtpPct ?? 50) / 100 },
        ]).flat()
      case 'ramp_up': {
        const lo = (b.ftpLow ?? 35) / 100, hi = (b.ftpHigh ?? 88) / 100
        return Array.from({ length: st }, (_, i) => ({
          dur: b.stepMin ?? 5, v: lo + (i / Math.max(st - 1, 1)) * (hi - lo),
        }))
      }
      case 'ramp_down': {
        const hi = (b.ftpHigh ?? 88) / 100, lo = (b.ftpLow ?? 35) / 100
        return Array.from({ length: st }, (_, i) => ({
          dur: b.stepMin ?? 5, v: hi - (i / Math.max(st - 1, 1)) * (hi - lo),
        }))
      }
      default:
        return [{ dur: b.durationMin ?? 15, v: (b.ftpPct ?? 60) / 100 }]
    }
  }

  // Calculated total minutes for a block
  function calcBlockDuration(b) {
    switch (b.type) {
      case 'hard_easy':        return (b.sets ?? 4) * ((b.workMin ?? 4) + (b.restMin ?? 2))
      case 'hard_harder_easy': return (b.sets ?? 3) * ((b.hardMin ?? 3) + (b.harderMin ?? 2) + (b.easyMin ?? 2))
      case 'ramp_up':
      case 'ramp_down':        return (b.steps ?? 4) * (b.stepMin ?? 5)
      default:                 return b.durationMin ?? 15
    }
  }

  const [name,          setName]          = useState(existing?.name ?? existing?.type ?? '')
  const [blocks,        setBlocks]        = useState(existing?.blocks ?? [])
  // Workout-level intensity
  const [intensityMode]  = useState(existing?.intensityMode ?? 'ftp_pct')
  const [ftpPct]         = useState(existing?.ftpPct ?? 80)
  const [powerLow]       = useState(existing?.powerLow ?? 200)
  const [powerHigh]      = useState(existing?.powerHigh ?? 250)
  const [hrPct]          = useState(existing?.hrPct ?? 75)
  const [hrLow]          = useState(existing?.hrLow ?? 140)
  const [hrHigh]         = useState(existing?.hrHigh ?? 160)

  const totalMin = blocks.reduce((s, b) => s + calcBlockDuration(b), 0)

  function addBlock(typeId) {
    const defaults = {
      warmup:           { durationMin: 15, ftpPct: 60 },
      cooldown:         { durationMin: 10, ftpPct: 50 },
      recovery:         { durationMin: 20, ftpPct: 40 },
      hard:             { durationMin: 10, ftpPct: 105 },
      hard_easy:        { sets: 4, workMin: 4, restMin: 2, workFtpPct: 95, restFtpPct: 55 },
      hard_harder_easy: { sets: 3, hardMin: 3, harderMin: 2, easyMin: 2, hardFtpPct: 85, harderFtpPct: 100, easyFtpPct: 50 },
      ramp_up:          { steps: 4, stepMin: 5, ftpLow: 35, ftpHigh: 88 },
      ramp_down:        { steps: 4, stepMin: 5, ftpHigh: 88, ftpLow: 35 },
    }
    setBlocks(prev => [...prev, { id: Date.now() + Math.random(), type: typeId, ...defaults[typeId] }])
  }

  function updateBlock(id, patch) {
    setBlocks(prev => prev.map(b => b.id === id ? { ...b, ...patch } : b))
  }

  function removeBlock(id) {
    setBlocks(prev => prev.filter(b => b.id !== id))
  }

  // Preview: flatten all blocks into proportional segments
  const allPreviewSegs = blocks.flatMap(b => getBlockShape(b))
  const previewTotal   = allPreviewSegs.reduce((s, x) => s + x.dur, 0)
  // Auto-TSS from the shared formula; each segment's IF is its FTP fraction
  const autoTSS = plannedTss(allPreviewSegs.map(seg => ({ minutes: seg.dur, ftpFraction: seg.v })))
  const PH = 52

  return (
    <div className="rounded-2xl p-5" style={{ border: 'var(--border)', boxShadow: '0 4px 20px rgba(15,31,28,0.10)', backgroundColor: '#FFFFFF' }}>

      {/* Header */}
      <div className="flex items-start justify-between mb-4">
        <div>
          <p className="font-semibold text-base">{existing ? 'Edit workout' : 'Plan workout'}</p>
          <p className="text-xs mt-0.5" style={{ color: 'var(--color-text-muted)' }}>{dayLabel}</p>
        </div>
        <button onClick={onClose}
          className="w-7 h-7 rounded-full flex items-center justify-center text-sm"
          style={{ backgroundColor: 'rgba(15,31,28,0.06)', color: 'var(--color-text-muted)' }}>✕</button>
      </div>

      {/* Prior load note */}
      <div className="rounded-xl px-3 py-2.5 mb-5 flex items-start gap-2"
        style={{ backgroundColor: 'rgba(245,166,35,0.06)', border: '0.5px solid rgba(245,166,35,0.2)' }}>
        <span className="text-xs mt-0.5">⚡</span>
        <p className="text-xs leading-relaxed" style={{ color: 'var(--color-text-muted)' }}>
          <span className="font-medium" style={{ color: '#B87000' }}>Prior day load moderate.</span>
          {' '}Yesterday's 10.5h of commitments may reduce adaptability — consider keeping intensity at the lower end of the target range.
        </p>
      </div>

      <div className="space-y-5">

        {/* Workout name */}
        <div>
          <p className="section-title mb-2">Workout name</p>
          <input
            className="w-full rounded-xl px-3 py-2.5 text-sm outline-none"
            style={{ border: 'var(--border)', backgroundColor: 'rgba(15,31,28,0.03)' }}
            placeholder="e.g. Tuesday intervals, Pre-race activation"
            value={name}
            onChange={e => setName(e.target.value)}
          />
        </div>


        {/* Interval palette — click to add */}
        <div>
          <p className="section-title mb-2">Add interval blocks</p>
          <div className="flex flex-wrap gap-1.5">
            {INTERVAL_TYPES.map((it, idx) => (
              <button key={it.id}
                onClick={() => addBlock(it.id)}
                className="flex items-center gap-1.5 px-3 py-1.5 rounded-full text-xs font-medium transition-all"
                style={{
                  backgroundColor: 'rgba(15,31,28,0.05)',
                  border: 'var(--border)',
                  color: 'var(--color-text)',
                  cursor: 'pointer',
                }}
                title={it.desc}>
                <span style={{ color: 'var(--color-accent)', fontSize: 9, fontWeight: 700 }}>{idx + 1}</span>
                {it.label}
              </button>
            ))}
          </div>
        </div>

        {/* Timeline */}
        <div>
          <div className="flex items-center justify-between mb-2">
            <p className="section-title">Workout timeline</p>
            {blocks.length > 0 && (
              <span className="data-value text-xs font-bold" style={{ color: 'var(--color-accent)' }}>
                {fmtMin(totalMin)} total
              </span>
            )}
          </div>

          {blocks.length === 0 ? (
            <div className="rounded-xl flex flex-col items-center justify-center gap-1.5 py-8"
              style={{ border: '1.5px dashed rgba(15,31,28,0.15)', backgroundColor: 'rgba(15,31,28,0.02)' }}>
              <p className="text-sm font-medium" style={{ color: 'var(--color-text-muted)' }}>No blocks yet</p>
              <p className="text-[11px]" style={{ color: 'var(--color-text-muted)' }}>Click an interval block above to add it</p>
            </div>
          ) : (
            <div className="space-y-1.5">
              {blocks.map((block) => {
                const it    = INTERVAL_TYPES.find(t => t.id === block.type)
                const shape = getBlockShape(block)
                const tot   = shape.reduce((s, x) => s + x.dur, 0)
                const dur   = calcBlockDuration(block)
                const MH    = 24
                const isStructured = ['hard_easy','hard_harder_easy','ramp_up','ramp_down'].includes(block.type)

                function Stepper({ val, onDec, onInc, suffix = 'm', minW = 'w-8', isDur = false }) {
                  return (
                    <div className="flex items-center gap-0.5">
                      <button onClick={onDec} className="w-5 h-5 rounded-full flex items-center justify-center"
                        style={{ backgroundColor: 'rgba(15,31,28,0.06)', color: 'var(--color-text-muted)', fontSize: 12 }}>−</button>
                      <span className={`data-value text-xs font-semibold ${minW} text-center`}>{isDur ? fmtDurShort(val) : `${val}${suffix}`}</span>
                      <button onClick={onInc} className="w-5 h-5 rounded-full flex items-center justify-center"
                        style={{ backgroundColor: 'rgba(15,31,28,0.06)', color: 'var(--color-text)', fontSize: 12 }}>+</button>
                    </div>
                  )
                }

                return (
                  <div key={block.id} className="rounded-xl overflow-hidden"
                    style={{ border: 'var(--border)', backgroundColor: '#FFFFFF' }}>

                    {/* Header row */}
                    <div className="flex items-center gap-2.5 px-3 py-2" style={{ borderBottom: isStructured ? '0.5px solid rgba(15,31,28,0.06)' : 'none', backgroundColor: isStructured ? 'rgba(15,31,28,0.02)' : 'transparent' }}>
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
                      <span className="data-value text-xs font-semibold px-2 py-0.5 rounded-full flex-shrink-0"
                        style={{ backgroundColor: 'rgba(0,200,150,0.08)', color: '#00A87E' }}>
                        {fmtMin(dur)}
                      </span>
                      <button onClick={() => removeBlock(block.id)}
                        className="w-5 h-5 rounded-full flex items-center justify-center text-[10px] ml-0.5 flex-shrink-0"
                        style={{ backgroundColor: 'rgba(15,31,28,0.06)', color: 'var(--color-text-muted)' }}>✕</button>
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
                                onChange={v => updateBlock(block.id, { durationMin: v })}
                                minVal={0.25}
                                maxVal={180}
                              />
                            </div>
                            <div className="flex items-center gap-1.5">
                              <p className="text-[10px]" style={{ color: 'var(--color-text-muted)' }}>% FTP</p>
                              <Stepper
                                val={block.ftpPct ?? 60}
                                suffix="%"
                                onDec={() => updateBlock(block.id, { ftpPct: Math.max(10, (block.ftpPct ?? 60) - 5) })}
                                onInc={() => updateBlock(block.id, { ftpPct: Math.min(120, (block.ftpPct ?? 60) + 5) })}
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
                                onDec={() => updateBlock(block.id, { sets: Math.max(1, (block.sets ?? 4) - 1) })}
                                onInc={() => updateBlock(block.id, { sets: Math.min(20, (block.sets ?? 4) + 1) })} />
                            </div>
                            <span className="text-xs mt-4" style={{ color: 'var(--color-text-muted)' }}>×</span>
                            <div>
                              <p className="text-[10px] mb-1" style={{ color: 'var(--color-text-muted)' }}>Work</p>
                              <DurInput val={block.workMin ?? 4}
                                onChange={v => updateBlock(block.id, { workMin: v })} />
                            </div>
                            <div>
                              <p className="text-[10px] mb-1" style={{ color: 'var(--color-text-muted)' }}>Rest</p>
                              <DurInput val={block.restMin ?? 2}
                                onChange={v => updateBlock(block.id, { restMin: v })} />
                            </div>
                            <p className="text-[10px] mt-4 data-value" style={{ color: 'var(--color-text-muted)' }}>
                              = {fmtMin(dur)} total
                            </p>
                          </div>
                          <div className="flex items-center gap-4 flex-wrap pt-1" style={{ borderTop: '0.5px solid rgba(15,31,28,0.06)' }}>
                            <div className="flex items-center gap-1.5">
                              <p className="text-[10px]" style={{ color: 'var(--color-text-muted)' }}>Work % FTP</p>
                              <Stepper val={block.workFtpPct ?? 95} suffix="%"
                                onDec={() => updateBlock(block.id, { workFtpPct: Math.max(50, (block.workFtpPct ?? 95) - 5) })}
                                onInc={() => updateBlock(block.id, { workFtpPct: Math.min(150, (block.workFtpPct ?? 95) + 5) })}
                                minW="w-10" />
                              {ftp > 0 && <span className="data-value text-[10px]" style={{ color: 'var(--color-text-muted)' }}>{Math.round((block.workFtpPct ?? 95) / 100 * ftp)}w</span>}
                            </div>
                            <div className="flex items-center gap-1.5">
                              <p className="text-[10px]" style={{ color: 'var(--color-text-muted)' }}>Rest % FTP</p>
                              <Stepper val={block.restFtpPct ?? 55} suffix="%"
                                onDec={() => updateBlock(block.id, { restFtpPct: Math.max(10, (block.restFtpPct ?? 55) - 5) })}
                                onInc={() => updateBlock(block.id, { restFtpPct: Math.min(100, (block.restFtpPct ?? 55) + 5) })}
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
                                onDec={() => updateBlock(block.id, { sets: Math.max(1, (block.sets ?? 3) - 1) })}
                                onInc={() => updateBlock(block.id, { sets: Math.min(10, (block.sets ?? 3) + 1) })} />
                            </div>
                            <span className="text-xs mt-4" style={{ color: 'var(--color-text-muted)' }}>×</span>
                            <div>
                              <p className="text-[10px] mb-1" style={{ color: 'var(--color-text-muted)' }}>Hard</p>
                              <DurInput val={block.hardMin ?? 3}
                                onChange={v => updateBlock(block.id, { hardMin: v })} />
                            </div>
                            <div>
                              <p className="text-[10px] mb-1" style={{ color: 'var(--color-text-muted)' }}>Harder</p>
                              <DurInput val={block.harderMin ?? 2}
                                onChange={v => updateBlock(block.id, { harderMin: v })} />
                            </div>
                            <div>
                              <p className="text-[10px] mb-1" style={{ color: 'var(--color-text-muted)' }}>Easy</p>
                              <DurInput val={block.easyMin ?? 2}
                                onChange={v => updateBlock(block.id, { easyMin: v })} />
                            </div>
                            <p className="text-[10px] mt-4 data-value" style={{ color: 'var(--color-text-muted)' }}>
                              = {fmtMin(dur)} total
                            </p>
                          </div>
                          <div className="flex items-center gap-4 flex-wrap pt-1" style={{ borderTop: '0.5px solid rgba(15,31,28,0.06)' }}>
                            <div className="flex items-center gap-1.5">
                              <p className="text-[10px]" style={{ color: 'var(--color-text-muted)' }}>Hard % FTP</p>
                              <Stepper val={block.hardFtpPct ?? 85} suffix="%"
                                onDec={() => updateBlock(block.id, { hardFtpPct: Math.max(50, (block.hardFtpPct ?? 85) - 5) })}
                                onInc={() => updateBlock(block.id, { hardFtpPct: Math.min(150, (block.hardFtpPct ?? 85) + 5) })}
                                minW="w-10" />
                              {ftp > 0 && <span className="data-value text-[10px]" style={{ color: 'var(--color-text-muted)' }}>{Math.round((block.hardFtpPct ?? 85) / 100 * ftp)}w</span>}
                            </div>
                            <div className="flex items-center gap-1.5">
                              <p className="text-[10px]" style={{ color: 'var(--color-text-muted)' }}>Harder % FTP</p>
                              <Stepper val={block.harderFtpPct ?? 100} suffix="%"
                                onDec={() => updateBlock(block.id, { harderFtpPct: Math.max(50, (block.harderFtpPct ?? 100) - 5) })}
                                onInc={() => updateBlock(block.id, { harderFtpPct: Math.min(150, (block.harderFtpPct ?? 100) + 5) })}
                                minW="w-10" />
                              {ftp > 0 && <span className="data-value text-[10px]" style={{ color: 'var(--color-text-muted)' }}>{Math.round((block.harderFtpPct ?? 100) / 100 * ftp)}w</span>}
                            </div>
                            <div className="flex items-center gap-1.5">
                              <p className="text-[10px]" style={{ color: 'var(--color-text-muted)' }}>Easy % FTP</p>
                              <Stepper val={block.easyFtpPct ?? 50} suffix="%"
                                onDec={() => updateBlock(block.id, { easyFtpPct: Math.max(10, (block.easyFtpPct ?? 50) - 5) })}
                                onInc={() => updateBlock(block.id, { easyFtpPct: Math.min(100, (block.easyFtpPct ?? 50) + 5) })}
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
                                onDec={() => updateBlock(block.id, { steps: Math.max(2, (block.steps ?? 4) - 1) })}
                                onInc={() => updateBlock(block.id, { steps: Math.min(12, (block.steps ?? 4) + 1) })} />
                            </div>
                            <span className="text-xs mt-4" style={{ color: 'var(--color-text-muted)' }}>×</span>
                            <div>
                              <p className="text-[10px] mb-1" style={{ color: 'var(--color-text-muted)' }}>Per step</p>
                              <DurInput val={block.stepMin ?? 5}
                                onChange={v => updateBlock(block.id, { stepMin: v })} />
                            </div>
                            <p className="text-[10px] mt-4 data-value" style={{ color: 'var(--color-text-muted)' }}>
                              = {fmtMin(dur)} total
                            </p>
                          </div>
                          <div className="flex items-center gap-4 flex-wrap pt-1" style={{ borderTop: '0.5px solid rgba(15,31,28,0.06)' }}>
                            <div className="flex items-center gap-1.5">
                              <p className="text-[10px]" style={{ color: 'var(--color-text-muted)' }}>{block.type === 'ramp_up' ? 'Start' : 'Start'} % FTP</p>
                              <Stepper
                                val={block.type === 'ramp_up' ? (block.ftpLow ?? 35) : (block.ftpHigh ?? 88)}
                                suffix="%"
                                onDec={() => block.type === 'ramp_up'
                                  ? updateBlock(block.id, { ftpLow: Math.max(10, (block.ftpLow ?? 35) - 5) })
                                  : updateBlock(block.id, { ftpHigh: Math.max(40, (block.ftpHigh ?? 88) - 5) })}
                                onInc={() => block.type === 'ramp_up'
                                  ? updateBlock(block.id, { ftpLow: Math.min(80, (block.ftpLow ?? 35) + 5) })
                                  : updateBlock(block.id, { ftpHigh: Math.min(150, (block.ftpHigh ?? 88) + 5) })}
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
                                  ? updateBlock(block.id, { ftpHigh: Math.max(40, (block.ftpHigh ?? 88) - 5) })
                                  : updateBlock(block.id, { ftpLow: Math.max(10, (block.ftpLow ?? 35) - 5) })}
                                onInc={() => block.type === 'ramp_up'
                                  ? updateBlock(block.id, { ftpHigh: Math.min(150, (block.ftpHigh ?? 88) + 5) })
                                  : updateBlock(block.id, { ftpLow: Math.min(80, (block.ftpLow ?? 35) + 5) })}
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
              })}
            </div>
          )}
        </div>

        {/* Workout shape preview */}
        {blocks.length > 0 && (
          <div className="rounded-xl overflow-hidden" style={{ backgroundColor: 'rgba(15,31,28,0.03)', border: 'var(--border)', padding: '10px 12px 8px' }}>
            <div className="flex items-center justify-between mb-2">
              <p className="section-title">Workout shape</p>
              {autoTSS > 0 && (
                <span className="data-value text-[11px] font-semibold px-2 py-0.5 rounded-full"
                  style={{ backgroundColor: 'rgba(0,200,150,0.10)', color: '#00A87E' }}>
                  ~{autoTSS} TSS
                </span>
              )}
            </div>
            <div style={{ display: 'flex', height: PH + 'px', gap: '2px', alignItems: 'flex-end' }}>
              {allPreviewSegs.map((s, i) => (
                <div key={i} style={{
                  flex: s.dur / previewTotal,
                  height: Math.max(s.v * PH, 3) + 'px',
                  backgroundColor: zoneColor(s.v),
                  borderRadius: '2px 2px 0 0',
                  minWidth: '3px',
                }} />
              ))}
            </div>
            <div style={{ height: '1px', backgroundColor: 'rgba(15,31,28,0.10)', margin: '0 0 4px' }} />
            <div className="flex items-center justify-between">
              <span className="data-value text-[9px]" style={{ color: 'var(--color-text-muted)' }}>Start</span>
              <div className="flex items-center gap-2.5">
                {[['#9CA8A4','Z1'],['#4A9EE8','Z2'],['#22C55E','Z3'],['#F5A623','Z4'],['#E85555','Z5+']].map(([c,l]) => (
                  <span key={l} className="flex items-center gap-1 text-[9px]" style={{ color: 'var(--color-text-muted)' }}>
                    <span style={{ width: 6, height: 6, borderRadius: 1, backgroundColor: c, display: 'inline-block' }} />{l}
                  </span>
                ))}
              </div>
              <span className="data-value text-[9px]" style={{ color: 'var(--color-text-muted)' }}>Finish</span>
            </div>
          </div>
        )}

        {/* Actions */}
        <div className="flex gap-2 pt-1">
          <button onClick={onClose}
            className="flex-1 py-2 rounded-full text-sm font-medium"
            style={{ backgroundColor: 'rgba(15,31,28,0.05)', color: 'var(--color-text-muted)' }}>
            Cancel
          </button>
          <button
            className="px-4 py-2 rounded-full text-sm font-medium flex items-center gap-2 opacity-50 cursor-not-allowed"
            style={{ backgroundColor: '#FC6719', color: '#fff' }}
            disabled
            title="Zwift integration coming soon">
            <span className="text-base">⚡</span> Send to Zwift
          </button>
          <button
            onClick={() => { if (onSave) onSave({ name, blocks, intensityMode, ftpPct, powerLow, powerHigh, hrPct, hrLow, hrHigh, totalMin, tss: autoTSS }); else onClose() }}
            className="flex-1 py-2 rounded-full text-sm font-semibold"
            style={{ backgroundColor: 'var(--color-header)', color: 'var(--color-accent)' }}>
            Save workout
          </button>
        </div>

      </div>
    </div>
  )
}
