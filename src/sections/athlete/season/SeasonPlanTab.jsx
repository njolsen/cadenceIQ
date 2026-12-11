import { useEffect, useMemo, useRef, useState } from 'react'
import { PHASE_COLORS, PLAN_LIMITS, planSettings, seasonPlan } from './seasonPlan'

const muted = { color: 'var(--color-text-muted)' }
const fmt = iso => new Date(`${iso}T12:00:00`).toLocaleDateString(undefined, { month: 'short', day: 'numeric' })
const input = 'rounded-lg px-2 py-1 text-sm outline-none data-value placeholder:text-[color:var(--color-text-muted)]'
const inputStyle = { border: 'var(--border)', backgroundColor: 'var(--color-white)' }

const LENGTHS = [
  { key: 'buildWeeks', label: 'Build' },
  { key: 'peakWeeks', label: 'Peak' },
  { key: 'taperWeeks', label: 'Taper' },
]

// The season's Plan tab (CIQ-36): the usual week the targets scale from, how long build,
// peak and taper run before each A race, and every week's target, editable. Changes are a
// draft (the list follows them at once) until Save. usual: usualWeek() from the rides, or null.
// onSave(plan) → true when saved.
export default function SeasonPlanTab({ season, races, usual, today, onSave }) {
  const [draft, setDraft] = useState(() => planSettings(season?.plan))
  const [saving, setSaving] = useState(false)
  const scrollRef = useRef(null)
  const currentRef = useRef(null)
  useEffect(() => { // open on this week, unless the usual week still needs setting (top)
    const box = scrollRef.current, row = currentRef.current
    if (box && row && draft.weeklyTss) box.scrollTop = row.offsetTop - box.offsetTop - box.clientHeight / 2
  }, []) // eslint-disable-line react-hooks/exhaustive-deps
  const plan = useMemo(() => seasonPlan({ season: season && { ...season, plan: draft }, races }), [season, draft, races])
  const dirty = JSON.stringify(draft) !== JSON.stringify(planSettings(season?.plan))

  if (!season) {
    return <p className="px-6 py-8 text-sm text-center" style={muted}>Set your season dates first (Edit dates above).</p>
  }

  const set = patch => setDraft(d => ({ ...d, ...patch }))
  function setWeek(week, value) {
    const overrides = { ...draft.overrides }
    const n = Math.round(Number(value))
    if (value === '' || !Number.isFinite(n) || n < 0 || n === week.planned) delete overrides[week.start]
    else overrides[week.start] = n
    set({ overrides })
  }
  async function save() {
    setSaving(true)
    const ok = await onSave(draft)
    setSaving(false)
    if (ok) setDraft(planSettings(draft))
  }

  return (
    <div ref={scrollRef} className="flex-1 min-h-0 overflow-y-auto flex flex-col">
      <div className="px-6 pt-4 pb-3 space-y-3 shrink-0" style={{ borderBottom: 'var(--border)' }}>
        <div>
          <label className="flex items-center gap-2 text-sm">
            <span className="flex-1">Usual week</span>
            <input type="number" min="0" step="5" value={draft.weeklyTss ?? ''} placeholder={usual ? String(usual) : 'TSS'}
              onChange={e => set({ weeklyTss: e.target.value === '' ? null : Math.max(0, Math.round(Number(e.target.value))) || null })}
              className={`${input} w-20 text-right`} style={inputStyle} aria-label="Usual week, TSS" />
            <span className="text-[11px] w-7" style={muted}>TSS</span>
          </label>
          <p className="text-[11px] mt-1" style={muted}>
            {usual
              ? <>Your last 6 weeks averaged <span className="data-value">{usual}</span> TSS. {draft.weeklyTss !== usual && <button onClick={() => set({ weeklyTss: usual })} className="font-semibold" style={{ color: 'var(--color-blue-text)' }}>Use {usual}</button>}</>
              : 'Not enough rides in the last 6 weeks to suggest one.'}
            {' '}Weekly targets scale from it.
          </p>
        </div>
        <div className="flex items-center gap-3 text-sm">
          <span className="flex-1">Weeks before each A race</span>
          {LENGTHS.map(({ key, label }) => (
            <label key={key} className="flex flex-col items-center text-[10px]" style={muted}>
              <input type="number" min={PLAN_LIMITS[key][0]} max={PLAN_LIMITS[key][1]} value={draft[key]}
                onChange={e => set({ [key]: planSettings({ [key]: e.target.value })[key] })}
                className={`${input} w-12 text-center`} style={inputStyle} aria-label={`${label} weeks`} />
              {label}
            </label>
          ))}
        </div>
        <p className="text-[11px]" style={muted}>
          {plan.status === 'ok'
            ? `Laid out back from ${plan.aRaces.length === 1 ? 'your A race' : `your ${plan.aRaces.length} A races`}. Base fills the time before; one recovery week follows each A race. Change a race or its priority and the plan follows.`
            : 'Mark a race as an A race (My Races) and the blocks are laid out back from it.'}
        </p>
      </div>

      {plan.status === 'ok' && (
        <div className="px-6 py-3 space-y-3">
          {plan.blocks.map(b => (
            <div key={b.start}>
              <div className="flex items-center gap-2 mb-1">
                <span className="w-2.5 h-2.5 rounded-sm shrink-0" style={{ backgroundColor: PHASE_COLORS[b.phase] }} />
                <span className="text-sm font-semibold">{b.label}</span>
                <span className="text-[11px]" style={muted}>{fmt(b.start)} – {fmt(b.end)} · {b.weeks} wk</span>
                {b.goal && b.phase !== 'race' && <span className="text-[11px] truncate ml-auto" style={muted}>→ {b.goal.name}</span>}
              </div>
              {plan.weeks.filter(w => w.start >= b.start && w.end <= b.end).map(w => {
                const current = w.start <= today && today <= w.end
                return (
                  <div key={w.start} ref={current ? currentRef : null} className="flex items-center gap-2 pl-4 py-0.5 text-[12px] rounded"
                    style={current ? { backgroundColor: 'rgb(var(--rgb-blue) / 0.08)' } : undefined}>
                    <span className="data-value w-14" style={muted}>{fmt(w.start)}</span>
                    <span className="flex-1 truncate" style={muted}>
                      {w.label} {w.blockWeek}{w.easeOff ? ' · easier' : ''}{current ? ' · this week' : ''}
                      {w.races.length > 0 && <span style={{ color: 'var(--color-pink-text)' }}> · {w.races.map(r => `${r.name} (${r.priority.charAt(0)})`).join(', ')}</span>}
                    </span>
                    {w.edited && (
                      <button onClick={() => setWeek(w, '')} className="text-[11px]" style={{ color: 'var(--color-blue-text)' }}
                        title={`Back to the plan's ${w.planned ?? '—'}`}>Reset</button>
                    )}
                    <input type="number" min="0" step="5" value={w.edited ? w.tss : ''} placeholder={w.planned != null ? String(w.planned) : '—'}
                      onChange={e => setWeek(w, e.target.value)} className={`${input} w-16 text-right text-[12px]`}
                      style={{ ...inputStyle, fontWeight: w.edited ? 600 : 400 }} aria-label={`Target TSS, week of ${fmt(w.start)}`} />
                  </div>
                )
              })}
            </div>
          ))}
        </div>
      )}

      <div className="px-6 py-4 mt-auto shrink-0 flex gap-2 sticky bottom-0" style={{ borderTop: 'var(--border)', backgroundColor: 'var(--color-white)' }}>
        <button onClick={() => setDraft(planSettings(season.plan))} disabled={!dirty || saving}
          className="flex-1 py-2 rounded-full text-sm font-medium disabled:opacity-40"
          style={{ backgroundColor: 'rgb(var(--rgb-ink) / 0.05)', color: 'var(--color-text-muted)' }}>Undo changes</button>
        <button onClick={save} disabled={!dirty || saving} className="flex-1 btn-primary py-2 rounded-full text-sm font-semibold disabled:opacity-40">
          {saving ? 'Saving…' : 'Save plan'}
        </button>
      </div>
    </div>
  )
}
