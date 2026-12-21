import { useMemo } from 'react'
import { createPortal } from 'react-dom'
import { X } from 'lucide-react'
import { useProfile } from '../../context/ProfileContext'
import useRide from './useRide'
import { hrZones } from '../../lib/hrZones'
import RideSetup from './RideSetup'
import RideDashboard from './RideDashboard'
import RideSummary from './RideSummary'

// The ride view (CIQ-199), full screen over the app: connect devices, ride, then the summary.
// workout = a planned bike workout ({ name, blocks, tss, date, id }).
export default function RideView({ workout, onClose }) {
  const { profile } = useProfile()
  const ftp = profile.ftp > 0 ? profile.ftp : null
  const { thresholdHr, maxHr, zones: powerZones } = profile
  const zones = useMemo(() => ({
    power: ftp ? powerZones : null,
    hr: hrZones({ thresholdHr, maxHr })?.zones ?? null,
  }), [ftp, powerZones, thresholdHr, maxHr])
  const ride = useRide(workout, ftp, zones)
  const riding = ride.started && !ride.done

  return createPortal(
    <div role="dialog" aria-label="Ride" className="fixed inset-0 z-[60] overflow-y-auto flex flex-col"
      style={{ backgroundColor: riding ? 'var(--color-navy)' : 'var(--color-bg)' }}>
      {riding && (
        <div className="flex items-center justify-between px-3 sm:px-6 pt-3">
          <p className="text-[13px] font-medium truncate" style={{ color: 'rgb(var(--rgb-white) / 0.62)' }}>{workout.name || 'Bike workout'}</p>
          <button onClick={ride.end} aria-label="End ride" className="w-8 h-8 rounded-full flex items-center justify-center"
            style={{ color: 'var(--color-white)', backgroundColor: 'rgb(var(--rgb-white) / 0.08)' }}>
            <X size={16} strokeWidth={1.75} />
          </button>
        </div>
      )}
      {!ride.started && <RideSetup workout={workout} length={ride.length} ftp={ftp} onStart={ride.start} onClose={onClose} />}
      {riding && <RideDashboard ride={ride} ftp={ftp} zones={zones} />}
      {ride.done && <RideSummary workout={workout} record={ride.record} ftp={ftp} onClose={onClose} />}
    </div>,
    document.body,
  )
}
