import { useState } from 'react'
import { TIME_OFF_LEVELS, questionsFor, suggestTimeOff, chosenPatch, declinePatch, timeOffEnd, totalDays, NOT_MEDICAL } from './timeOff'
import DaysCounter from './DaysCounter'

const soft = a => `rgb(var(--rgb-white) / ${a})`
const TITLE = {
  illness: { sick: 'Sick', severe: 'Very sick' },
  injury: { minor: 'Minor injury', severe: 'Major injury' },
  stress: { severe: 'Severe stress' },
}
const MODES = [['off', 'No training'], ['easy', 'Easy riding only']]
const shortDay = iso => new Date(`${iso}T12:00:00`).toLocaleDateString('en-US', { weekday: 'short', month: 'short', day: 'numeric' })
// The Overview's time-off card, where the days can be changed on any later day (TimeOffPlan).
export const TIME_OFF_ID = 'time-off'

// Need time off? (CIQ-266, from CIQ-181's questions): for Sick and up, any injury and severe
// stress, under the check-in on the navy Today section. The rider sets the days and the mode;
// the questions only help fill the counter in. Past days show what was saved.
// day: the saved day; save(patch); readOnly: a past day.
export default function TimeOffCheck({ day, save, readOnly }) {
  const kinds = Object.keys(TIME_OFF_LEVELS).filter(k => TIME_OFF_LEVELS[k].includes(day[k]))
  if (!kinds.length) return null
  return (
    <div className="grid gap-3 pt-3">
      {kinds.map(kind => <One key={kind} kind={kind} day={day} save={save} readOnly={readOnly} />)}
    </div>
  )
}

function Segments({ label, options, value, onPick }) {
  return (
    <div className="flex flex-wrap rounded overflow-hidden" style={{ border: `1px solid ${soft(0.14)}` }} role="group" aria-label={label}>
      {options.map(([v, text]) => {
        const on = value === v
        return (
          <button key={v} type="button" aria-pressed={on} onClick={() => onPick(v)} className="text-[12px] px-2 py-1"
            style={{ backgroundColor: on ? soft(0.14) : 'transparent', color: on ? 'var(--color-white)' : soft(0.6), fontWeight: on ? 600 : 400 }}>
            {text}
          </button>
        )
      })}
    </div>
  )
}

function One({ kind, day, save, readOnly }) {
  const level = day[kind]
  const title = TITLE[kind][level]
  const saved = day.timeOff?.[kind]
  const start = suggestTimeOff(kind, level, saved?.answers)
  const [editing, setEditing] = useState(false)
  const [asking, setAsking] = useState(false)
  const [answers, setAnswers] = useState(saved?.answers ?? {})
  const [days, setDays] = useState(saved?.days ? totalDays(saved) : start.days)
  const [mode, setMode] = useState(saved?.mode ?? start.mode)
  const box = { backgroundColor: soft(0.06), border: `1px solid ${soft(0.12)}` }
  const link = 'text-[12px] font-semibold'

  if (saved?.declined && !editing) {
    return (
      <p className="m-0 text-[13px]" style={{ color: soft(0.7) }}>
        {title}: no time off.{' '}
        {!readOnly && <button type="button" onClick={() => setEditing(true)} className={link} style={{ color: 'var(--color-blue)' }}>Set time off</button>}
      </p>
    )
  }
  if (saved?.days && !editing) {
    const end = timeOffEnd(saved)
    return (
      <div className="rounded p-3 text-[13px]" style={box} aria-label={`${title}: time off`}>
        <p className="m-0 font-semibold" style={{ color: 'var(--color-white)' }}>
          {title}: {saved.mode === 'easy' ? 'easy riding only' : 'no training'} through {shortDay(end)} ({totalDays(saved)} {totalDays(saved) === 1 ? 'day' : 'days'})
        </p>
        <p className="m-0 mt-1" style={{ color: soft(0.7) }}>Your plan is adjusted around it. Change the days any time as you feel better or worse.</p>
        {!readOnly && (
          <div className="flex flex-wrap gap-4 mt-2">
            <button type="button" onClick={() => setEditing(true)} className={link} style={{ color: 'var(--color-blue)' }}>Change days</button>
            <a href={`#${TIME_OFF_ID}`} className={link} style={{ color: 'var(--color-blue)' }}>See what changed in your plan</a>
          </div>
        )}
      </div>
    )
  }
  if (readOnly) return null

  const keep = () => { save(chosenPatch(day, kind, { days, mode, answers: asking ? answers : saved?.answers }, saved?.from ?? day.date)); setEditing(false) }
  const useEstimate = () => { const est = suggestTimeOff(kind, level, answers); setDays(est.days); setMode(est.mode); setAsking(false) }
  return (
    <div className="rounded p-3 text-[13px]" style={box} role="group" aria-label={`${title}: need time off?`}>
      <p className="m-0 font-semibold" style={{ color: 'var(--color-white)' }}>{title}: need time off?</p>
      <p className="m-0 mt-1" style={{ color: soft(0.7) }}>Set the days you think you need. This week&apos;s plan changes around them, and you can change them any time.</p>
      <div className="flex flex-wrap items-center gap-3 mt-3">
        <DaysCounter value={days} onChange={setDays} tone="dark" />
        <span className="text-[12px]" style={{ color: soft(0.6) }}>{days === 1 ? 'day' : 'days'}</span>
        <Segments label="During the time off" options={MODES} value={mode} onPick={setMode} />
      </div>

      {asking && (
        <div className="grid gap-2 mt-3 pt-3" style={{ borderTop: `1px solid ${soft(0.12)}` }}>
          {questionsFor(kind, answers).map(q => (
            <div key={q.key} className="flex flex-wrap items-center gap-2">
              <span className="text-[12px] min-w-[9rem]" style={{ color: soft(0.6) }}>{q.label}</span>
              <Segments label={q.label} options={q.options.map(o => [o.value, o.label])} value={answers[q.key]} onPick={v => setAnswers(a => ({ ...a, [q.key]: v }))} />
            </div>
          ))}
          <div><button type="button" onClick={useEstimate} className={link} style={{ color: 'var(--color-blue)' }}>Use this estimate</button></div>
        </div>
      )}

      <div className="flex flex-wrap items-center gap-3 mt-3">
        <button type="button" onClick={keep} className="btn-primary text-[12px] px-3 py-1.5">Adjust my plan</button>
        {!saved?.days && <button type="button" onClick={() => { save(declinePatch(day, kind, day.date)); setEditing(false) }} className="text-[12px]" style={{ color: soft(0.7) }}>No time off</button>}
        {editing && <button type="button" onClick={() => setEditing(false)} className="text-[12px]" style={{ color: soft(0.7) }}>Cancel</button>}
        {!asking && <button type="button" onClick={() => setAsking(true)} className={`${link} ml-auto`} style={{ color: 'var(--color-blue)' }}>Help me estimate</button>}
      </div>
      <p className="m-0 mt-2 text-[11px]" style={{ color: soft(0.5) }}>{NOT_MEDICAL}</p>
    </div>
  )
}
