import { useMemo, useState } from 'react'
import { planProgress } from './planProgress'
import { ctlPath, pathGap, taperDays } from '../../../lib/ctlPath'
import TargetCtlField from './TargetCtlField'
import Locked from '../../../components/Locked'
import { useFeature } from '../../../hooks/useTier'

const muted = { color: 'var(--color-text-muted)' }
const shortDate = iso => new Date(`${iso}T12:00:00`).toLocaleDateString(undefined, { weekday: 'short', month: 'short', day: 'numeric' })

// The active training plan in the calendar header's details (CIQ-85, CIQ-101): name, phase, week n of N, TSS done
// against the week's target and the next key session (Remove plan is in PlanBox, CIQ-213). plan: plansApi shape; races: for the goal race's name.
// The target CTL for the goal race and today's gap to its path (CIQ-184): set, changed or
// cleared here (ctl: today's; onSaveCtlTarget(path | null) → true when saved).
export default function PlanBar({ plan, workouts, activityByDate, races, today, ctl, onSaveCtlTarget }) {
  const [editing, setEditing] = useState(null) // the target as typed while editing | null
  const [savingTarget, setSavingTarget] = useState(false)
  const ctlGate = useFeature('targetCtl')
  const rides = useMemo(() => Object.values(activityByDate).flat(), [activityByDate])
  const p = planProgress({ plan, workouts, rides, day: today })
  const goal = races.find(r => r.id === plan.goalRaceId) ?? null

  const raceAhead = goal && goal.date > today ? goal : null
  const taper = raceAhead ? taperDays({ phases: plan.phases, planStart: plan.startDate, raceDate: raceAhead.date }) : undefined
  const gap = pathGap(plan.ctlTarget, today, ctl)
  async function saveTarget(value) {
    setSavingTarget(true)
    const path = value === '' ? null : ctlPath({ ctl, today, target: value, raceDate: raceAhead.date, taper })
    const ok = await onSaveCtlTarget(path)
    setSavingTarget(false)
    if (ok) setEditing(null)
  }

  const where = p.status === 'upcoming' ? `starts in ${p.startsIn} day${p.startsIn === 1 ? '' : 's'}`
    : p.status === 'finished' ? 'finished'
      : `week ${p.week} of ${p.weeksCount}`
  return (
    <div className="pt-2.5 flex flex-wrap items-center gap-x-5 gap-y-2 text-[13px]" style={{ borderTop: 'var(--border)' }}>
      <div className="flex items-baseline gap-2 min-w-0">
        <span className="section-title">Plan</span>
        <span className="font-semibold truncate">{plan.name}</span>
        {goal && <span className="text-[12px] truncate" style={muted}>→ {goal.name}</span>}
      </div>
      <span style={muted}>
        {p.phase && <><span className="font-semibold" style={{ color: 'var(--color-text)' }}>{p.phase.name}</span>{p.phase.focus ? ` (${p.phase.focus})` : ''} · </>}
        {where}
      </span>
      {p.status === 'active' && (
        <span style={muted} title="Training stress this plan week so far, against its target">
          <span className="data-value font-semibold" style={{ color: 'var(--color-text)' }}>{p.tssDone}</span>
          {p.tssTarget != null && <> / <span className="data-value">{p.tssTarget}</span></>} TSS this week
        </span>
      )}
      {p.nextKey && (
        <span style={muted}>
          Next key: <span className="font-semibold" style={{ color: 'var(--color-text)' }}>{p.nextKey.name}</span>
          {' '}{p.nextKey.days === 0 ? 'today' : p.nextKey.days === 1 ? 'tomorrow' : shortDate(p.nextKey.date)}
        </span>
      )}
      {(plan.ctlTarget || raceAhead) && onSaveCtlTarget && (
        <div className="basis-full flex flex-col gap-2 text-[13px]">
          {editing == null ? (
            <span style={muted}>
              {plan.ctlTarget ? (
                <>Target CTL <span className="data-value font-semibold" style={{ color: 'var(--color-text)' }}>{plan.ctlTarget.target}</span> by {shortDate(plan.ctlTarget.peakDate)}
                  {gap && <> · today <span className="data-value">{gap.ctl}</span>, path <span className="data-value">{gap.path}</span>: <span className="font-semibold" style={{ color: 'var(--color-text)' }}>{gap.text}</span></>}
                  {raceAhead && ctlGate.can && <> · <button onClick={() => setEditing(String(plan.ctlTarget.target))} className="font-semibold" style={{ color: 'var(--color-blue-text)' }}>Change</button></>}
                </>
              ) : (
                !ctlGate.ready ? null : !ctlGate.can ? <Locked compact feature="targetCtl" note={`Set a target CTL for ${raceAhead.name}`} />
                  : <button onClick={() => setEditing('')} className="font-semibold" style={{ color: 'var(--color-blue-text)' }}>Set a target CTL for {raceAhead.name}</button>
              )}
            </span>
          ) : (
            <div className="flex flex-col gap-2 rounded-lg p-3" style={{ border: 'var(--border)' }}>
              <TargetCtlField value={editing} onChange={setEditing} ctl={ctl} today={today} race={raceAhead} taper={taper} />
              <div className="flex items-center gap-3">
                <button onClick={() => saveTarget(editing)} disabled={savingTarget || (editing !== '' && (ctl == null || !ctlPath({ ctl, today, target: editing, raceDate: raceAhead.date, taper })))}
                  className="btn-primary min-h-[36px] text-[13px] disabled:opacity-50">{savingTarget ? 'Saving…' : editing === '' ? 'Save with no target' : 'Save target'}</button>
                <button onClick={() => setEditing(null)} disabled={savingTarget} className="text-[12px] underline" style={muted}>Cancel</button>
              </div>
              <p className="text-[12px]" style={muted}>The path starts from today&apos;s fitness.</p>
            </div>
          )}
        </div>
      )}
    </div>
  )
}
