import { useEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { X } from 'lucide-react'
import { MORNING_QUESTIONS, morningScore } from './morningCheckIn'
import { scoreColor } from './readiness'
import { CHECK_IN_ID } from './CheckIn'

// The three-tap morning check-in (CIQ-240): sleep, legs, energy, one tap each; the third tap
// saves it (save({ morning })) and closes. A dialog over the page (a sheet on a phone); Esc or
// the cross closes without saving. Stress, illness and injury are in How are you today? below
// (TodayCheckIn): the link closes this and goes there.
// day: today's saved day (its morning answers start the form); save(patch); onClose().
export default function MorningCheckIn({ day, save, onClose }) {
  const [answers, setAnswers] = useState({})
  const [saving, setSaving] = useState(false)
  const box = useRef(null)
  const before = day?.morning ? morningScore(day.morning) : null

  useEffect(() => {
    const back = document.activeElement
    box.current?.querySelector('button[data-answer]')?.focus()
    const onKey = e => { if (e.key === 'Escape') onClose() }
    window.addEventListener('keydown', onKey)
    return () => { window.removeEventListener('keydown', onKey); back?.focus?.() }
  }, [onClose])

  const pick = async (key, value) => {
    const next = { ...answers, [key]: value }
    setAnswers(next)
    if (MORNING_QUESTIONS.every(q => next[q.key])) {
      setSaving(true)
      try { await save({ morning: { ...next, at: new Date().toISOString() } }) } finally { setSaving(false) }
      onClose()
    } else {
      // Move on to the next unanswered question.
      const q = MORNING_QUESTIONS.find(x => !next[x.key])
      box.current?.querySelector(`[data-q="${q.key}"] button`)?.focus()
    }
  }
  const toDayCheckIn = () => {
    onClose()
    requestAnimationFrame(() => document.getElementById(CHECK_IN_ID)?.scrollIntoView({ behavior: 'smooth', block: 'start' }))
  }
  const score = morningScore(answers)

  return createPortal(
    <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center" style={{ backgroundColor: 'rgb(var(--rgb-navy) / 0.45)' }} onClick={onClose}>
      <div ref={box} role="dialog" aria-modal="true" aria-labelledby="morning-title" data-testid="morning-check-in"
        className="w-full sm:max-w-[400px] rounded-t-2xl sm:rounded-2xl p-5 space-y-4" style={{ backgroundColor: 'var(--color-white)' }}
        onClick={e => e.stopPropagation()}>
        <div className="flex items-start justify-between gap-3">
          <div>
            <h2 id="morning-title" className="text-[17px] font-bold" style={{ color: 'var(--color-text)' }}>How do you feel this morning?</h2>
            <p className="text-[13px]" style={{ color: 'var(--color-text-muted)' }}>
              Three taps. It fills in for a wearable{before != null ? ` · today so far: ${before}` : ''}.
            </p>
          </div>
          <button onClick={onClose} aria-label="Close" className="p-1 -m-1"><X size={18} style={{ color: 'var(--color-text-muted)' }} /></button>
        </div>
        {MORNING_QUESTIONS.map(q => (
          <div key={q.key} data-q={q.key} role="group" aria-label={q.label} className="space-y-1.5">
            <div className="text-[13px] font-semibold" style={{ color: 'var(--color-text)' }}>{q.label}</div>
            <div className="grid grid-cols-3 gap-2">
              {q.options.map(o => {
                const on = answers[q.key] === o.value
                return (
                  <button key={o.value} data-answer onClick={() => pick(q.key, o.value)} disabled={saving} aria-pressed={on}
                    className="rounded-lg py-2.5 text-[14px] font-semibold disabled:opacity-60"
                    style={{ border: `1px solid ${on ? 'var(--color-navy)' : 'var(--color-line)'}`, backgroundColor: on ? 'var(--color-navy)' : 'var(--color-white)', color: on ? 'var(--color-white)' : 'var(--color-text)' }}>
                    {o.label}
                  </button>
                )
              })}
            </div>
          </div>
        ))}
        <div className="flex items-center justify-between text-[13px] min-h-5">
          <button onClick={toDayCheckIn} className="font-semibold" style={{ color: 'var(--color-blue-text)' }}>Ill, injured or stressed?</button>
          {saving && score != null && <span className="data-value font-bold" style={{ color: scoreColor(score).text }}>Saving · {score}</span>}
        </div>
      </div>
    </div>,
    document.body,
  )
}
