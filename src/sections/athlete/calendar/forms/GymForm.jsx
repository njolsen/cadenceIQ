import { useState } from 'react'
import { tint } from '../../../../lib/colors'

export const GYM_ACCENT = 'var(--color-icon)'

function SetRow({ num, set, onUpdate, onRemove, canRemove }) {
  return (
    <div className="flex items-center gap-2 py-1">
      <span className="data-value text-[10px] w-5 text-right shrink-0" style={{ color: 'var(--color-text-muted)' }}>
        {num}
      </span>
      <div className="flex items-center gap-1 shrink-0">
        <button
          onClick={() => onUpdate({ ...set, reps: Math.max(1, set.reps - 1) })}
          className="w-5 h-5 rounded-full flex items-center justify-center text-xs"
          style={{ backgroundColor: 'rgb(var(--rgb-ink) / 0.07)', color: 'var(--color-text-muted)' }}>−</button>
        <span className="data-value text-xs font-bold w-5 text-center">{set.reps}</span>
        <button
          onClick={() => onUpdate({ ...set, reps: Math.min(50, set.reps + 1) })}
          className="w-5 h-5 rounded-full flex items-center justify-center text-xs"
          style={{ backgroundColor: 'rgb(var(--rgb-ink) / 0.07)', color: 'var(--color-text)' }}>+</button>
        <span className="text-[10px] ml-0.5 shrink-0" style={{ color: 'var(--color-text-muted)' }}>reps</span>
      </div>
      <input
        type="text"
        inputMode="decimal"
        placeholder="— lbs"
        value={set.weight}
        onChange={e => onUpdate({ ...set, weight: e.target.value })}
        className="data-value text-xs rounded-lg px-2 py-1 outline-none flex-1 min-w-0 text-right"
        style={{ border: 'var(--border)', backgroundColor: 'var(--color-white)', color: 'var(--color-text)' }}
      />
      <button
        onClick={onRemove}
        className="w-5 h-5 rounded-full flex items-center justify-center text-xs shrink-0 transition-opacity"
        style={{
          backgroundColor: canRemove ? 'rgb(var(--rgb-bad) / 0.08)' : 'transparent',
          color: canRemove ? 'var(--color-bad-text)' : 'transparent',
          cursor: canRemove ? 'pointer' : 'default',
        }}
        disabled={!canRemove}
      >×</button>
    </div>
  )
}

function ExerciseBlock({ exercise, onUpdate }) {
  function updateSet(setId, updated) {
    onUpdate({ ...exercise, sets: exercise.sets.map(s => s.id !== setId ? s : updated) })
  }
  function removeSet(setId) {
    const sets = exercise.sets.filter(s => s.id !== setId)
    if (sets.length === 0) return
    onUpdate({ ...exercise, sets })
  }
  function addSet() {
    const last = exercise.sets[exercise.sets.length - 1]
    onUpdate({ ...exercise, sets: [...exercise.sets, { id: Date.now() + Math.random(), reps: last?.reps ?? 8, weight: last?.weight ?? '' }] })
  }
  return (
    <div className="space-y-0.5">
      <input
        type="text"
        placeholder="Exercise name"
        value={exercise.name}
        onChange={e => onUpdate({ ...exercise, name: e.target.value })}
        className="w-full text-xs font-semibold rounded-lg px-2.5 py-1.5 outline-none"
        style={{ border: 'var(--border)', backgroundColor: 'var(--color-white)', color: 'var(--color-text)' }}
      />
      <div className="pl-1">
        {exercise.sets.map((s, i) => (
          <SetRow
            key={s.id}
            num={i + 1}
            set={s}
            onUpdate={updated => updateSet(s.id, updated)}
            onRemove={() => removeSet(s.id)}
            canRemove={exercise.sets.length > 1}
          />
        ))}
        <button
          onClick={addSet}
          className="text-[10px] font-semibold px-2 py-0.5 rounded mt-0.5"
          style={{ color: GYM_ACCENT, backgroundColor: `${tint(GYM_ACCENT, 7)}` }}
        >+ set</button>
      </div>
    </div>
  )
}

export default function GymForm({ onSave, onCancel, initial = null }) {
  const makeId  = () => Date.now() + Math.random()
  const makeSet = (prev = null) => ({ id: makeId(), reps: prev?.reps ?? 8, weight: prev?.weight ?? '' })
  const makeExercise = (name = '') => ({ id: makeId(), name, sets: [makeSet()] })

  const [sessionName, setSessionName] = useState(initial?.name ?? 'Gym / Strength')
  const [duration, setDuration]       = useState(initial?.duration ?? 60)
  const [blocks, setBlocks]           = useState(initial?.blocks ?? [])

  function addSingleBlock() {
    setBlocks(b => [...b, { id: makeId(), type: 'single', exercise: makeExercise() }])
  }
  function addSupersetBlock() {
    setBlocks(b => [...b, { id: makeId(), type: 'superset', exercises: [makeExercise(), makeExercise()] }])
  }
  function removeBlock(blockId) {
    setBlocks(b => b.filter(x => x.id !== blockId))
  }
  function updateSingleExercise(blockId, updated) {
    setBlocks(b => b.map(x => x.id !== blockId ? x : { ...x, exercise: updated }))
  }
  function updateSupersetExercise(blockId, exId, updated) {
    setBlocks(b => b.map(x => {
      if (x.id !== blockId) return x
      return { ...x, exercises: x.exercises.map(e => e.id !== exId ? e : updated) }
    }))
  }
  function addExerciseToSuperset(blockId) {
    setBlocks(b => b.map(x => {
      if (x.id !== blockId) return x
      return { ...x, exercises: [...x.exercises, makeExercise()] }
    }))
  }
  function removeExerciseFromSuperset(blockId, exId) {
    setBlocks(b => b.map(x => {
      if (x.id !== blockId) return x
      const exercises = x.exercises.filter(e => e.id !== exId)
      return { ...x, exercises: exercises.length ? exercises : [makeExercise()] }
    }))
  }

  const canSave = blocks.length > 0

  return (
    <div className="space-y-4">
      {/* Header row */}
      <div className="flex items-center justify-between gap-3">
        <input
          type="text"
          value={sessionName}
          onChange={e => setSessionName(e.target.value)}
          className="flex-1 text-sm font-semibold rounded-lg px-3 py-2 outline-none"
          style={{ border: 'var(--border)', backgroundColor: 'rgb(var(--rgb-ink) / 0.03)', color: 'var(--color-text)' }}
          placeholder="Session name"
        />
        <div className="flex items-center gap-1.5 shrink-0">
          <button onClick={() => setDuration(v => Math.max(15, v - 15))}
            className="w-6 h-6 rounded-full flex items-center justify-center text-xs"
            style={{ backgroundColor: 'rgb(var(--rgb-ink) / 0.07)', color: 'var(--color-text-muted)' }}>−</button>
          <span className="data-value text-xs font-bold w-10 text-center">{duration}m</span>
          <button onClick={() => setDuration(v => Math.min(180, v + 15))}
            className="w-6 h-6 rounded-full flex items-center justify-center text-xs"
            style={{ backgroundColor: 'rgb(var(--rgb-ink) / 0.07)', color: 'var(--color-text)' }}>+</button>
        </div>
      </div>

      {/* Workout blocks */}
      {blocks.length > 0 && (
        <div className="space-y-3">
          {blocks.map((block, bi) => (
            <div key={block.id} className="rounded-xl p-3 space-y-2.5"
              style={{ border: `1px solid ${tint(GYM_ACCENT, 19)}`, backgroundColor: `${tint(GYM_ACCENT, 2)}` }}>
              {/* Block header */}
              <div className="flex items-center justify-between">
                <span className="text-[10px] font-bold uppercase tracking-widest" style={{ color: GYM_ACCENT }}>
                  {block.type === 'single' ? `Block ${bi + 1} · Single Set` : `Block ${bi + 1} · Superset`}
                </span>
                <button onClick={() => removeBlock(block.id)}
                  className="text-[10px] px-1.5 py-0.5 rounded"
                  style={{ color: 'var(--color-bad-text)', backgroundColor: 'rgb(var(--rgb-bad) / 0.08)' }}>Remove</button>
              </div>

              {block.type === 'single' && (
                <ExerciseBlock
                  exercise={block.exercise}
                  onUpdate={updated => updateSingleExercise(block.id, updated)}
                />
              )}

              {block.type === 'superset' && (
                <div className="space-y-3">
                  {block.exercises.map((ex, ei) => (
                    <div key={ex.id}>
                      {block.exercises.length > 1 && (
                        <div className="flex items-center justify-between mb-1">
                          <span className="text-[10px] uppercase tracking-wider font-semibold"
                            style={{ color: 'var(--color-text-muted)' }}>Exercise {ei + 1}</span>
                          <button onClick={() => removeExerciseFromSuperset(block.id, ex.id)}
                            className="text-[10px] px-1 py-0.5 rounded"
                            style={{ color: 'var(--color-text-muted)' }}>✕</button>
                        </div>
                      )}
                      <ExerciseBlock
                        exercise={ex}
                        onUpdate={updated => updateSupersetExercise(block.id, ex.id, updated)}
                      />
                      {ei < block.exercises.length - 1 && (
                        <div className="mt-2.5 mb-1 flex items-center gap-2">
                          <div className="flex-1 h-px" style={{ backgroundColor: `${tint(GYM_ACCENT, 15)}` }} />
                          <span className="text-[9px] font-bold uppercase tracking-widest" style={{ color: `${tint(GYM_ACCENT, 50)}` }}>then</span>
                          <div className="flex-1 h-px" style={{ backgroundColor: `${tint(GYM_ACCENT, 15)}` }} />
                        </div>
                      )}
                    </div>
                  ))}
                  <button onClick={() => addExerciseToSuperset(block.id)}
                    className="text-[10px] font-semibold px-2.5 py-1 rounded-full"
                    style={{ color: GYM_ACCENT, backgroundColor: `${tint(GYM_ACCENT, 7)}` }}>
                    + Add exercise
                  </button>
                </div>
              )}
            </div>
          ))}
        </div>
      )}

      {/* Add block buttons */}
      <div className="flex gap-2">
        <button onClick={addSingleBlock}
          className="flex-1 py-2 rounded-xl text-xs font-semibold border-2 border-dashed transition-colors"
          style={{ borderColor: `${tint(GYM_ACCENT, 25)}`, color: GYM_ACCENT, backgroundColor: `${tint(GYM_ACCENT, 2)}` }}>
          + Single Set
        </button>
        <button onClick={addSupersetBlock}
          className="flex-1 py-2 rounded-xl text-xs font-semibold border-2 border-dashed transition-colors"
          style={{ borderColor: `${tint(GYM_ACCENT, 25)}`, color: GYM_ACCENT, backgroundColor: `${tint(GYM_ACCENT, 2)}` }}>
          + Superset
        </button>
      </div>

      {/* Actions */}
      <div className="flex gap-2 pt-1">
        <button onClick={onCancel}
          className="flex-1 py-2.5 rounded-full text-sm font-medium"
          style={{ backgroundColor: 'rgb(var(--rgb-ink) / 0.05)', color: 'var(--color-text-muted)' }}>Cancel</button>
        <button
          onClick={() => onSave({ type: 'gym', name: sessionName.trim() || 'Gym / Strength', duration, blocks })}
          disabled={!canSave}
          className="flex-1 py-2.5 rounded-full text-sm font-semibold transition-opacity"
          style={{ backgroundColor: GYM_ACCENT, color: 'var(--color-white)', opacity: canSave ? 1 : 0.4 }}>
          {initial ? 'Save session' : 'Add session'}
        </button>
      </div>
    </div>
  )
}
