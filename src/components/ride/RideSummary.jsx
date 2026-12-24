import { useEffect, useState } from 'react'
import { Check, Download } from 'lucide-react'
import { useAuth } from '../../context/AuthContext'
import { clock } from '../../lib/ride/ride'
import { useProfile } from '../../context/ProfileContext'
import { distanceUnit, rideDistance, speedFromKmh, speedUnit } from '../../lib/units'
import { RECORD, longEnough, rideToFit, samplesSummary } from '../../lib/ride/rideRecord'
import { formatTss } from '../../lib/tss'
import { canSaveRides, downloadFit, saveIndoorRide } from '../../services/indoorRideApi'
import Logo from '../Logo'
import Confetti from './Confetti'
import StravaSend from './StravaSend'

const muted = { color: 'var(--color-text-muted)' }

function Stat({ label, value, unit }) {
  return (
    <div>
      <p className="text-[12px]" style={muted}>{label}</p>
      <p className="data-value text-[22px] font-semibold">{value ?? '—'}{value != null && unit && <span className="text-[13px] font-normal ml-1" style={muted}>{unit}</span>}</p>
    </div>
  )
}

// After a ride (CIQ-199): what was ridden. It's saved to the rider's rides at once (CIQ-200), so
// the calendar, readiness and the journal count it; a ride under a minute isn't. Download .fit
// gives the ride as a FIT file for Garmin Connect and the rest; with Strava connected, the saved
// ride goes there by itself (CIQ-208). fuel = { rate, target } from the ride (CIQ-226), kept with it.
// A ride long enough to save gets confetti (CIQ-230).
export default function RideSummary({ workout, record, fuel, ftp, onClose }) {
  const { user } = useAuth()
  const userId = user?.id ?? null
  const { profile: { units } } = useProfile()
  const samples = record?.samples ?? []
  const s = samplesSummary(samples, ftp)
  const [status, setStatus] = useState(() => (!longEnough(samples) ? 'short' : !canSaveRides(userId) ? 'local' : 'saving'))

  const save = () => saveIndoorRide(userId, { workout, ftp, fuel, ...record })
    .then(() => setStatus('saved'), () => setStatus('error'))
  useEffect(() => {
    if (status === 'saving') save()
    // Saves once when the summary opens; Retry saves again.
    // eslint-disable-next-line react-hooks/exhaustive-deps -- once per ride, not on every status change
  }, [])
  const retry = () => { setStatus('saving'); save() }

  return (
    <div className="max-w-xl mx-auto w-full p-4 sm:p-6">
      {status !== 'short' && <Confetti />}
      <div className="mb-4"><Logo height={28} /></div>
      <div className="card p-5 space-y-4">
        <div>
          <p className="label">Ride done</p>
          <h2 className="text-lg font-semibold">{workout.name || 'Bike workout'}</h2>
        </div>
        <div className="grid grid-cols-2 sm:grid-cols-3 gap-4">
          <Stat label="Time" value={clock(s.seconds)} />
          <Stat label="Distance" value={s.distanceM == null ? null : rideDistance(s.distanceM, units)} unit={distanceUnit(units)} />
          <Stat label="Avg speed" value={s.avgSpeed == null ? null : speedFromKmh(s.avgSpeed * 3.6, units).toFixed(1)} unit={speedUnit(units)} />
          <Stat label="Avg power" value={s.avgPower} unit="W" />
          <Stat label="Normalized power" value={s.np} unit="W" />
          <Stat label="TSS" value={s.seconds ? formatTss(s.tss, s.tssEstimated) : null} />
          <Stat label="Avg heart rate" value={s.avgHr} unit="bpm" />
          <Stat label="Avg cadence" value={s.avgCadence} unit="rpm" />
        </div>

        <div role="status" className="text-[13px]">
          {status === 'saving' && <p style={muted}>Saving to your rides…</p>}
          {status === 'saved' && (
            <p className="flex items-center gap-1.5" style={{ color: 'var(--color-good-text)' }}>
              <Check size={15} strokeWidth={1.75} /> Saved to your rides. It counts on the calendar, in readiness and in your journal.
            </p>
          )}
          {status === 'error' && (
            <p className="flex items-center gap-2 flex-wrap" style={{ color: 'var(--color-bad-text)' }}>
              Couldn't save this ride.
              <button onClick={retry} className="btn-ghost text-[13px] px-3 py-1">Retry</button>
            </p>
          )}
          {status === 'short' && <p style={muted}>Rides under {RECORD.MIN_SAVE_S / 60} minute of pedaling aren't saved.</p>}
          {status === 'local' && <p style={muted}>Sign in to save rides. You can still download this one.</p>}
        </div>
        {status === 'saved' && (
          <StravaSend auto externalId={String(record.startMs)} getFit={() => rideToFit({ startMs: record.startMs, samples, ftp })} />
        )}

        <div className="flex flex-col sm:flex-row gap-2">
          {samples.length > 0 && (
            <button onClick={() => downloadFit({ name: workout.name, startMs: record.startMs, samples, ftp })}
              className="btn-ghost flex-1 py-2.5 text-[14px] font-semibold flex items-center justify-center gap-2">
              <Download size={16} strokeWidth={1.75} /> Download .fit
            </button>
          )}
          <button onClick={onClose} className="btn-primary flex-1 py-2.5 text-[14px] font-semibold">Close</button>
        </div>
        <p className="text-[12px]" style={muted}>
          If a watch or bike computer recorded it too, that copy counts as the same ride, not a second one.
        </p>
      </div>
    </div>
  )
}
