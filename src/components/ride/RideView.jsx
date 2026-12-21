import { useMemo, useState } from 'react'
import { createPortal } from 'react-dom'
import { X } from 'lucide-react'
import { useProfile } from '../../context/ProfileContext'
import { useAuth } from '../../context/AuthContext'
import { useLoad } from '../../hooks/useLoad'
import { loadRideTest } from '../../services/labTestsApi'
import { rideThresholds } from '../../lib/labTests'
import useRide from './useRide'
import useFuel from './useFuel'
import { domainOf, fuelPlan, labFuelPlan } from '../../lib/ride/fueling'
import { unlockSound } from '../../services/sound'
import { hrZones } from '../../lib/hrZones'
import RideSetup from './RideSetup'
import RideDashboard from './RideDashboard'
import RideSummary from './RideSummary'
import LactatePrompt from './LactatePrompt'
import LactateResult from './LactateResult'
import CpPrompt from './CpPrompt'
import CpResult from './CpResult'

// The ride view (CIQ-199), full screen over the app: connect devices, ride, then the summary.
// workout = a planned bike workout ({ name, blocks, tss, date, id, notes }). Fueling (CIQ-212): the
// carbs an hour from the plan's note or the rule (fuelPlan()), changeable at setup. With a lab
// test switched on for rides (CIQ-217): LT1 / LT2 on the zone bars, and the carbs follow the time
// below LT1 / between / above LT2 (labFuelPlan(), useFuel's lab), unless the rider types a number.
// The lab's own tests ride here too: workout.lactate (CIQ-216) and workout.cp (CIQ-218, its efforts in workout.free, ridden without ERG).
export default function RideView({ workout, onClose }) {
  const { profile } = useProfile()
  const { user } = useAuth() ?? {}
  const labTest = useLoad(`ride-test|${user?.id ?? ''}`, () => loadRideTest(user?.id))
  const thr = labTest.status === 'ready' ? rideThresholds(labTest.value) : null
  const ftp = profile.ftp > 0 ? profile.ftp : null
  const { thresholdHr, maxHr, zones: powerZones } = profile
  const zones = useMemo(() => ({
    power: ftp ? powerZones : null,
    hr: hrZones({ thresholdHr, maxHr })?.zones ?? null,
    lt: thr,
  }), [ftp, powerZones, thresholdHr, maxHr, thr])
  const ride = useRide(workout, ftp, zones)
  const riding = ride.started && !ride.done
  const ruleFuel = fuelPlan(workout, ride.steps, ride.length)
  const fuelFor = (thr && (labFuelPlan(ride.steps, ftp, thr, ride.length)
    ?? { ...ruleFuel, source: ruleFuel.rate > 0 ? 'lab' : ruleFuel.source, reason: ruleFuel.rate > 0 ? 'From your lab test: it follows how you ride' : ruleFuel.reason })) || ruleFuel
  const [rate, setRate] = useState(null)
  const fromLab = rate == null && fuelFor.source === 'lab'
  const fuel = useFuel(ride.t, rate ?? fuelFor.rate, fromLab ? { secs: ride.inDomain, domain: domainOf({ power: ride.live.power3s ?? ride.live.power, hr: ride.live.hr }, thr) } : null)
  const start = () => { unlockSound(); ride.start() }
  // The lactate step test (CIQ-216): the readings by step, and a resting one from setup.
  const test = workout.lactate ?? null
  const [readings, setReadings] = useState({})
  const [resting, setResting] = useState(null)
  const addReading = (step, lactate) => setReadings(r => ({ ...r, [step.n]: { watts: step.watts, lactate, hr: ride.live.hr ?? null } }))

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
      {!ride.started && <RideSetup workout={workout} length={ride.length} ftp={ftp} fuel={{ ...fuelFor, rate: rate ?? fuelFor.rate, changed: rate != null }} lab={thr} lactate={test && { resting, onResting: setResting }} onFuel={setRate} onStart={start} onClose={onClose} />}
      {riding && (
        <RideDashboard ride={ride} ftp={ftp} zones={zones} fuel={fuel}>
          {workout.cp && <CpPrompt protocol={workout.cp} where={ride.where} steps={ride.steps} byStep={ride.byStep} />}
          {test && <LactatePrompt protocol={test} where={ride.where} readings={readings} onReading={addReading} onEnd={() => ride.toStep(ride.steps.length - 1)} />}
        </RideDashboard>
      )}
      {ride.done && test && <LactateResult readings={readings} resting={resting} />}
      {ride.done && workout.cp && <CpResult protocol={workout.cp} byStep={ride.byStep} />}
      {ride.done && <RideSummary workout={workout} record={ride.record} fuel={fuel.totals} ftp={ftp} onClose={onClose} />}
    </div>,
    document.body,
  )
}
