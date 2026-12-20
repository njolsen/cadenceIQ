import { clock, rideSummary } from '../../lib/ride/ride'
import { formatTss } from '../../lib/tss'

const muted = { color: 'var(--color-text-muted)' }

function Stat({ label, value, unit }) {
  return (
    <div>
      <p className="text-[12px]" style={muted}>{label}</p>
      <p className="data-value text-[22px] font-semibold">{value ?? '—'}{value != null && unit && <span className="text-[13px] font-normal ml-1" style={muted}>{unit}</span>}</p>
    </div>
  )
}

// After a ride (CIQ-199): what was ridden. Saving it to the calendar comes with CIQ-200, so this
// says plainly that it isn't kept.
export default function RideSummary({ workout, stats, ftp, onClose }) {
  const s = rideSummary(stats, ftp)
  return (
    <div className="max-w-xl mx-auto w-full p-4 sm:p-6">
      <div className="card p-5 space-y-4">
        <div>
          <p className="label">Ride done</p>
          <h2 className="text-lg font-semibold">{workout.name || 'Bike workout'}</h2>
        </div>
        <div className="grid grid-cols-2 sm:grid-cols-3 gap-4">
          <Stat label="Time" value={clock(s.seconds)} />
          <Stat label="Avg power" value={s.avgPower} unit="W" />
          <Stat label="Normalized power" value={s.np} unit="W" />
          <Stat label="TSS" value={s.seconds ? formatTss(s.tss, s.tssEstimated) : null} />
          <Stat label="Avg heart rate" value={s.avgHr} unit="bpm" />
          <Stat label="Avg cadence" value={s.avgCadence} unit="rpm" />
        </div>
        <p className="text-[12px]" style={muted}>
          Rides done here aren't saved to your calendar yet; that's coming next. If a watch or bike computer recorded it too, it comes in from there as usual.
        </p>
        <button onClick={onClose} className="btn-primary w-full py-2.5 text-[14px] font-semibold">Close</button>
      </div>
    </div>
  )
}
