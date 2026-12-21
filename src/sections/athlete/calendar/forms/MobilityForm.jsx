import { useState } from 'react'
import { X } from 'lucide-react'
import { MOBILITY_NAME, MOBILITY_SUGGESTIONS } from '../checkOff'

const muted = { color: 'var(--color-text-muted)' }
const field = { border: 'var(--border)', backgroundColor: 'var(--color-white)', color: 'var(--color-text)' }
const makeId = () => Date.now() + Math.random()

// A PT and mobility session (CIQ-214): stretching, mobility and physical therapy work, not
// strength. A name, minutes and a list of exercises, each with an amount ('2 × 45 s each side');
// the suggestions add common ones in one tap. Saved as { type: 'mobility', name, duration, exercises }.
export default function MobilityForm({ onSave, onCancel, initial = null }) {
  const [name, setName] = useState(initial?.name ?? MOBILITY_NAME)
  const [duration, setDuration] = useState(initial?.duration ?? 20)
  const [exercises, setExercises] = useState(initial?.exercises ?? [])
  const [notes, setNotes] = useState(initial?.notes ?? '')

  const have = new Set(exercises.map(e => e.name.trim().toLowerCase()))
  const add = (ex = { name: '', amount: '' }) => setExercises(list => [...list, { id: makeId(), ...ex }])
  const update = (id, patch) => setExercises(list => list.map(e => (e.id === id ? { ...e, ...patch } : e)))
  const remove = id => setExercises(list => list.filter(e => e.id !== id))

  const kept = exercises.filter(e => e.name.trim())
  const canSave = kept.length > 0 || notes.trim()

  function save() {
    onSave({
      type: 'mobility',
      name: name.trim() || MOBILITY_NAME,
      duration,
      exercises: kept.map(e => ({ ...e, name: e.name.trim(), amount: (e.amount ?? '').trim() })),
      ...(notes.trim() ? { notes: notes.trim() } : {}),
      ...(initial?.done ? { done: true } : {}),
    })
  }

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between gap-3">
        <input type="text" value={name} onChange={e => setName(e.target.value)} aria-label="Session name"
          className="flex-1 text-sm font-semibold rounded-lg px-3 py-2 outline-none" style={field} placeholder="Session name" />
        <div className="flex items-center gap-1.5 shrink-0">
          <button onClick={() => setDuration(v => Math.max(5, v - 5))} aria-label="5 minutes less"
            className="w-6 h-6 rounded-full flex items-center justify-center text-xs" style={{ backgroundColor: 'rgb(var(--rgb-ink) / 0.07)', ...muted }}>−</button>
          <span className="data-value text-xs font-bold w-10 text-center">{duration}m</span>
          <button onClick={() => setDuration(v => Math.min(120, v + 5))} aria-label="5 minutes more"
            className="w-6 h-6 rounded-full flex items-center justify-center text-xs" style={{ backgroundColor: 'rgb(var(--rgb-ink) / 0.07)', color: 'var(--color-text)' }}>+</button>
        </div>
      </div>

      <div>
        <p className="text-[11px] mb-1.5" style={muted}>Stretching, mobility and physical therapy exercises. Tap to add:</p>
        <div className="flex flex-wrap gap-1.5">
          {MOBILITY_SUGGESTIONS.filter(s => !have.has(s.name.toLowerCase())).map(s => (
            <button key={s.name} onClick={() => add(s)} className="text-[11px] px-2 py-1 rounded"
              style={{ border: 'var(--border)', color: 'var(--color-text)' }}>+ {s.name}</button>
          ))}
        </div>
      </div>

      {exercises.length > 0 && (
        <ul className="space-y-1.5" aria-label="Exercises">
          {exercises.map(e => (
            <li key={e.id} className="flex items-center gap-1.5">
              <input type="text" value={e.name} onChange={ev => update(e.id, { name: ev.target.value })} placeholder="Exercise" aria-label="Exercise"
                className="flex-1 min-w-0 text-xs rounded-lg px-2.5 py-1.5 outline-none" style={field} />
              <input type="text" value={e.amount ?? ''} onChange={ev => update(e.id, { amount: ev.target.value })} placeholder="e.g. 2 × 30 s" aria-label="Amount"
                className="w-32 sm:w-40 text-xs rounded-lg px-2.5 py-1.5 outline-none" style={field} />
              <button onClick={() => remove(e.id)} aria-label={`Remove ${e.name || 'exercise'}`} className="p-1 rounded" style={muted}>
                <X size={14} aria-hidden="true" />
              </button>
            </li>
          ))}
        </ul>
      )}
      <button onClick={() => add()} className="w-full py-2 rounded text-xs font-semibold border-dashed"
        style={{ border: '1px dashed var(--color-faint)', color: 'var(--color-text-muted)' }}>+ Your own exercise</button>

      <textarea value={notes} onChange={e => setNotes(e.target.value)} rows={2} placeholder="Notes (from your physio, what to watch for)" aria-label="Notes"
        className="w-full text-xs rounded-lg px-2.5 py-1.5 outline-none resize-none" style={field} />

      <div className="flex gap-2 pt-1">
        <button onClick={onCancel} className="flex-1 py-2.5 rounded-full text-sm font-medium"
          style={{ backgroundColor: 'rgb(var(--rgb-ink) / 0.05)', ...muted }}>Cancel</button>
        <button onClick={save} disabled={!canSave} className="btn-primary flex-1 py-2.5 rounded-full text-sm font-semibold disabled:opacity-40">
          {initial ? 'Save session' : 'Add session'}
        </button>
      </div>
    </div>
  )
}
