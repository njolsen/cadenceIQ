import { Fragment, useState } from 'react'
import { createPortal } from 'react-dom'
import BlockCard from './BlockCard'
import { insertBlock, moveBlock } from './blockOrder'
import { useBlockDrag } from './useBlockDrag'
import WorkoutPreview from './WorkoutPreview'
import { plannedTss } from '../../../../lib/tss'
import { INTERVAL_TYPES, blockShape, blockMinutes, fmtMin } from './workoutMath'
import WorkoutExport from './WorkoutExport'

export default function WorkoutBuilder({ dateStr, existing, onClose, onSave, ftp }) {
  const d = new Date(dateStr + 'T00:00:00')
  const dayLabel = d.toLocaleDateString('en-US', { weekday: 'long', month: 'long', day: 'numeric' })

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

  const totalMin = blocks.reduce((s, b) => s + blockMinutes(b), 0)

  function addBlock(typeId, at) {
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
    const block = { id: Date.now() + Math.random(), type: typeId, ...defaults[typeId] }
    setBlocks(prev => insertBlock(prev, at ?? prev.length, block))
  }

  function updateBlock(id, patch) {
    setBlocks(prev => prev.map(b => b.id === id ? { ...b, ...patch } : b))
  }

  function removeBlock(id) {
    setBlocks(prev => prev.filter(b => b.id !== id))
  }

  // Dragged from the palette to a place, or a block dragged to another one (CIQ-244).
  const { listRef, drag, dragProps } = useBlockDrag((what, place) => {
    if (what.type) addBlock(what.type, place)
    else setBlocks(prev => moveBlock(prev, what.id, place))
  })
  const dropLine = at => drag?.place === at && <div className="h-[3px] rounded-full" style={{ backgroundColor: 'var(--color-blue)' }} />

  // Preview: flatten all blocks into proportional segments
  const allPreviewSegs = blocks.flatMap(b => blockShape(b))
  // Auto-TSS from the shared formula; each segment's IF is its FTP fraction
  const autoTSS = plannedTss(allPreviewSegs.map(seg => ({ minutes: seg.dur, ftpFraction: seg.v })))

  return (
    <div className="rounded-2xl p-5" style={{ border: 'var(--border)', boxShadow: '0 4px 20px rgb(var(--rgb-ink) / 0.10)', backgroundColor: 'var(--color-white)' }}>

      {/* Header */}
      <div className="flex items-start justify-between mb-4">
        <div>
          <p className="font-semibold text-base">{existing ? 'Edit workout' : 'Plan workout'}</p>
          <p className="text-xs mt-0.5" style={{ color: 'var(--color-text-muted)' }}>{dayLabel}</p>
        </div>
        <button onClick={onClose}
          className="w-7 h-7 rounded-full flex items-center justify-center text-sm"
          style={{ backgroundColor: 'rgb(var(--rgb-ink) / 0.06)', color: 'var(--color-text-muted)' }}>✕</button>
      </div>

      <div className="space-y-5">

        {/* Workout name */}
        <div>
          <p className="section-title mb-2">Workout name</p>
          <input
            className="w-full rounded-xl px-3 py-2.5 text-sm outline-none"
            style={{ border: 'var(--border)', backgroundColor: 'rgb(var(--rgb-ink) / 0.03)' }}
            placeholder="e.g. Tuesday intervals, Pre-race activation"
            value={name}
            onChange={e => setName(e.target.value)}
          />
        </div>


        {/* Interval palette: click to add at the end, or drag into place */}
        <div>
          <p className="section-title mb-2">Add interval blocks</p>
          <div className="flex flex-wrap gap-1.5">
            {INTERVAL_TYPES.map((it, idx) => (
              <button key={it.id}
                onClick={() => addBlock(it.id)}
                {...dragProps({ type: it.id }, it.label)}
                className="flex items-center gap-1.5 px-3 py-1.5 rounded text-xs font-medium transition-all"
                style={{
                  backgroundColor: 'rgb(var(--rgb-ink) / 0.05)',
                  border: 'var(--border)',
                  color: 'var(--color-text)',
                  cursor: 'grab',
                  touchAction: 'none',
                }}
                title={it.desc}>
                <span style={{ color: 'var(--color-blue-text)', fontSize: 9, fontWeight: 700 }}>{idx + 1}</span>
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
              <span className="data-value text-xs font-bold" style={{ color: 'var(--color-blue-text)' }}>
                {fmtMin(totalMin)} total
              </span>
            )}
          </div>

          <div ref={listRef}>
            {blocks.length === 0 ? (
              <div className="rounded-xl flex flex-col items-center justify-center gap-1.5 py-8"
                style={{ border: `1.5px dashed ${drag?.place != null ? 'var(--color-blue)' : 'rgb(var(--rgb-ink) / 0.15)'}`, backgroundColor: 'rgb(var(--rgb-ink) / 0.02)' }}>
                <p className="text-sm font-medium" style={{ color: 'var(--color-text-muted)' }}>No blocks yet</p>
                <p className="text-[11px]" style={{ color: 'var(--color-text-muted)' }}>Click an interval block above, or drag it here</p>
              </div>
            ) : (
              <div className="space-y-1.5">
                {blocks.map((block, i) => (
                  <Fragment key={block.id}>
                    {dropLine(i)}
                    <BlockCard block={block} ftp={ftp}
                      onUpdate={patch => updateBlock(block.id, patch)} onRemove={() => removeBlock(block.id)}
                      handleProps={dragProps({ id: block.id }, INTERVAL_TYPES.find(t => t.id === block.type)?.label)}
                      onStep={by => setBlocks(prev => moveBlock(prev, block.id, by < 0 ? i - 1 : i + 2))} />
                  </Fragment>
                ))}
                {dropLine(blocks.length)}
              </div>
            )}
          </div>
        </div>

        {/* Workout shape preview */}
        {blocks.length > 0 && <WorkoutPreview segments={allPreviewSegs} tss={autoTSS} />}

        {/* Actions */}
        <div className="flex gap-2 pt-1">
          <button onClick={onClose}
            className="flex-1 py-2 rounded-full text-sm font-medium"
            style={{ backgroundColor: 'rgb(var(--rgb-ink) / 0.05)', color: 'var(--color-text-muted)' }}>
            Cancel
          </button>
          <button
            onClick={() => { if (onSave) onSave({ name, blocks, intensityMode, ftpPct, powerLow, powerHigh, hrPct, hrLow, hrHigh, totalMin, tss: autoTSS }); else onClose() }}
            className="flex-1 py-2 rounded-full text-sm font-semibold"
            style={{ backgroundColor: 'var(--color-blue-text)', color: 'var(--color-white)' }}>
            Save workout
          </button>
        </div>
        <WorkoutExport name={name} blocks={blocks} />
        {drag && createPortal(
          <div className="fixed z-[300] pointer-events-none rounded-lg px-2.5 py-1.5 text-xs font-semibold"
            style={{ left: drag.x + 12, top: drag.y - 38, backgroundColor: 'var(--color-navy)', color: 'var(--color-white)' }}>
            {drag.label}
          </div>,
          document.body,
        )}

      </div>
    </div>
  )
}
