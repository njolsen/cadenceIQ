import { useEffect, useMemo, useRef, useState } from 'react'
import { PHASE_COLORS } from './seasonPlan'
import { planSeason } from './planSeason'

const muted = { color: 'var(--color-text-muted)' }
const fmt = iso => new Date(`${iso}T12:00:00`).toLocaleDateString(undefined, { month: 'short', day: 'numeric' })
const input = 'rounded-lg px-2 py-1 text-sm outline-none data-value placeholder:text-[color:var(--color-text-muted)]'
const inputStyle = { border: 'var(--border)', backgroundColor: 'var(--color-white)' }

// The season's Plan tab while a training plan is active (CIQ-222): the plan is the season's
// plan, so this shows its phases and weeks (planSeason()) and lets the rider change each week's
// TSS target, a draft until Save. The usual-week settings (SeasonPlanTab) come back once the
// plan is removed. plan: plansApi shape; onSave(weeks) → true when saved.
export default function TrainingPlanTab({ plan, races, today, onSave }) {
  const fileTarget = useMemo(() => Object.fromEntries((plan.weeks ?? []).map(w => [w.week, w.tssTarget ?? null])), [plan.weeks])
  const [draft, setDraft] = useState(fileTarget) // { week: tss | null }
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState(null)
  const scrollRef = useRef(null)
  const currentRef = useRef(null)
  useEffect(() => { // open on this week
    const box = scrollRef.current, row = currentRef.current
    if (box && row) box.scrollTop = row.offsetTop - box.offsetTop - box.clientHeight / 2
  }, [])
  const season = useMemo(() => planSeason({ plan, races }), [plan, races])
  const dirty = season.weeks.some(w => (draft[w.planWeek] ?? null) !== (fileTarget[w.planWeek] ?? null))

  function setWeek(n, value) {
    const t = Math.round(Number(value))
    setDraft(d => ({ ...d, [n]: value === '' || !Number.isFinite(t) || t < 0 ? null : Math.min(t, 3000) }))
  }
  async function save() {
    setSaving(true); setError(null)
    const notes = Object.fromEntries((plan.weeks ?? []).map(w => [w.week, w.note ?? null]))
    const weeks = season.weeks.map(w => ({ week: w.planWeek, tssTarget: draft[w.planWeek] ?? null, note: notes[w.planWeek] ?? null }))
    const ok = await onSave(weeks)
    setSaving(false)
    if (!ok) setError('Couldn\'t save the targets. Try again.')
  }

  return (
    <div ref={scrollRef} className="flex-1 min-h-0 overflow-y-auto flex flex-col">
      <div className="px-6 pt-4 pb-3 space-y-1.5 shrink-0" style={{ borderBottom: 'var(--border)' }}>
        <p className="text-sm"><span className="font-semibold">{plan.name}</span>
          <span style={muted}> · {plan.sourceFile ? 'uploaded' : 'built in CadenceIQ'} · {plan.weeksCount} weeks from {fmt(plan.startDate)}</span></p>
        <p className="text-[11px]" style={muted}>
          Your training plan is your season&apos;s plan while it&apos;s on: its phases and weekly targets set the calendar&apos;s blocks and targets.
          Change a week&apos;s target here. Remove the plan (calendar, Training plan) and the season plan from your usual week and A races comes back.
        </p>
      </div>

      <div className="px-6 py-3 space-y-3">
        {season.blocks.map(b => (
          <div key={b.start}>
            <div className="flex items-center gap-2 mb-1">
              <span className="w-2.5 h-2.5 rounded-sm shrink-0" style={{ backgroundColor: PHASE_COLORS[b.phase] }} />
              <span className="text-sm font-semibold">{b.label}</span>
              <span className="text-[11px]" style={muted}>{fmt(b.start)} – {fmt(b.end)} · {b.weeks} wk</span>
              {b.goal && <span className="text-[11px] truncate ml-auto" style={muted}>→ {b.goal.name}</span>}
            </div>
            {season.weeks.filter(w => w.start >= b.start && w.end <= b.end).map(w => {
              const current = w.start <= today && today <= w.end
              const changed = (draft[w.planWeek] ?? null) !== (fileTarget[w.planWeek] ?? null)
              return (
                <div key={w.start} ref={current ? currentRef : null} className="flex items-center gap-2 pl-4 py-0.5 text-[12px] rounded"
                  style={current ? { backgroundColor: 'rgb(var(--rgb-blue) / 0.08)' } : undefined}>
                  <span className="data-value w-14" style={muted}>{fmt(w.start)}</span>
                  <span className="flex-1 truncate" style={muted}>
                    Week {w.planWeek}{current ? ' · this week' : ''}
                    {w.races.length > 0 && <span style={{ color: 'var(--color-pink-text)' }}> · {w.races.map(r => `${r.name} (${r.priority.charAt(0)})`).join(', ')}</span>}
                  </span>
                  {changed && (
                    <button onClick={() => setDraft(d => ({ ...d, [w.planWeek]: fileTarget[w.planWeek] ?? null }))} className="text-[11px]" style={{ color: 'var(--color-blue-text)' }}
                      title={`Back to ${fileTarget[w.planWeek] ?? 'no target'}`}>Reset</button>
                  )}
                  <input type="number" min="0" step="5" value={draft[w.planWeek] ?? ''} placeholder="—"
                    onChange={e => setWeek(w.planWeek, e.target.value)} className={`${input} w-16 text-right text-[12px]`}
                    style={{ ...inputStyle, fontWeight: changed ? 600 : 400 }} aria-label={`Target TSS, plan week ${w.planWeek}`} />
                </div>
              )
            })}
          </div>
        ))}
        <p className="text-[11px]" style={muted}>A blank week has no target: its sessions add up to one.</p>
      </div>

      <div className="px-6 py-4 mt-auto shrink-0 flex flex-col gap-2 sticky bottom-0" style={{ borderTop: 'var(--border)', backgroundColor: 'var(--color-white)' }}>
        {error && <p className="text-[12px]" style={{ color: 'var(--color-bad-text)' }}>{error}</p>}
        <div className="flex gap-2">
          <button onClick={() => setDraft(fileTarget)} disabled={!dirty || saving}
            className="flex-1 py-2 rounded-full text-sm font-medium disabled:opacity-40"
            style={{ backgroundColor: 'rgb(var(--rgb-ink) / 0.05)', color: 'var(--color-text-muted)' }}>Undo changes</button>
          <button onClick={save} disabled={!dirty || saving} className="flex-1 btn-primary py-2 rounded-full text-sm font-semibold disabled:opacity-40">
            {saving ? 'Saving…' : 'Save targets'}
          </button>
        </div>
      </div>
    </div>
  )
}
