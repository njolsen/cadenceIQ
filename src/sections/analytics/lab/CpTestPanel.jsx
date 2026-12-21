import { Play, X } from 'lucide-react'
import { startRide } from '../../../lib/ride/ride'
import { CP, cpProtocol, protocolText } from '../../../lib/cpTest'

const muted = { color: 'var(--color-text-muted)' }

// My Lab → Do a critical power test (CIQ-218): the protocol written out and Start the test, which
// opens the ride view with the test as the workout (`cp` on it: the efforts, ridden without ERG).
export default function CpTestPanel({ ftp, onClose }) {
  const p = cpProtocol()
  return (
    <div className="card p-5 space-y-3">
      <div className="flex items-start justify-between gap-3">
        <div>
          <p className="section-title">Critical power test</p>
          <p className="text-xs" style={muted}>
            On your trainer with power. Two all-out efforts, {CP.SHORT_MIN} and {CP.LONG_MIN} minutes; your CP and W′ come out at the end.
          </p>
        </div>
        <button onClick={onClose} aria-label="Close" className="p-1" style={muted}><X size={16} strokeWidth={1.75} /></button>
      </div>
      <ol className="text-sm space-y-1.5 list-decimal pl-5">
        {protocolText(p).map(line => <li key={line}>{line}</li>)}
      </ol>
      <p className="text-xs" style={muted}>
        {ftp > 0 ? 'The easy parts run in ERG from your FTP.' : 'Without an FTP the whole test is ridden by feel: the easy parts easy, the efforts all out.'}
        {' '}Rested legs give the truest numbers: do it after an easy day.
      </p>
      <button onClick={() => startRide({ id: 'cp-test', name: 'Critical power test', blocks: p.blocks, cp: p, free: p.free })}
        className="btn-primary inline-flex items-center gap-1.5">
        <Play size={15} strokeWidth={1.75} /> Start the test
      </button>
    </div>
  )
}
