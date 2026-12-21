import { useState } from 'react'
import { Droplet } from 'lucide-react'
import { clock } from '../../lib/ride/ride'
import { cleanMmol, LACTATE, testStep } from '../../lib/lactateTest'

const dim = { color: 'rgb(var(--rgb-white) / 0.62)' }
const btn = 'rounded-md px-3 py-1.5 text-[13px] font-medium'
const ghost = { color: 'var(--color-white)', border: '1px solid rgb(var(--rgb-white) / 0.24)' }

// The lactate step test in the ride (CIQ-216): in a step's last minute it asks for that step's
// reading (heart rate taken from the strap as it's saved), lists the readings so far, and from
// LACTATE.STOP_MMOL offers End test and cool down (onEnd). A step's reading can still be typed once the next has begun.
// protocol = lactateProtocol(); readings = { n: { watts, lactate, hr } }; onReading(step, mmol).
export default function LactatePrompt({ protocol, where, readings, onReading, onEnd }) {
  const step = testStep(protocol, where.step?.index ?? -1)
  const prev = testStep(protocol, (where.step?.index ?? 0) - 1)
  // The step to ask about: this one in its last minute, else the one before if it has no reading yet.
  const asking = step && where.left <= LACTATE.ASK_S && !readings[step.n] ? step
    : prev && !readings[prev.n] && where.into < LACTATE.ASK_S * 2 ? prev : null
  const [typed, setTyped] = useState('')
  const mmol = cleanMmol(typed)
  const last = Object.values(readings).sort((a, b) => b.watts - a.watts)[0]
  const pastStop = last?.lactate >= LACTATE.STOP_MMOL

  const save = e => {
    e.preventDefault()
    if (mmol == null) return
    onReading(asking, mmol)
    setTyped('')
  }

  return (
    <div className="rounded-md px-3 py-2.5 space-y-2" style={{ backgroundColor: 'rgb(var(--rgb-white) / 0.06)' }}>
      <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
        <Droplet size={16} strokeWidth={1.75} style={{ color: 'var(--color-white)' }} />
        <p className="text-[13px] font-medium" style={{ color: 'var(--color-white)' }}>
          Lactate test{step ? `: test step ${step.n} of ${protocol.steps.length} at ${step.watts} W` : where.step?.index === 0 ? ': warm-up' : ''}
        </p>
        {step && !asking && !readings[step.n] && (
          <p className="data-value text-[12px]" style={dim}>Reading in {clock(Math.max(0, where.left - LACTATE.ASK_S))}</p>
        )}
      </div>

      {asking && (
        <form onSubmit={save} role="alert" className="rounded-md px-3 py-2.5 flex flex-wrap items-center gap-2"
          style={{ backgroundColor: 'rgb(var(--rgb-blue) / 0.22)', border: '1px solid rgb(var(--rgb-blue) / 0.5)' }}>
          <label htmlFor="lactate-reading" className="text-[15px] font-semibold flex-1 min-w-[12rem]" style={{ color: 'var(--color-white)' }}>
            Take your reading for step {asking.n} ({asking.watts} W)
          </label>
          <input id="lactate-reading" inputMode="decimal" autoComplete="off" value={typed} onChange={e => setTyped(e.target.value)}
            className="data-value w-20 rounded-md px-2 py-1.5 text-[15px] outline-none" placeholder="mmol/L"
            style={{ backgroundColor: 'var(--color-surface)', color: 'var(--color-text)' }} />
          <span className="text-[13px]" style={dim}>mmol/L</span>
          <button type="submit" disabled={mmol == null} className={`${btn} disabled:opacity-50`} style={{ backgroundColor: 'var(--color-blue)', color: 'var(--color-white)' }}>Save</button>
        </form>
      )}

      {Object.keys(readings).length > 0 && (
        <p className="data-value text-[12px]" style={dim} aria-label="Readings">
          {Object.values(readings).sort((a, b) => a.watts - b.watts).map(r => `${r.watts} W ${r.lactate.toFixed(1)}${r.hr ? ` (${r.hr} bpm)` : ''}`).join(' · ')}
        </p>
      )}

      {pastStop && (
        <p className="text-[13px] flex flex-wrap items-center gap-2" style={{ color: 'var(--color-white)' }}>
          {last.lactate.toFixed(1)} mmol/L: you can stop now, or ride one more step for a better LT2.
          <button onClick={onEnd} className={btn} style={ghost}>End test and cool down</button>
        </p>
      )}
    </div>
  )
}
