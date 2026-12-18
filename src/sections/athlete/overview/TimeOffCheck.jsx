import { useState } from 'react'
import { SEVERE, questionsFor, answersPatch, timeOffEnd, NOT_MEDICAL } from './timeOff'

const soft = a => `rgb(var(--rgb-white) / ${a})`
const TITLE = { illness: 'Very sick', injury: 'Major injury, can\'t train', stress: 'Severe stress' }
const shortDay = iso => new Date(`${iso}T12:00:00`).toLocaleDateString('en-US', { weekday: 'short', month: 'short', day: 'numeric' })

// A few quick questions for the most severe stress, illness or injury (CIQ-181), on the navy
// header under the check-in, and the time off they lead to. Past days show what was saved.
// day: the saved day; save(patch); readOnly: a past day.
export default function TimeOffCheck({ day, save, readOnly }) {
  const kinds = Object.keys(SEVERE).filter(k => day[k] === SEVERE[k])
  if (!kinds.length) return null
  return (
    <div className="grid gap-3 pt-3">
      {kinds.map(kind => <One key={kind} kind={kind} day={day} save={save} readOnly={readOnly} />)}
    </div>
  )
}

function One({ kind, day, save, readOnly }) {
  const saved = day.timeOff?.[kind]
  const [editing, setEditing] = useState(false)
  const [answers, setAnswers] = useState(saved?.answers ?? {})

  if (saved && !editing) {
    const end = timeOffEnd(saved)
    return (
      <div className="rounded p-3 text-[13px]" style={{ backgroundColor: soft(0.06), border: `1px solid ${soft(0.12)}` }} aria-label={`${TITLE[kind]}: time off`}>
        <p className="m-0 font-semibold" style={{ color: 'var(--color-white)' }}>
          {TITLE[kind]}: {saved.mode === 'off' ? 'no training' : 'easy riding only'} through {end ? shortDay(end) : `about ${saved.days} days`}
        </p>
        <p className="m-0 mt-1" style={{ color: soft(0.7) }}>{saved.reason}</p>
        <p className="m-0 mt-1 text-[12px]" style={{ color: soft(0.5) }}>{NOT_MEDICAL}</p>
        {!readOnly && (
          <button type="button" onClick={() => setEditing(true)} className="mt-2 text-[12px] font-semibold" style={{ color: 'var(--color-blue)' }}>
            Change answers
          </button>
        )}
      </div>
    )
  }
  if (readOnly) return null

  const submit = picked => { save(answersPatch(day, kind, picked, day.date)); setEditing(false) }
  return (
    <div className="rounded p-3 text-[13px]" style={{ backgroundColor: soft(0.06), border: `1px solid ${soft(0.12)}` }} role="group" aria-label={`${TITLE[kind]}: a few questions`}>
      <p className="m-0 font-semibold" style={{ color: 'var(--color-white)' }}>{TITLE[kind]}: a few questions to estimate your time off</p>
      <div className="grid gap-2 mt-2">
        {questionsFor(kind, answers).map(q => (
          <div key={q.key} className="flex flex-wrap items-center gap-2" role="group" aria-label={q.label}>
            <span className="text-[12px] min-w-[9rem]" style={{ color: soft(0.6) }}>{q.label}</span>
            <div className="flex flex-wrap rounded overflow-hidden" style={{ border: `1px solid ${soft(0.14)}` }}>
              {q.options.map(o => {
                const on = answers[q.key] === o.value
                return (
                  <button key={o.value} type="button" aria-pressed={on} onClick={() => setAnswers(a => ({ ...a, [q.key]: o.value }))}
                    className="text-[12px] px-2 py-1"
                    style={{ backgroundColor: on ? soft(0.14) : 'transparent', color: on ? 'var(--color-white)' : soft(0.6), fontWeight: on ? 600 : 400 }}>
                    {o.label}
                  </button>
                )
              })}
            </div>
          </div>
        ))}
      </div>
      <div className="flex items-center gap-3 mt-3">
        <button type="button" onClick={() => submit(answers)} className="btn-primary text-[12px] px-3 py-1.5">Estimate my time off</button>
        <button type="button" onClick={() => submit(null)} className="text-[12px]" style={{ color: soft(0.6) }}>Skip the questions</button>
      </div>
    </div>
  )
}
