import { useState } from 'react'
import { toDec, toLabel } from './dayTime'
import { BLOCK_DEFAULTS } from './readiness'
import TimeInput from './TimeInput'
import { tint } from '../../../lib/colors'

const BLOCK_COLOR = { work: 'var(--color-blue)', school: 'var(--color-blue)', social: 'var(--color-faint)', family: 'var(--color-faint)', other: 'var(--color-faint)' } // categories: blue and grey (CIQ-52)
const BLOCK_LABEL = { work: 'Work', school: 'School', social: 'Social', family: 'Family', other: 'Other' }
const TAG_OPTIONS = ['work', 'school', 'social', 'family', 'other']

// Step 2 of the day: preset chips, the calendar's plan items, and the athlete's schedule
// blocks with add / edit / remove. onChange gets the whole new list of blocks.
export default function ScheduleBlocks({ blocks, bed, planEvents, readOnly, onChange }) {
  const [addForm,      setAddForm]      = useState({ ...BLOCK_DEFAULTS })
  const [showAddForm,  setShowAddForm]  = useState(false)
  const [editingId,    setEditingId]    = useState(null)
  const [editForm,     setEditForm]     = useState({})

  return (
    <>
      {/* Prompt + preset chips */}
      {!readOnly && (() => {
        const decToHHMM = dec => {
          const h = Math.floor(dec), m = Math.round((dec - h) * 60)
          return `${String(h).padStart(2,'0')}:${String(m).padStart(2,'0')}`
        }
        const workBlock  = blocks.find(b => b.type === 'work')
        const workStart  = workBlock?.start ?? '09:00'
        const preWorkDec = Math.max(0, toDec(workStart) - 2)
        const windDownDec = bed ? Math.max(0, toDec(bed) - 2) : null

        const PRESETS = [
          {
            key: 'work',
            label: 'Work',
            sub: '9am – 5pm',
            block: { type: 'work', label: 'Work', start: '09:00', end: '17:00' },
          },
          windDownDec != null && {
            key: 'winddown',
            label: 'Wind Down',
            sub: `${toLabel(windDownDec)} – ${toLabel(toDec(bed))}`,
            block: { type: 'other', label: 'Wind Down', start: decToHHMM(windDownDec), end: bed },
          },
          {
            key: 'prework',
            label: 'Pre-Work',
            sub: `${toLabel(preWorkDec)} – ${toLabel(toDec(workStart))}`,
            block: { type: 'other', label: 'Pre-Work', start: decToHHMM(preWorkDec), end: workStart },
          },
        ].filter(Boolean)

        const visible = PRESETS.filter(p => !blocks.some(b => b.label === p.block.label))
        return (
          <div className="space-y-2">
            <p className="text-xs" style={{ color: 'var(--color-text-muted)' }}>
              Add scheduled items of your day
            </p>
            {visible.length > 0 && (
              <div className="flex flex-wrap gap-1.5">
                {visible.map(p => (
                  <button
                    key={p.key}
                    onClick={() => { setAddForm({ ...p.block }); setShowAddForm(true) }}
                    className="flex items-center gap-2 px-3 py-1.5 rounded-full text-[11px] font-medium transition-colors hover:opacity-80"
                    style={{
                      backgroundColor: BLOCK_COLOR[p.block.type] ? `${tint(BLOCK_COLOR[p.block.type], 9)}` : 'rgb(var(--rgb-ink) / 0.06)',
                      border: `0.5px solid ${tint(BLOCK_COLOR[p.block.type] ?? 'rgb(var(--rgb-ink) / 0.15)', 25)}`,
                      color: 'var(--color-text)',
                    }}
                  >
                    <span className="w-1.5 h-1.5 rounded-full shrink-0" style={{ backgroundColor: BLOCK_COLOR[p.block.type] ?? 'var(--color-faint)' }} />
                    <span>{p.label}</span>
                    <span style={{ color: 'var(--color-text-muted)', fontWeight: 400 }}>{p.sub}</span>
                  </button>
                ))}
              </div>
            )}
          </div>
        )
      })()}

      {/* Plan events from calendar — rendered as all-day items alongside committed blocks */}
      {planEvents.map(e => (
        <div key={e.id}
          className="flex items-center gap-2.5 px-3 py-2 rounded-xl"
          style={{ border: '0.5px solid rgb(var(--rgb-faint) / 0.28)', backgroundColor: 'rgb(var(--rgb-faint) / 0.06)' }}>
          <span className="w-2 h-2 rounded-sm shrink-0" style={{ backgroundColor: 'var(--color-faint)' }} />
          <div className="flex-1 min-w-0">
            <div className="flex items-center gap-1.5 flex-wrap">
              <p className="text-xs font-semibold">{e.name}</p>
              <span className="text-[9px] font-semibold px-1.5 py-0.5 rounded-full shrink-0"
                style={{ backgroundColor: 'rgb(var(--rgb-faint) / 0.15)', color: 'var(--color-text-muted)', letterSpacing: '0.02em' }}>
                From calendar
              </span>
            </div>
            <p className="data-value text-[10px]" style={{ color: 'var(--color-text-muted)' }}>All day</p>
          </div>
        </div>
      ))}

      {/* Committed items */}
      {blocks.map(b => {
        const dur = Math.max(0, toDec(b.end) - toDec(b.start))
        const isEditing = editingId === b.id

        if (isEditing) {
          return (
            <div key={b.id} className="rounded-xl px-3 py-2.5 space-y-2"
              style={{ border: '0.5px solid rgb(var(--rgb-blue) / 0.40)', backgroundColor: 'rgb(var(--rgb-blue) / 0.04)' }}>
              <div className="flex flex-wrap gap-1.5">
                {TAG_OPTIONS.map(t => {
                  const active = editForm.type === t
                  return (
                    <button key={t}
                      onClick={() => setEditForm(f => ({ ...f, type: t }))}
                      className="px-2.5 py-0.5 rounded-full text-[11px] capitalize transition-colors"
                      style={active
                        ? { backgroundColor: 'var(--color-navy)', color: 'var(--color-white)', fontWeight: 600 }
                        : { backgroundColor: 'rgb(var(--rgb-ink) / 0.06)', color: 'var(--color-text-muted)' }
                      }
                    >{BLOCK_LABEL[t]}</button>
                  )
                })}
              </div>
              <input
                value={editForm.label || ''}
                onChange={e => setEditForm(f => ({ ...f, label: e.target.value }))}
                placeholder={`Name (e.g. "${BLOCK_LABEL[editForm.type]}")`}
                className="w-full text-xs rounded-lg px-2.5 py-1.5 outline-none"
                style={{ border: 'var(--border)', backgroundColor: 'var(--color-white)', color: 'var(--color-text)' }}
              />
              <div className="flex items-center gap-2">
                <span className="text-[10px] shrink-0" style={{ color: 'var(--color-text-muted)' }}>Start</span>
                <TimeInput value={editForm.start} onChange={v => setEditForm(f => ({ ...f, start: v }))} />
                <span className="text-[10px] shrink-0" style={{ color: 'var(--color-text-muted)' }}>End</span>
                <TimeInput value={editForm.end} onChange={v => setEditForm(f => ({ ...f, end: v }))} />
                <div className="ml-auto flex items-center gap-1.5">
                  <button
                    onClick={() => setEditingId(null)}
                    className="px-2.5 py-1 rounded-lg text-[11px] shrink-0"
                    style={{ color: 'var(--color-text-muted)', backgroundColor: 'rgb(var(--rgb-ink) / 0.06)' }}
                  >Cancel</button>
                  <button
                    onClick={() => {
                      onChange(blocks.map(x => x.id !== b.id ? x : {
                        ...x, ...editForm,
                        label: editForm.label?.trim() || BLOCK_LABEL[editForm.type],
                      }))
                      setEditingId(null)
                    }}
                    className="px-3 py-1 rounded-lg text-[11px] font-semibold shrink-0 hover:opacity-90 transition-opacity"
                    style={{ backgroundColor: 'var(--color-blue-text)', color: 'var(--color-white)' }}
                  >Save</button>
                </div>
              </div>
            </div>
          )
        }

        return (
          <div key={b.id}
            className={`flex items-center gap-2.5 px-3 py-2 rounded-xl group ${readOnly ? '' : 'cursor-pointer'}`}
            style={{ border: 'var(--border)', backgroundColor: 'rgb(var(--rgb-ink) / 0.07)' }}
            onClick={readOnly ? undefined : () => { setEditingId(b.id); setEditForm({ type: b.type, label: b.label, start: b.start, end: b.end }) }}>
            <span className="w-2 h-2 rounded-sm shrink-0" style={{ backgroundColor: BLOCK_COLOR[b.type] ?? 'var(--color-faint)' }} />
            <div className="flex-1 min-w-0">
              <div className="flex items-center gap-1.5 flex-wrap">
                <p className="text-xs font-semibold">{b.label}</p>
                {b.source === 'google' && (
                  <span className="text-[9px] font-semibold px-1.5 py-0.5 rounded-full shrink-0"
                    title={b.edited ? 'Edited here, so the calendar no longer updates it' : 'Kept in step with your calendar until you edit it'}
                    style={{ backgroundColor: 'rgb(var(--rgb-blue) / 0.10)', color: 'var(--color-blue-text)', letterSpacing: '0.02em' }}>
                    Google Calendar{b.edited ? ' · edited' : ''}
                  </span>
                )}
              </div>
              <p className="data-value text-[10px]" style={{ color: 'var(--color-text-muted)' }}>
                {toLabel(toDec(b.start))} – {toLabel(toDec(b.end))} · {dur.toFixed(1)}h
              </p>
            </div>
            {!readOnly && <>
              <span className="text-[10px] opacity-0 group-hover:opacity-100 transition-opacity mr-1"
                style={{ color: 'var(--color-text-muted)' }}>Edit</span>
              <button
                onClick={e => { e.stopPropagation(); onChange(blocks.filter(x => x.id !== b.id)) }}
                className="text-sm leading-none shrink-0 hover:opacity-50 transition-opacity"
                style={{ color: 'var(--color-text-muted)' }}
              >×</button>
            </>}
          </div>
        )
      })}

      {readOnly && blocks.length === 0 && (
        <p className="text-xs" style={{ color: 'var(--color-text-muted)' }}>No schedule saved for this day.</p>
      )}

      {/* Add form — collapsed by default */}
      {readOnly ? null : !showAddForm ? (
        <button
          className="px-2.5 py-1 rounded-lg text-[11px] font-semibold"
          style={{ backgroundColor: 'var(--color-navy)', color: 'var(--color-white)' }}
          onClick={() => { setAddForm({ ...BLOCK_DEFAULTS, type: '' }); setShowAddForm(true) }}
        >+ Add custom</button>
      ) : (
        <div className="rounded-xl px-3 py-2.5 space-y-2"
          style={{ border: '0.5px dashed rgb(var(--rgb-ink) / 0.18)', backgroundColor: 'rgb(var(--rgb-ink) / 0.02)' }}>
          {/* Name first */}
          <input
            autoFocus
            value={addForm.label}
            onChange={e => setAddForm(f => ({ ...f, label: e.target.value }))}
            placeholder={`Name (e.g. "${BLOCK_LABEL[addForm.type] ?? 'Work'}")`}
            className="w-full text-xs rounded-lg px-2.5 py-1.5 outline-none"
            style={{ border: 'var(--border)', backgroundColor: 'var(--color-white)', color: 'var(--color-text)' }}
          />
          {/* Tags below */}
          <div className="flex flex-wrap items-center gap-1.5">
            <span className="text-[10px] font-medium shrink-0" style={{ color: 'var(--color-text-muted)' }}>Tag:</span>
            {TAG_OPTIONS.map(t => {
              const active = addForm.type === t
              return (
                <button key={t}
                  onClick={() => setAddForm(f => ({ ...f, type: t }))}
                  className="px-2.5 py-0.5 rounded-full text-[11px] capitalize transition-colors"
                  style={active
                    ? { backgroundColor: 'var(--color-navy)', color: 'var(--color-white)', fontWeight: 600 }
                    : { backgroundColor: 'rgb(var(--rgb-ink) / 0.06)', color: 'var(--color-text-muted)' }
                  }
                >{BLOCK_LABEL[t]}</button>
              )
            })}
          </div>
          {/* Time + actions */}
          <div className="flex items-center gap-2">
            <span className="text-[10px] shrink-0" style={{ color: 'var(--color-text-muted)' }}>Start</span>
            <TimeInput value={addForm.start} onChange={v => setAddForm(f => ({ ...f, start: v }))} />
            <span className="text-[10px] shrink-0" style={{ color: 'var(--color-text-muted)' }}>End</span>
            <TimeInput value={addForm.end} onChange={v => setAddForm(f => ({ ...f, end: v }))} />
            <div className="ml-auto flex items-center gap-1.5">
              <button
                onClick={() => { setAddForm({ ...BLOCK_DEFAULTS, type: '' }); setShowAddForm(false) }}
                className="px-2.5 py-1 rounded-lg text-[11px] shrink-0"
                style={{ color: 'var(--color-text-muted)', backgroundColor: 'rgb(var(--rgb-ink) / 0.06)' }}
              >Cancel</button>
              <button
                onClick={() => {
                  onChange([...blocks, {
                    ...addForm,
                    type: addForm.type || 'other',
                    label: addForm.label.trim() || BLOCK_LABEL[addForm.type] || 'Block',
                    id: Date.now(),
                  }])
                  setAddForm({ ...BLOCK_DEFAULTS, type: '' })
                  setShowAddForm(false)
                }}
                className="px-3 py-1 rounded-lg text-[11px] font-semibold shrink-0 hover:opacity-90 transition-opacity"
                style={{ backgroundColor: 'var(--color-blue-text)', color: 'var(--color-white)' }}
              >Add</button>
            </div>
          </div>
        </div>
      )}

    </>
  )
}
