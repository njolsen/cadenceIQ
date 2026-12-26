import { useEffect, useEffectEvent, useMemo, useState } from 'react'
import { createPortal } from 'react-dom'
import { useProfile } from '../../context/ProfileContext'
import { useAuth } from '../../context/AuthContext'
import { useLoad } from '../../hooks/useLoad'
import { loadRideTest } from '../../services/labTestsApi'
import { rideThresholds } from '../../lib/labTests'
import useRide from './useRide'
import useFuel from './useFuel'
import { FUEL, fuelPlan, labFuelPlan } from '../../lib/ride/fueling'
import { unlockSound } from '../../services/sound'
import { hrZones } from '../../lib/hrZones'
import RideSetup from './RideSetup'
import RideScreen from './RideScreen'
import TeamCar from './views/TeamCar'
import RideTopBar from './RideTopBar'
import RideMenu from './RideMenu'
import { savedView, saveView, VIEWS } from './views'
import TrainerTestReport from './TrainerTestReport'
import { isTrainerTest } from '../../lib/ride/trainerTest'
import RideSummary from './RideSummary'
import LactatePrompt from './LactatePrompt'
import LactateResult from './LactateResult'
import CpPrompt from './CpPrompt'
import CpResult from './CpResult'

// The ride view (CIQ-199), full screen over the app: connect devices, ride, then the summary.
// workout = a planned bike workout ({ name, blocks, tss, date, id, notes }) or FREE_RIDE (CIQ-228).
// Fueling (CIQ-226): on or off and the carbs an hour are the rider's, picked at setup; what's
// suggested comes from the plan's note, the switched-on lab test (CIQ-217, also LT1 / LT2 on the
// zone bars) or the rule. While riding: the view (CIQ-229, remembered on this browser; keys 1–4)
// and the menu for devices and the workout (CIQ-227).
// The lab's own tests ride here too: workout.lactate (CIQ-216) and workout.cp (CIQ-218, its efforts in workout.free, ridden without ERG).
export default function RideView({ workout, onClose }) {
  const { profile } = useProfile()
  const { user } = useAuth() ?? {}
  const labTest = useLoad(`ride-test|${user?.id ?? ''}`, () => loadRideTest(user?.id))
  const thr = labTest.status === 'ready' ? rideThresholds(labTest.value) : null
  const ftp = profile.ftp > 0 ? profile.ftp : null
  const { thresholdHr, maxHr, hrZoneCuts, zones: powerZones } = profile
  const zones = useMemo(() => ({
    power: ftp ? powerZones : null,
    hr: hrZones({ thresholdHr, maxHr, hrZoneCuts })?.zones ?? null,
    lt: thr,
  }), [ftp, powerZones, thresholdHr, maxHr, hrZoneCuts, thr])
  const [route, setRoute] = useState(null) // a free ride's .gpx (CIQ-305)
  const ride = useRide(workout, ftp, zones, { weightKg: profile.weight, route })
  // A ride on a route takes its name.
  const ridden = route ? { ...workout, name: route.name } : workout
  const riding = ride.started && !ride.done
  const suggested = workout.openEnded
    ? { rate: 0, source: 'none', reason: `For rides over ${FUEL.NONE_UNDER_MIN} minutes, 30 to 90 g an hour is usual` }
    : (thr && labFuelPlan(ride.steps, ftp, thr, ride.length)) || fuelPlan(workout, ride.steps, ride.length)
  const [picked, setPicked] = useState(null) // { on, rate } once the rider changes it
  const fuelSetup = { ...(picked ?? { on: suggested.rate > 0, rate: suggested.rate || FUEL.DEFAULT_RATE }), changed: picked != null, suggested }
  const fuel = useFuel(ride.seconds, fuelSetup.on ? fuelSetup.rate : 0, ride.length)
  const [view, setView] = useState(savedView)
  const [menu, setMenu] = useState(null) // the menu's open tab, or null
  const show = key => { setView(key); saveView(key) }
  const onKey = useEffectEvent(e => {
    const pick = VIEWS[Number(e.key) - 1]
    if (riding && !menu && pick && !e.metaKey && !e.ctrlKey && !e.altKey && !/^(INPUT|TEXTAREA|SELECT)$/.test(e.target.tagName)) show(pick.key)
  })
  useEffect(() => {
    const key = e => onKey(e)
    window.addEventListener('keydown', key)
    return () => window.removeEventListener('keydown', key)
  }, [])
  const start = () => { unlockSound(); ride.start() }
  // The lactate step test (CIQ-216): the readings by step, and a resting one from setup.
  const test = workout.lactate ?? null
  const [readings, setReadings] = useState({})
  const [resting, setResting] = useState(null)
  const addReading = (step, lactate) => setReadings(r => ({ ...r, [step.n]: { watts: step.watts, lactate, hr: ride.live.hr ?? null } }))

  return createPortal(
    <div role="dialog" aria-label="Ride" className="fixed inset-0 z-[60] overflow-y-auto flex flex-col"
      style={{ backgroundColor: riding ? 'var(--color-navy)' : 'var(--color-bg)' }}>
      {riding && <RideTopBar name={ridden.name || 'Bike workout'} view={view} open={ride.open} onView={show} onMenu={() => setMenu('devices')} onEnd={ride.end} />}
      {!ride.started && <RideSetup workout={workout} length={ride.length} ftp={ftp} fuel={fuelSetup} lab={thr} lactate={test && { resting, onResting: setResting }} onFuel={setPicked} onStart={start} onClose={onClose} route={route} onRoute={setRoute} />}
      {riding && (
        <div className="flex-1 min-h-0 overflow-y-auto">
          <RideScreen ride={ride} ftp={ftp} zones={zones} fuel={fuel} view={view} onMenu={() => setMenu('devices')}>
            {workout.cp && <CpPrompt protocol={workout.cp} where={ride.where} steps={ride.steps} byStep={ride.byStep} />}
            {test && <LactatePrompt protocol={test} where={ride.where} readings={readings} onReading={addReading} onEnd={() => ride.toStep(ride.steps.length - 1)} />}
          </RideScreen>
        </div>
      )}
      {riding && view === 'interval' && !ride.open && <TeamCar ride={ride} />}
      {riding && menu && <RideMenu ride={ride} ftp={ftp} tab={menu} onClose={() => setMenu(null)} />}
      {ride.done && test && <LactateResult readings={readings} resting={resting} />}
      {ride.done && workout.cp && <CpResult protocol={workout.cp} byStep={ride.byStep} />}
      {ride.done && isTrainerTest(workout) && <TrainerTestReport workout={workout} record={ride.record} />}
      {ride.done && <RideSummary workout={ridden} record={ride.record} fuel={fuel.totals} ftp={ftp} onClose={onClose} />}
    </div>,
    document.body,
  )
}
