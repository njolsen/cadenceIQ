import { Play, X } from 'lucide-react'
import { startRide } from '../../../lib/ride/ride'
import { LACTATE, lactateProtocol, protocolText } from '../../../lib/lactateTest'

const muted = { color: 'var(--color-text-muted)' }

// My Lab → Do a lactate step test (CIQ-216): the protocol set from the rider's FTP, written out
// with its steps, and Start the test, which opens the ride view with the test as the workout
// (`lactate` on it makes the ride ask for a reading near the end of each step).
export default function LactateTestPanel({ ftp, onClose }) {
  const p = lactateProtocol(ftp)
  return (
    <div className="card p-5 space-y-3">
      <div className="flex items-start justify-between gap-3">
        <div>
          <p className="section-title">Lactate step test</p>
          <p className="text-xs" style={muted}>On your trainer, with a lactate meter and strips. Your LT1 and LT2 come out at the end.</p>
        </div>
        <button onClick={onClose} aria-label="Close" className="p-1" style={muted}><X size={16} strokeWidth={1.75} /></button>
      </div>
      {!p ? (
        <p className="text-sm" style={{ color: 'var(--color-medium-text)' }}>
          Add your FTP in your profile first: the steps are set from it.
        </p>
      ) : (
        <>
          <ol className="text-sm space-y-1.5 list-decimal pl-5">
            {protocolText(p).map(line => <li key={line}>{line}</li>)}
          </ol>
          <div className="flex flex-wrap gap-1.5" aria-label="Steps">
            {p.steps.map(s => (
              <span key={s.n} className="data-value text-[12px] px-2 py-0.5 rounded" style={{ backgroundColor: 'rgb(var(--rgb-blue) / 0.08)', color: 'var(--color-text)' }}>
                {s.watts} W
              </span>
            ))}
          </div>
          <p className="text-xs" style={muted}>
            About {LACTATE.WARMUP_MIN + p.steps.length * LACTATE.STEP_MIN + LACTATE.COOLDOWN_MIN} minutes in all if you ride every step. Most riders stop a few steps before the last.
            The readings stay on this device until you save the result to My Lab.
          </p>
          <button onClick={() => startRide({ id: 'lactate-test', name: 'Lactate step test', blocks: p.blocks, lactate: p })}
            className="btn-primary inline-flex items-center gap-1.5">
            <Play size={15} strokeWidth={1.75} /> Start the test
          </button>
        </>
      )}
    </div>
  )
}
