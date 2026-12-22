import { useState } from 'react'
import { Minus, Plus, Repeat2, Trash2 } from 'lucide-react'
import { clock, rideLength, targetWatts } from '../../lib/ride/ride'
import { EDIT, lengthChange } from '../../lib/ride/editSteps'
import { zoneColor } from '../../sections/athlete/calendar/workout-builder/workoutMath'

const muted = { color: 'var(--color-text-muted)' }
const icon = { size: 14, strokeWidth: 1.75 }
const small = 'w-8 h-8 rounded flex items-center justify-center disabled:opacity-30'

function Stepper({ name, value, onLess, onMore }) {
  return (
    <span className="flex items-center gap-1">
      <button onClick={onLess} className={small} style={{ border: 'var(--border)' }} aria-label={`${name}: less`}><Minus {...icon} /></button>
      <span className="data-value text-[14px] font-semibold w-[4.6rem] text-center">{value}</span>
      <button onClick={onMore} className={small} style={{ border: 'var(--border)' }} aria-label={`${name}: more`}><Plus {...icon} /></button>
    </span>
  )
}

// The Workout tab of the ride's menu (CIQ-227): the step being ridden and every one after it, each
// longer or shorter, harder or easier, repeated or taken out, and a new step added next or last.
// Changes are for this ride; the planned workout on the calendar stays as it was.
export default function WorkoutEditor({ ride, ftp }) {
  const [min, setMin] = useState('5')
  const [pct, setPct] = useState('65')
  if (ride.open) return <p className="text-[13px]" style={muted}>A free ride has no steps to change. Lap starts a new lap, and Hold this power has the trainer keep the watts you&apos;re riding.</p>
  if (!ride.canEdit) return <p className="text-[13px]" style={muted}>This test keeps its protocol, so its steps can&apos;t be changed while you ride it.</p>
  const { steps, t, where, bias } = ride
  const ahead = steps.filter(s => s.end > t)
  const change = lengthChange(steps, ride.plannedLength)
  const dur = Math.round(Number(min) * 60), v = Number(pct) / 100
  const valid = dur >= EDIT.MIN_DUR && dur <= EDIT.MAX_DUR && v >= EDIT.MIN_V && v <= EDIT.MAX_V
  const field = 'data-value w-16 rounded px-2 py-1.5 text-[14px] outline-none'
  return (
    <section aria-label="Change the workout" className="space-y-3">
      <div>
        <p className="data-value text-[13px]"><span className="font-semibold">{clock(rideLength(steps) - t)}</span> <span style={muted}>left of {clock(rideLength(steps))}{change ? ` (${change})` : ''}</span></p>
        <p className="text-[12px]" style={muted}>Only for this ride. Your calendar&apos;s workout stays as planned.</p>
      </div>
      <ul className="space-y-2">
        {ahead.map(s => {
          const now = s.id === where.step?.id
          const w = targetWatts(s, ftp, bias)
          const name = `Step ${s.index + 1}`
          return (
            <li key={s.id} aria-label={name} className="rounded-lg p-3 space-y-2" style={{ border: now ? '1.5px solid var(--color-blue-text)' : 'var(--border)', borderLeft: `5px solid ${zoneColor(s.v)}` }}>
              <div className="flex items-center justify-between gap-2">
                <p className="text-[13px] font-semibold">{name}{now && <span className="font-normal" style={muted}> · riding now, {clock(where.left)} left</span>}</p>
                <span className="flex items-center gap-1">
                  <button onClick={() => ride.repeatInterval(s.id)} className={small} aria-label={`${name}: do it once more`} title="One more of this interval, with its rest"><Repeat2 {...icon} size={16} /></button>
                  <button onClick={() => ride.removeStep(s.id)} disabled={now} className={small} aria-label={`${name}: remove`} title={now ? 'Use Skip step to end the one you\'re riding' : 'Remove'}><Trash2 {...icon} size={16} /></button>
                </span>
              </div>
              <div className="flex flex-wrap gap-x-4 gap-y-2">
                <Stepper name={`${name} length`} value={clock(s.dur)} onLess={() => ride.editStep(s.id, { dur: s.dur - EDIT.DUR_STEP })} onMore={() => ride.editStep(s.id, { dur: s.dur + EDIT.DUR_STEP })} />
                <Stepper name={`${name} power`} value={w != null ? `${w} W` : `${Math.round(s.v * bias)}%`} onLess={() => ride.editStep(s.id, { v: s.v - EDIT.V_STEP })} onMore={() => ride.editStep(s.id, { v: s.v + EDIT.V_STEP })} />
              </div>
            </li>
          )
        })}
      </ul>
      <div className="rounded-lg p-3 space-y-2.5" style={{ border: 'var(--border)' }}>
        <p className="text-[13px] font-semibold">Add a step</p>
        <div className="flex items-center gap-2 text-[13px]">
          <input aria-label="Minutes" inputMode="decimal" value={min} onChange={e => setMin(e.target.value)} className={field} style={{ border: 'var(--border)' }} /> min at
          <input aria-label="Percent of FTP" inputMode="numeric" value={pct} onChange={e => setPct(e.target.value)} className={field} style={{ border: 'var(--border)' }} /> % FTP
        </div>
        <div className="flex gap-2">
          <button onClick={() => ride.addStep({ dur, v }, where.step.id)} disabled={!valid} className="btn-ghost border-thin text-[13px] px-3 py-1.5 disabled:opacity-50">Add next</button>
          <button onClick={() => ride.addStep({ dur, v })} disabled={!valid} className="btn-ghost border-thin text-[13px] px-3 py-1.5 disabled:opacity-50">Add at the end</button>
        </div>
      </div>
    </section>
  )
}
