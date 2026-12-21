import { useState } from 'react'
import { Check } from 'lucide-react'
import { useAuth } from '../../context/AuthContext'
import { todayIso } from '../../lib/dates'
import { CP, cpLabTest, cpResult, effortResult, warningText } from '../../lib/cpTest'
import { labChanged, saveLabTest } from '../../services/labTestsApi'

const muted = { color: 'var(--color-text-muted)' }

function Figure({ label, value, unit, note }) {
  return (
    <div>
      <p className="text-[12px]" style={muted}>{label}</p>
      <p className="data-value text-[22px] font-semibold">{value}<span className="text-[13px] font-normal ml-1" style={muted}>{unit}</span></p>
      {note && <p className="text-[12px]" style={muted}>{note}</p>}
    </div>
  )
}

// After a critical power test (CIQ-218): CP and W′ from the two efforts' average power, a note when
// W′ looks off, and Save to My Lab. byStep = useRide's per-step power totals.
export default function CpResult({ protocol, byStep }) {
  const { user } = useAuth() ?? {}
  const [short, long] = protocol.efforts.map(e => effortResult(byStep, e))
  const result = cpResult(short, long)
  const [state, setState] = useState('idle')

  if (result.error) {
    const why = result.error === 'missing'
      ? `Both efforts need at least ${Math.round(CP.MIN_RIDDEN * 100)}% of their time ridden to work out your CP.`
      : `The ${CP.SHORT_MIN}-minute effort has to be harder than the ${CP.LONG_MIN}-minute one to work out your CP.`
    return (
      <div className="max-w-xl mx-auto w-full px-4 sm:px-6 pt-4 sm:pt-6">
        <div className="card p-5 space-y-1">
          <p className="section-title">Critical power test</p>
          <p className="text-sm" style={muted}>{why} The ride itself is below.</p>
        </div>
      </div>
    )
  }

  const save = async () => {
    setState('saving')
    try {
      await saveLabTest(user?.id, cpLabTest(result, todayIso()))
      labChanged()
      setState('saved')
    } catch {
      setState('error')
    }
  }
  const warning = warningText(result.warning)

  return (
    <div className="max-w-xl mx-auto w-full px-4 sm:px-6 pt-4 sm:pt-6">
      <div className="card p-5 space-y-4">
        <div>
          <p className="label">Critical power test</p>
          <h2 className="text-lg font-semibold">Your critical power</h2>
        </div>
        <div className="grid grid-cols-2 gap-4">
          <Figure label="Critical power" value={result.cp} unit="W" note="What you can hold for a long time: close to your threshold" />
          <Figure label="W′" value={result.wPrimeKj} unit="kJ" note="Your reserve above CP for hard efforts" />
        </div>
        <p className="data-value text-[13px]" style={muted}>
          {CP.SHORT_MIN} min: {result.short.watts} W · {CP.LONG_MIN} min: {result.long.watts} W (average power)
        </p>
        {warning && <p className="text-sm" style={{ color: 'var(--color-medium-text)' }}>{warning}</p>}
        <div className="flex items-center gap-3 flex-wrap">
          {state !== 'saved' && (
            <button onClick={save} disabled={state === 'saving'} className="btn-primary disabled:opacity-50">
              {state === 'saving' ? 'Saving…' : 'Save to My Lab'}
            </button>
          )}
          {state === 'saved' && <p className="text-sm flex items-center gap-1.5" style={{ color: 'var(--color-good-text)' }}><Check size={15} strokeWidth={1.75} /> Saved to My Lab.</p>}
          {state === 'error' && <p className="text-sm" role="alert" style={{ color: 'var(--color-bad-text)' }}>Couldn&apos;t save it. Try again.</p>}
        </div>
        <p className="text-[12px]" style={muted}>Worked out here from your two efforts with the 2-parameter model: nothing is sent anywhere until you save it.</p>
      </div>
    </div>
  )
}
