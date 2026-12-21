import { useState } from 'react'
import { Check } from 'lucide-react'
import { useAuth } from '../../context/AuthContext'
import { todayIso } from '../../lib/dates'
import { cubicAt, fitCubic, LACTATE, labTestFrom, lactateResult } from '../../lib/lactateTest'
import { labChanged, saveLabTest } from '../../services/labTestsApi'

const muted = { color: 'var(--color-text-muted)' }
const W = 480, H = 220, PAD = { l: 34, r: 12, t: 12, b: 28 }

// The lactate curve: each reading as a dot, the fitted curve when there are enough readings, and
// LT1 / LT2 as dashed lines. Drawn in SVG with the palette's tokens.
function LactateCurve({ result }) {
  const pts = result.points
  const lo = pts[0].watts, hi = pts[pts.length - 1].watts
  const top = Math.max(LACTATE.OBLA + 1, Math.ceil(result.peak + 0.5))
  const x = w => PAD.l + (w - lo) / Math.max(1, hi - lo) * (W - PAD.l - PAD.r)
  const y = l => H - PAD.b - l / top * (H - PAD.t - PAD.b)
  const coef = fitCubic(pts)
  const curve = coef ? Array.from({ length: 41 }, (_, i) => lo + (hi - lo) * i / 40).map(w => `${x(w)},${y(Math.max(0, cubicAt(coef, w)))}`).join(' ') : null
  const marks = [['LT1', result.lt1], ['LT2', result.lt2]].filter(([, m]) => m)
  return (
    <svg viewBox={`0 0 ${W} ${H}`} className="w-full h-auto" role="img"
      aria-label={`Lactate curve: ${pts.map(p => `${p.watts} W ${p.lactate} mmol/L`).join(', ')}`}>
      {Array.from({ length: top + 1 }, (_, l) => l).filter(l => l % 2 === 0).map(l => (
        <g key={l}>
          <line x1={PAD.l} x2={W - PAD.r} y1={y(l)} y2={y(l)} stroke="var(--color-line)" strokeWidth="1" />
          <text x={PAD.l - 6} y={y(l) + 4} textAnchor="end" fontSize="11" fill="var(--color-text-muted)">{l}</text>
        </g>
      ))}
      {pts.map(p => <text key={p.watts} x={x(p.watts)} y={H - 8} textAnchor="middle" fontSize="11" fill="var(--color-text-muted)">{p.watts}</text>)}
      {marks.map(([label, m]) => (
        <g key={label}>
          <line x1={x(m.watts)} x2={x(m.watts)} y1={PAD.t} y2={H - PAD.b} stroke="var(--color-icon)" strokeDasharray="4 3" strokeWidth="1.5" />
          <text x={x(m.watts) + 4} y={PAD.t + 10} fontSize="11" fontWeight="600" fill="var(--color-text)">{label}</text>
        </g>
      ))}
      {curve && <polyline points={curve} fill="none" stroke="var(--color-blue)" strokeWidth="2" />}
      {!curve && <polyline points={pts.map(p => `${x(p.watts)},${y(p.lactate)}`).join(' ')} fill="none" stroke="var(--color-blue)" strokeWidth="2" />}
      {pts.map(p => <circle key={p.watts} cx={x(p.watts)} cy={y(p.lactate)} r="4" fill="var(--color-surface)" stroke="var(--color-blue)" strokeWidth="2" />)}
    </svg>
  )
}

function Threshold({ label, m, note }) {
  return (
    <div>
      <p className="text-[12px]" style={muted}>{label}</p>
      {m ? (
        <p className="data-value text-[22px] font-semibold">{m.watts}<span className="text-[13px] font-normal ml-1" style={muted}>W</span>
          {m.hr && <span className="text-[15px] font-medium ml-2">{m.hr}<span className="text-[13px] font-normal ml-1" style={muted}>bpm</span></span>}
        </p>
      ) : <p className="text-sm" style={muted}>Not reached</p>}
      {note && <p className="text-[12px]" style={muted}>{note}</p>}
    </div>
  )
}

// After a lactate step test (CIQ-216): LT1 and LT2 with watts and heart rate, the curve, and Save
// to My Lab (a lactate test from CadenceIQ, its readings kept with it). readings = { n: { watts,
// lactate, hr } }; resting = the reading before the test, if any.
export default function LactateResult({ readings, resting }) {
  const { user } = useAuth() ?? {}
  const result = lactateResult(Object.values(readings), resting)
  const [state, setState] = useState('idle')

  if (!result) {
    return (
      <div className="max-w-xl mx-auto w-full px-4 sm:px-6 pt-4 sm:pt-6">
        <div className="card p-5 space-y-1">
          <p className="section-title">Lactate step test</p>
          <p className="text-sm" style={muted}>Fewer than two readings were taken, so there&apos;s no result. The ride itself is below.</p>
        </div>
      </div>
    )
  }

  const save = async () => {
    setState('saving')
    try {
      await saveLabTest(user?.id, labTestFrom(result, todayIso()))
      labChanged()
      setState('saved')
    } catch {
      setState('error')
    }
  }

  return (
    <div className="max-w-xl mx-auto w-full px-4 sm:px-6 pt-4 sm:pt-6">
      <div className="card p-5 space-y-4">
        <div>
          <p className="label">Lactate step test</p>
          <h2 className="text-lg font-semibold">Your thresholds</h2>
        </div>
        <div className="grid grid-cols-2 gap-4">
          <Threshold label="LT1" m={result.lt1} note={`${LACTATE.LT1_RISE} mmol/L over your baseline of ${result.baseline}`} />
          <Threshold label="LT2" m={result.lt2}
            note={result.method === 'dmax' ? `Modified Dmax${result.obla ? ` · ${LACTATE.OBLA} mmol/L at ${result.obla.watts} W` : ''}` : result.method === 'obla' ? `${LACTATE.OBLA} mmol/L` : `Lactate never reached ${LACTATE.OBLA} mmol/L`} />
        </div>
        <LactateCurve result={result} />
        <div className="flex items-center gap-3 flex-wrap">
          {state !== 'saved' && (
            <button onClick={save} disabled={state === 'saving'} className="btn-primary disabled:opacity-50">
              {state === 'saving' ? 'Saving…' : 'Save to My Lab'}
            </button>
          )}
          {state === 'saved' && <p className="text-sm flex items-center gap-1.5" style={{ color: 'var(--color-good-text)' }}><Check size={15} strokeWidth={1.75} /> Saved to My Lab. Switch it on there to use it in your rides.</p>}
          {state === 'error' && <p className="text-sm" role="alert" style={{ color: 'var(--color-bad-text)' }}>Couldn&apos;t save it. Try again.</p>}
        </div>
        <p className="text-[12px]" style={muted}>Worked out here from your readings: nothing is sent anywhere until you save it.</p>
      </div>
    </div>
  )
}
