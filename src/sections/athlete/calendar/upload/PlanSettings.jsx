import { useState } from 'react'
import { PLAN_DAYS } from '../../../../lib/planFormat'
import { cleanPhases, cleanTarget, dayList, defaultRestDays, offBikeCounts, restClearedCount, rideDays, shortDay, startForRace, weekOfDate } from './planSettings.js'
import { addDays, mondayOf } from './planRead'

const muted = { color: 'var(--color-text-muted)' }
const input = 'min-h-[36px] rounded-lg px-2 text-[13px] w-full'
const box = { border: 'var(--border)', backgroundColor: 'var(--color-surface)', color: 'var(--color-text)' }
const OFF_BIKE = [['gym', 'Strength sessions'], ['mobility', 'Mobility sessions']]

function Part({ title, children }) {
  return (
    <div className="flex flex-col gap-1.5 pt-2.5" style={{ borderTop: 'var(--border)' }}>
      <p className="text-[13px] font-semibold">{title}</p>
      {children}
    </div>
  )
}

// The top of Check (CIQ-219): the plan's big inputs, to look over and change before adding:
// name, when it runs against the goal event, the days it rides on (untick one and it's a rest
// day, CIQ-221), the off-bike sessions, phases and weekly targets. draft: the plan as read (and edited);
// settings: planSettings.js, laid over it by adjustDraft(). Keyed by the file, so a new file
// starts from what it says.
export default function PlanSettings({ draft, settings, onChange, startDate, onStartDate, goalRace, today }) {
  const [rows, setRows] = useState(() => (settings.phases ?? draft.phases).map(p => ({ ...p })))
  const [phaseError, setPhaseError] = useState(null)
  const [showTargets, setShowTargets] = useState(false)
  const set = patch => onChange({ ...settings, ...patch })

  const days = rideDays(draft)
  const restDays = settings.restDays ?? []
  const planRests = PLAN_DAYS.map((_, i) => i).filter(i => !days.includes(i))
  const allRests = PLAN_DAYS.map((_, i) => i).filter(i => planRests.includes(i) || restDays.includes(i))
  const startRest = defaultRestDays(draft)
  const cleared = restClearedCount(draft, restDays)
  const counts = offBikeCounts(draft)
  const start = draft.allDated ? draft.datedStart : mondayOf(startDate)
  const end = addDays(start, draft.weeksCount * 7 - 1)
  const raceWeek = goalRace ? weekOfDate(start, goalRace.date) : null
  const lineUp = goalRace ? startForRace(draft, goalRace.date) : null
  const pastWeeks = lineUp && lineUp < mondayOf(today) ? Math.round((new Date(`${mondayOf(today)}T12:00:00`) - new Date(`${lineUp}T12:00:00`)) / (7 * 86400000)) : 0
  const fileTarget = w => draft.weeks.find(x => x.week === w)?.tssTarget ?? null
  const targetValue = w => (w in settings.targets ? settings.targets[w] : fileTarget(w)) ?? ''
  const setCount = Array.from({ length: draft.weeksCount }, (_, i) => i + 1).filter(w => targetValue(w) !== '').length

  function toggleDay(d) {
    set({ restDays: restDays.includes(d) ? restDays.filter(x => x !== d) : [...restDays, d] })
  }
  function editPhase(i, patch) {
    const next = rows.map((r, j) => (j === i ? { ...r, ...patch } : r))
    setRows(next)
    const { phases, error } = cleanPhases(next, draft.weeksCount)
    setPhaseError(error)
    if (phases) set({ phases })
  }
  function resetPhases() {
    setRows(draft.phases.map(p => ({ ...p }))); setPhaseError(null); set({ phases: null })
  }
  function setTarget(w, v) {
    const t = cleanTarget(v)
    if (t === undefined) return
    const targets = { ...settings.targets }
    if (t === fileTarget(w)) delete targets[w]
    else targets[w] = t
    set({ targets })
  }

  return (
    <div className="flex flex-col gap-2.5 rounded-lg px-3 py-3" style={{ border: 'var(--border)' }} aria-label="Plan settings" role="group">
      <p className="section-title">Plan settings</p>
      <label className="flex flex-col gap-1 text-[12px]" style={{ color: 'var(--color-icon)' }}>Name
        <input value={settings.name ?? draft.name} maxLength={120} aria-label="Plan name"
          onChange={e => set({ name: e.target.value })} className={input} style={box} />
      </label>

      <Part title="When it runs">
        <p className="text-[12px]" style={{ color: 'var(--color-icon)' }}>
          Week 1 starts {shortDay(start)}; week <span className="data-value">{draft.weeksCount}</span> ends {shortDay(end)}.
        </p>
        {goalRace && (raceWeek === draft.weeksCount ? (
          <p className="text-[12px]" style={{ color: 'var(--color-good-text)' }}>✓ {goalRace.name} is in the last week.</p>
        ) : (
          <div className="flex flex-col gap-1.5">
            <p className="text-[12px]" style={{ color: 'var(--color-medium-text)' }}>
              {goalRace.name} is {raceWeek === 0 ? 'before the plan starts' : raceWeek > draft.weeksCount ? `${raceWeek - draft.weeksCount} week${raceWeek - draft.weeksCount === 1 ? '' : 's'} after it ends` : `in week ${raceWeek} of ${draft.weeksCount}`}.
            </p>
            {lineUp && (
              <button onClick={() => onStartDate(lineUp)} className="btn-ghost min-h-[36px] self-start text-[12px]">Line up the last week with {goalRace.name}</button>
            )}
            {lineUp && pastWeeks > 0 && <p className="text-[12px]" style={muted}>That starts {pastWeeks} week{pastWeeks === 1 ? '' : 's'} back: those weeks are skipped.</p>}
          </div>
        ))}
        {draft.allDated && <p className="text-[12px]" style={muted}>Your file gives dates, so it runs on them.</p>}
      </Part>

      {days.length > 0 && (
        <Part title="Training days">
          <p className="text-[12px]" style={muted}>Selected days are the days this plan has you riding. Unselect a day you can&apos;t ride. Days not selected are rest days: a Rest day goes on your calendar there every week.</p>
          <div className="grid grid-cols-7 gap-1" role="group" aria-label="Riding days">
            {PLAN_DAYS.map((name, d) => {
              const rides = days.includes(d)
              const on = rides && !restDays.includes(d)
              return (
                <button key={name} type="button" onClick={() => toggleDay(d)} disabled={!rides} aria-pressed={on}
                  aria-label={rides ? `Ride on ${name}` : `${name}: rest day in the plan`}
                  className="min-h-[44px] rounded flex flex-col items-center justify-center text-[12px] font-semibold leading-tight disabled:cursor-default"
                  style={on ? { backgroundColor: 'var(--color-blue)', color: 'var(--color-white)', border: '1px solid var(--color-blue)' }
                    : { backgroundColor: 'var(--color-bg)', color: 'var(--color-text-muted)', border: rides ? '1px dashed var(--color-faint)' : '1px solid transparent' }}>
                  {name}
                  <span className="text-[10px] font-medium" style={{ color: on ? 'rgb(var(--rgb-white) / 0.8)' : 'var(--color-text-muted)' }}>{on ? 'Ride' : 'Rest'}</span>
                </button>
              )
            })}
          </div>
          <p className="text-[12px]" style={{ color: 'var(--color-icon)' }}>
            Rest days: <span className="font-semibold" style={{ color: 'var(--color-text)' }}>{allRests.length ? dayList(allRests) : 'none'}</span>
            {planRests.length > 0 && restDays.length > 0 && <span style={muted}> ({dayList(planRests)} from the plan, {dayList(restDays)} by you)</span>}
          </p>
          {startRest.length > 0 && restDays.includes(startRest[0]) && (
            <p className="text-[12px]" style={muted}>The plan rides every day, so {PLAN_DAYS[startRest[0]]}, its lightest day, starts as a rest day. Select it to ride it.</p>
          )}
          {restDays.length > 0 && cleared > 0 && (
            <p className="text-[12px]" style={muted}>
              <span className="data-value">{cleared}</span> ride{cleared === 1 ? '' : 's'} or strength session{cleared === 1 ? '' : 's'} on {dayList(restDays)} {cleared === 1 ? 'is' : 'are'} left out. Mobility sessions stay.
            </p>
          )}
        </Part>
      )}

      {Object.keys(counts).length > 0 && (
        <Part title="Off the bike">
          {OFF_BIKE.filter(([k]) => counts[k]).map(([k, label]) => (
            <label key={k} className="flex items-center gap-2 text-[13px]">
              <input type="checkbox" checked={!settings.skip.includes(k)} style={{ accentColor: 'var(--color-blue)' }}
                onChange={e => set({ skip: e.target.checked ? settings.skip.filter(x => x !== k) : [...settings.skip, k] })} />
              {label} <span className="data-value" style={muted}>{counts[k]}</span>
            </label>
          ))}
        </Part>
      )}

      {rows.length > 0 && (
        <Part title="Phases">
          {rows.map((p, i) => (
            <div key={i} className="grid grid-cols-[1fr_52px_52px] gap-1.5 items-center">
              <input value={p.name} onChange={e => editPhase(i, { name: e.target.value })} aria-label={`Phase ${i + 1} name`} className={input} style={box} />
              <input type="number" min="1" max={draft.weeksCount} value={p.startWeek} onChange={e => editPhase(i, { startWeek: e.target.value })} aria-label={`${p.name} first week`} className={input} style={box} />
              <input type="number" min="1" max={draft.weeksCount} value={p.endWeek} onChange={e => editPhase(i, { endWeek: e.target.value })} aria-label={`${p.name} last week`} className={input} style={box} />
            </div>
          ))}
          <p className="text-[11px]" style={muted}>Name · first week · last week. Names like Base, Build, Peak and Taper set how hard each day may be.</p>
          {phaseError && <p className="text-[12px]" style={{ color: 'var(--color-bad-text)' }}>{phaseError} Not applied yet.</p>}
          {settings.phases && <button onClick={resetPhases} className="text-[12px] font-semibold self-start" style={{ color: 'var(--color-blue-text)' }}>Back to the file&apos;s phases</button>}
        </Part>
      )}

      <Part title="Weekly targets">
        <button onClick={() => setShowTargets(v => !v)} className="text-[12px] font-semibold self-start" style={{ color: 'var(--color-blue-text)' }} aria-expanded={showTargets}>
          {showTargets ? 'Hide targets' : `${setCount ? `${setCount} of ${draft.weeksCount} weeks have a TSS target` : 'No week has a TSS target'} · Change`}
        </button>
        {showTargets && (
          <>
            <div className="grid grid-cols-4 gap-1.5">
              {Array.from({ length: draft.weeksCount }, (_, i) => i + 1).map(w => (
                <label key={w} className="flex flex-col gap-0.5 text-[11px]" style={muted}>Wk {w}
                  <input type="number" min="0" max="3000" value={targetValue(w)} onChange={e => setTarget(w, e.target.value)} aria-label={`Week ${w} TSS target`} className={`${input} data-value`} style={box} />
                </label>
              ))}
            </div>
            <p className="text-[11px]" style={muted}>Blank = no target: that week&apos;s sessions add up to one.</p>
          </>
        )}
      </Part>
    </div>
  )
}
