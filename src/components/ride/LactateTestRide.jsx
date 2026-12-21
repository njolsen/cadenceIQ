import { useEffect, useMemo, useState } from 'react'
import { useDevices } from '../../context/DevicesContext'
import DevicesCard from '../devices/DevicesCard'
import { lactateProtocol, analyzeLactate, LACTATE_PROTOCOL } from '../../lib/lactateTest'
import { saveLabTest } from '../../services/labTestsApi'
import { todayIso } from '../../lib/dates'

const muted = { color: 'rgb(var(--rgb-white) / 0.65)' }
const panel = { background: 'rgb(var(--rgb-white) / 0.07)', border: '1px solid rgb(var(--rgb-white) / 0.12)' }
const fmt = seconds => `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, '0')}`

function Curve({ points }) {
  const all = points.filter(p => Number.isFinite(p.lactate))
  const maxX = Math.max(1, ...all.map(p => p.watts))
  const maxY = Math.max(4.5, ...all.map(p => p.lactate))
  const coords = all.map(p => `${32 + p.watts / maxX * 300},${145 - p.lactate / maxY * 115}`).join(' ')
  return <svg viewBox="0 0 350 170" role="img" aria-label="Lactate curve" className="w-full">
    {[0, 1, 2, 3, 4].map(y => <g key={y}><line x1="32" x2="332" y1={145 - y / maxY * 115} y2={145 - y / maxY * 115} stroke="currentColor" opacity=".15" /><text x="25" y={149 - y / maxY * 115} fontSize="9" textAnchor="end" fill="currentColor">{y}</text></g>)}
    <polyline points={coords} fill="none" stroke="#60a5fa" strokeWidth="2.5" />
    {all.map((p, i) => <circle key={i} cx={32 + p.watts / maxX * 300} cy={145 - p.lactate / maxY * 115} r="3.5" fill="#60a5fa" />)}
    <text x="182" y="165" fontSize="10" textAnchor="middle" fill="currentColor">Power (W)</text><text x="8" y="12" fontSize="9" fill="currentColor">mmol/L</text>
  </svg>
}

export default function LactateTestRide({ ftp, userId, onClose }) {
  const { devices, support, erg, releaseErg } = useDevices()
  const protocol = useMemo(() => lactateProtocol(ftp), [ftp])
  const [baseline, setBaseline] = useState('1.0')
  const [phase, setPhase] = useState('setup')
  const [elapsed, setElapsed] = useState(0)
  const [stepIndex, setStepIndex] = useState(-1)
  const [value, setValue] = useState('')
  const [points, setPoints] = useState([])
  const [hrSamples, setHrSamples] = useState([])
  const [stepHr, setStepHr] = useState(null)
  const [error, setError] = useState(null)
  const [saving, setSaving] = useState(false)
  const [failed, setFailed] = useState(false)
  const connected = devices.trainer?.state === 'connected'
  const strapConnected = devices.hr?.state === 'connected'
  const current = stepIndex < 0 ? null : protocol.steps[stepIndex]
  const target = phase === 'warmup' ? protocol.warmup.watts : current?.watts
  const duration = phase === 'warmup' ? protocol.warmup.seconds : current?.seconds
  const remaining = Math.max(0, (duration ?? 0) - elapsed)
  const liveHr = devices.hr?.reading?.hr ?? null
  const averageHr = hrSamples.length ? Math.round(hrSamples.reduce((sum, hr) => sum + hr, 0) / hrSamples.length) : null

  useEffect(() => { if (liveHr > 0 && (phase === 'warmup' || phase === 'step')) setHrSamples(samples => [...samples, liveHr]) }, [liveHr, phase])
  useEffect(() => {
    if (phase !== 'warmup' && phase !== 'step') return
    const id = setInterval(() => setElapsed(seconds => seconds + 1), 1000)
    return () => clearInterval(id)
  }, [phase])
  useEffect(() => {
    if ((phase === 'warmup' || phase === 'step') && target > 0) {
      erg(target)
      const id = setInterval(() => erg(target), 5000)
      return () => clearInterval(id)
    }
    releaseErg()
  }, [phase, target, erg, releaseErg])
  useEffect(() => () => releaseErg(), [releaseErg])
  useEffect(() => {
    if (phase === 'warmup' && elapsed >= protocol.warmup.seconds) {
      setStepIndex(0); setElapsed(0); setHrSamples([]); setPhase('step')
    } else if (phase === 'step' && duration && elapsed >= duration - LACTATE_PROTOCOL.promptSeconds) {
      setStepHr(averageHr); setElapsed(0); setValue(''); setError(null); setPhase('sample')
    }
  }, [phase, elapsed, duration, protocol.warmup.seconds, averageHr])

  const begin = () => {
    if (!Number.isFinite(Number(baseline)) || Number(baseline) < 0 || Number(baseline) > 4) {
      setError('Enter resting lactate between 0 and 4 mmol/L.')
      return
    }
    setError(null); setElapsed(0); setPhase('warmup')
  }
  const stopFailed = () => { setFailed(true); setPhase('results'); releaseErg() }
  const submitSample = event => {
    event.preventDefault()
    const lactate = Number(String(value).replace(',', '.'))
    if (!Number.isFinite(lactate) || lactate < 0 || lactate > 30) {
      setError('Enter a valid lactate value.')
      return
    }
    const next = [...points, { watts: current.watts, lactate, hr: stepHr }]
    setPoints(next); setHrSamples([]); setError(null)
    if (lactate >= 4 || stepIndex >= protocol.steps.length - 1) {
      setPhase('results'); releaseErg()
    } else {
      setStepIndex(index => index + 1); setElapsed(0); setPhase('step')
    }
  }
  const results = analyzeLactate(points, Number(baseline))
  async function save() {
    setSaving(true); setError(null)
    try {
      await saveLabTest(userId, {
        kind: 'lactate', source: 'self-test', date: todayIso(), name: 'Lactate step test', lab: 'CadenceIQ',
        notes: `Protocol: 10 min warm-up at 50% FTP; 4 min steps from 50% FTP in 5% increments. ${failed ? 'Stopped: unable to hold target.' : 'Stopped at 4 mmol/L or protocol limit.'} Curve: ${points.map(p => p.watts + ' W / ' + p.lactate + ' mmol/L / ' + (p.hr ?? '—') + ' bpm').join('; ')}`,
        results: {
          baseline: results.baseline,
          lt1Watts: results.lt1 ? Math.round(results.lt1.watts) : null,
          lt1Hr: results.lt1?.hr != null ? Math.round(results.lt1.hr) : null,
          lt2Watts: results.lt2 ? Math.round(results.lt2.watts) : null,
          lt2Hr: results.lt2?.hr != null ? Math.round(results.lt2.hr) : null,
          modifiedDmaxWatts: results.modifiedDmax ? Math.round(results.modifiedDmax.watts) : null,
          modifiedDmaxHr: results.modifiedDmax?.hr != null ? Math.round(results.modifiedDmax.hr) : null,
          peakLactate: results.peakLactate, curve: points
        }
      }, {})
      setPhase('saved')
    } catch (err) { setError(err.message) } finally { setSaving(false) }
  }

  return <div className="min-h-full max-w-3xl mx-auto w-full p-4 sm:p-6 space-y-4" style={{ backgroundColor: 'var(--color-navy)', color: 'var(--color-white)' }}>
    <div className="flex items-center justify-between"><div><p className="label">My Lab · Do a test</p><h2 className="text-xl font-semibold">Lactate step test</h2></div><button onClick={onClose} className="btn-ghost">Close</button></div>
    {phase === 'setup' && <div className="rounded-lg p-4 space-y-4" style={panel}>
      <p className="text-sm" style={muted}>10-minute warm-up at 50% FTP, then 4-minute steps starting at 50% FTP and increasing by 5% FTP. Enter resting lactate before starting. Stop at 4 mmol/L or when you cannot hold the step.</p>
      <label className="text-sm block">Resting lactate (mmol/L)<input value={baseline} onChange={e => setBaseline(e.target.value)} type="number" min="0" max="4" step=".1" className="block rounded px-3 py-2 text-black w-32 mt-1" /></label>
      <p className="text-sm" style={muted}>FTP {ftp} W · Warm-up {protocol.warmup.watts} W · First step {protocol.steps[0].watts} W · +{Math.round(ftp * .05)} W each step</p>
      <DevicesCard />
      {!connected && <p className="text-xs" style={muted}>Connect your smart trainer and heart-rate strap to run the test and calculate threshold HR.</p>}
      {error && <p role="alert" className="text-sm text-red-300">{error}</p>}
      <button onClick={begin} disabled={!connected || !strapConnected || !support.ok} className="btn-primary w-full justify-center">Start lactate test in ERG</button>
    </div>}
    {(phase === 'warmup' || phase === 'step') && <div className="rounded-lg p-5 space-y-4" style={panel}>
      <p className="text-sm" style={muted}>{phase === 'warmup' ? 'Warm-up' : `Step ${stepIndex + 1} of ${protocol.steps.length}`}</p>
      <div className="text-5xl font-semibold data-value">{target} W</div><p className="text-sm" style={muted}>ERG target · {phase === 'warmup' ? '50% FTP' : Math.round(current.pct * 100) + '% FTP'}</p>
      <div className="text-3xl data-value">{fmt(remaining)}</div><p className="text-sm" style={muted}>Heart rate: {liveHr ?? '—'} bpm</p>
      {phase === 'step' && <button onClick={stopFailed} className="btn-ghost">I can't hold this step</button>}
    </div>}
    {phase === 'sample' && <form onSubmit={submitSample} className="rounded-lg p-5 space-y-3" style={panel}>
      <h3 className="font-semibold">Step {stepIndex + 1} · enter lactate</h3><p className="text-sm" style={muted}>Target {current.watts} W · HR average {stepHr ?? '—'} bpm</p>
      <label className="block text-sm">Lactate (mmol/L)<input autoFocus type="number" min="0" max="30" step=".1" required value={value} onChange={e => setValue(e.target.value)} className="block rounded px-3 py-2 mt-1 text-black w-full" /></label>
      {error && <p role="alert" className="text-sm text-red-300">{error}</p>}<button className="btn-primary w-full justify-center">Save stage and continue</button>
    </form>}
    {(phase === 'results' || phase === 'saved') && <div className="rounded-lg p-4 space-y-4" style={panel}>
      <h3 className="font-semibold">{phase === 'saved' ? 'Saved to My Lab' : 'Lactate results'}</h3>
      <Curve points={[{ watts: 0, lactate: Number(baseline) }, ...points]} />
      <div className="grid grid-cols-2 sm:grid-cols-3 gap-3 text-sm">
        <p>LT1 <b className="block">{results.lt1 ? Math.round(results.lt1.watts) + ' W · ' + (results.lt1.hr != null ? Math.round(results.lt1.hr) + ' bpm' : 'HR —') : 'Not reached'}</b></p>
        <p>LT2 (4 mmol) <b className="block">{results.lt2 ? Math.round(results.lt2.watts) + ' W · ' + (results.lt2.hr != null ? Math.round(results.lt2.hr) + ' bpm' : 'HR —') : 'Not reached'}</b></p>
        <p>Modified Dmax <b className="block">{results.modifiedDmax ? Math.round(results.modifiedDmax.watts) + ' W' : 'Not available'}</b></p>
      </div>
      {error && <p role="alert" className="text-sm text-red-300">{error}</p>}
      {phase === 'results' && <button onClick={save} disabled={saving || !points.length} className="btn-primary w-full justify-center">{saving ? 'Saving…' : 'Save to My Lab'}</button>}
      <button onClick={onClose} className="btn-ghost w-full">Close</button>
    </div>}
  </div>
}
