import { Gauge, Play } from 'lucide-react'
import { useDevices } from '../../context/DevicesContext'
import { useStrava } from '../../context/StravaContext'
import DevicesCard from '../devices/DevicesCard'
import Logo from '../Logo'
import FuelSetup from './FuelSetup'
import RouteSetup from './RouteSetup'
import WorkoutShape from '../../sections/athlete/overview/WorkoutShape'
import { clock, startRide } from '../../lib/ride/ride'
import { trainerTestWorkout } from '../../lib/ride/trainerTest'
import { cleanMmol } from '../../lib/lactateTest'

const muted = { color: 'var(--color-text-muted)' }

// Before a ride (CIQ-199): connect the trainer and sensors, then Start ride. Starting a workout needs
// at least one connected device (a free ride doesn't: connect from its menu, CIQ-231); ERG needs a trainer that takes commands and an FTP. Fuel: FuelSetup.jsx
// (CIQ-226). lab = the switched-on lab test's LT1 / LT2 (CIQ-217). A free ride (workout.openEnded,
// CIQ-228) has no shape or length.
// lactate (CIQ-216) = { resting, onResting } on a lactate step test: an optional resting reading.
export default function RideSetup({ workout, length, ftp, fuel, lab = null, lactate = null, onFuel, onStart, onClose, route = null, onRoute }) {
  const { devices, support } = useDevices()
  const connected = Object.values(devices).some(d => d.state === 'connected')
  const trainer = devices.trainer
  const open = Boolean(workout.openEnded)
  const { status: strava, connect: connectStrava } = useStrava() ?? {}
  return (
    <div className="max-w-xl mx-auto w-full p-4 sm:p-6">
      <div className="mb-4"><Logo height={28} /></div>
      <div className="card p-5 space-y-4">
        <div className="flex items-start justify-between gap-3">
          <div>
            <p className="label">Ride indoors</p>
            <h2 className="text-lg font-semibold leading-snug">{workout.name || 'Bike workout'}</h2>
            {open && <p className="text-[13px]" style={muted}>No workout and no end time. Press Lap when you like, and hold a set power if your trainer takes ERG.</p>}
            {!open && <p className="data-value text-[13px]" style={muted}>{clock(length)}{workout.tss != null ? ` · ~${Math.round(workout.tss)} TSS` : ''}</p>}
          </div>
          <button onClick={onClose} className="btn-ghost text-[13px] px-3 py-1.5">Cancel</button>
        </div>
        {!open && <WorkoutShape blocks={workout.blocks} height={40} />}
        {workout.trainerTest && (
          <p className="text-[12px]" style={muted}>
            Sprints, a long steady block and a ramp, all in ERG, to see how your trainer keeps up. Ride it as it comes: no need to push or hold back. At the end you get a report to send with Feedback.
          </p>
        )}
        {open && (
          <div className="flex items-center justify-between gap-3 rounded-md px-3 py-2 text-[12px]" style={{ backgroundColor: 'rgb(var(--rgb-ink) / 0.04)' }}>
            <span style={muted}>Testing CadenceIQ on your trainer? Ride the {trainerTestWorkout().minutes}-minute trainer test and send its report.</span>
            <button onClick={() => startRide(trainerTestWorkout())} className="btn-ghost text-[12px] px-2.5 py-1 shrink-0 flex items-center gap-1.5">
              <Gauge size={14} strokeWidth={1.75} /> Trainer test
            </button>
          </div>
        )}

        <div className="pt-1" style={{ borderTop: 'var(--border)' }}>
          <p className="text-[13px] font-semibold pt-3">1. Connect your devices{open && <span className="font-normal" style={muted}> (now, or from the menu once you&apos;re in)</span>}</p>
        </div>
        <DevicesCard />

        {open && (
          <div className="pt-3" style={{ borderTop: 'var(--border)' }}>
            <RouteSetup route={route} onRoute={onRoute} />
          </div>
        )}

        <div className="pt-3" style={{ borderTop: 'var(--border)' }}>
          <FuelSetup fuel={fuel} lab={lab} onChange={onFuel} />
        </div>

        {lactate && (
          <div className="space-y-2 pt-3" style={{ borderTop: 'var(--border)' }}>
            <p className="text-[13px] font-semibold">Resting lactate (optional)</p>
            <div className="flex items-center gap-2">
              <input aria-label="Resting lactate" inputMode="decimal" autoComplete="off" placeholder="1.1"
                className="data-value w-20 rounded-md px-2 py-1.5 text-[14px] outline-none" style={{ border: 'var(--border)' }}
                onChange={e => lactate.onResting(cleanMmol(e.target.value))} />
              <span className="text-[13px]" style={muted}>mmol/L</span>
            </div>
            <p className="text-[12px]" style={muted}>A reading before the warm-up helps set your baseline. In each step&apos;s last minute the ride asks for that step&apos;s reading.</p>
          </div>
        )}

        <div className="space-y-2 pt-3" style={{ borderTop: 'var(--border)' }}>
          <p className="text-[13px] font-semibold">3. Ride</p>
          {!open && !(ftp > 0) && (
            <p className="text-[12px]" style={{ color: 'var(--color-medium-text)' }}>
              No FTP yet, so targets show as % of FTP and the trainer won't hold watts. Add your FTP in your profile to ride in ERG.
            </p>
          )}
          {!open && ftp > 0 && trainer?.state === 'connected' && trainer.control === false && (
            <p className="text-[12px]" style={muted}>This trainer doesn't take commands, so ride each step by feel with its target on screen.</p>
          )}
          {!open && ftp > 0 && trainer?.state === 'connected' && trainer.control && (
            <p className="text-[12px]" style={muted}>ERG is on: the trainer holds each step's watts. You can switch it off while riding.</p>
          )}
          {strava?.connected && strava.canUpload === false && (
            <p className="text-[12px] flex items-center gap-2 flex-wrap rounded-md px-3 py-2" style={{ backgroundColor: 'rgb(var(--rgb-medium) / 0.12)', color: 'var(--color-text)' }}>
              Strava can't take rides from CadenceIQ yet, so this one won't go there. Reconnect it first and leave every box ticked on Strava's page.
              <button onClick={connectStrava} className="btn-ghost text-[12px] px-2.5 py-1">Reconnect Strava</button>
            </p>
          )}
          <button onClick={onStart} disabled={!open && (!connected || !support.ok)}
            className="btn-primary w-full justify-center flex items-center gap-2 py-2.5 text-[14px] font-semibold disabled:opacity-50">
            <Play size={16} strokeWidth={1.75} /> Start ride
          </button>
          {!open && !connected && support.ok && <p className="text-[12px] text-center" style={muted}>Connect at least one device to start.</p>}
        </div>
      </div>
    </div>
  )
}
