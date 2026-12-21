import { useState } from 'react'
import { ctlPath, pathGap, taperDays } from '../../../lib/ctlPath'
import TargetCtlField from './TargetCtlField'
import Locked from '../../../components/Locked'
import { useFeature } from '../../../hooks/useTier'

const muted = { color: 'var(--color-text-muted)' }
const shortDate = iso => new Date(`${iso}T12:00:00`).toLocaleDateString(undefined, { weekday: 'short', month: 'short', day: 'numeric' })

// The active training plan's target CTL in the calendar header's details (CIQ-184): the target
// for the goal race and today's gap to its path, set, changed or cleared here (ctl: today's;
// onSaveCtlTarget(path | null) → true when saved). The plan's name, week and next key session
// are in PlanBox, its phases and targets in the header's strip (CIQ-222). plan: plansApi shape;
// races: for the goal race. Nothing to show (no target, no race ahead) → nothing.
export default function PlanBar({ plan, races, today, ctl, onSaveCtlTarget }) {
  const [editing, setEditing] = useState(null) // the target as typed while editing | null
  const [savingTarget, setSavingTarget] = useState(false)
  const ctlGate = useFeature('targetCtl')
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

  if (!((plan.ctlTarget || raceAhead) && onSaveCtlTarget)) return null
  return (
    <div className="pt-2.5 flex flex-col gap-2 text-[13px]" style={{ borderTop: 'var(--border)' }}>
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
  )
}
