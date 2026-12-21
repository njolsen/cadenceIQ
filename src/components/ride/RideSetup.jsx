import { Play } from 'lucide-react'
import { useDevices } from '../../context/DevicesContext'
import { useStrava } from '../../context/StravaContext'
import DevicesCard from '../devices/DevicesCard'
import WorkoutShape from '../../sections/athlete/overview/WorkoutShape'
import { clock } from '../../lib/ride/ride'
import { cleanRate, FUEL, LAB_FUEL, perReminder } from '../../lib/ride/fueling'
import { cleanMmol } from '../../lib/lactateTest'

const muted = { color: 'var(--color-text-muted)' }

// Before a ride (CIQ-199): connect the trainer and sensors, then Start ride. Starting needs at
// least one connected device; ERG needs a trainer that takes commands and an FTP. Fuel (CIQ-212):
// the carbs an hour for this ride (fuel = fuelPlan() + rate), changed with onFuel(rate). lab =
// the switched-on lab test's LT1 / LT2 (CIQ-217), which the fuel follows unless a number is typed.
// lactate (CIQ-216) = { resting, onResting } on a lactate step test: an optional resting reading.
export default function RideSetup({ workout, length, ftp, fuel, lab = null, lactate = null, onFuel, onStart, onClose }) {
  const { devices, support } = useDevices()
  const connected = Object.values(devices).some(d => d.state === 'connected')
  const trainer = devices.trainer
  const { status: strava, connect: connectStrava } = useStrava() ?? {}
  return (
    <div className="max-w-xl mx-auto w-full p-4 sm:p-6">
      <div className="card p-5 space-y-4">
        <div className="flex items-start justify-between gap-3">
          <div>
            <p className="label">Ride indoors</p>
            <h2 className="text-lg font-semibold leading-snug">{workout.name || 'Bike workout'}</h2>
            <p className="data-value text-[13px]" style={muted}>{clock(length)}{workout.tss != null ? ` · ~${Math.round(workout.tss)} TSS` : ''}</p>
          </div>
          <button onClick={onClose} className="btn-ghost text-[13px] px-3 py-1.5">Cancel</button>
        </div>
        <WorkoutShape blocks={workout.blocks} height={40} />

        <div className="pt-1" style={{ borderTop: 'var(--border)' }}>
          <p className="text-[13px] font-semibold pt-3">1. Connect your devices</p>
        </div>
        <DevicesCard />

        <div className="space-y-2 pt-3" style={{ borderTop: 'var(--border)' }}>
          <p className="text-[13px] font-semibold">2. Fuel</p>
          <div className="flex items-center gap-2 flex-wrap">
            <label htmlFor="fuel-rate" className="text-[13px]">Carbs</label>
            <input id="fuel-rate" type="number" min="0" max={FUEL.MAX_RATE} step="5"
              className="data-value w-20 rounded-md px-2 py-1.5 text-[14px] outline-none"
              style={{ border: 'var(--border)' }}
              value={fuel.rate}
              onChange={e => { const r = cleanRate(e.target.value); if (r != null) onFuel(r) }} />
            <span className="text-[13px]" style={muted}>g an hour</span>
            {fuel.changed && <button onClick={() => onFuel(null)} className="text-[12px] underline" style={muted}>Reset</button>}
          </div>
          <p className="text-[12px]" style={muted}>
            {fuel.changed ? 'Your number for this ride.' : `${fuel.reason}.`}{' '}
            {fuel.rate > 0
              ? (fuel.source === 'lab' && !fuel.changed
                ? `A reminder every ${FUEL.EVERY_MIN} minutes of riding for what your riding called for.`
                : `A reminder every ${FUEL.EVERY_MIN} minutes of riding: about ${perReminder(fuel.rate)} g each.`)
              : 'No reminders.'}
          </p>
          {lab && (
            <p className="text-[12px] rounded-md px-3 py-2" style={{ backgroundColor: 'rgb(var(--rgb-blue) / 0.06)', color: 'var(--color-text)' }}>
              Your lab test{lab.date ? ` (${lab.date})` : ''}: {[lab.lt1 && `LT1 ${lab.lt1.watts} W${lab.lt1.hr ? ` · ${lab.lt1.hr} bpm` : ''}`, lab.lt2 && `LT2 ${lab.lt2.watts} W${lab.lt2.hr ? ` · ${lab.lt2.hr} bpm` : ''}`].filter(Boolean).join(', ')}.
              {fuel.source === 'lab' && !fuel.changed
                ? ` Carbs follow how you ride: ${LAB_FUEL.below} g an hour below LT1, ${LAB_FUEL.between} between, ${LAB_FUEL.above} above LT2.`
                : ' Both are marked on your zones while you ride.'}
            </p>
          )}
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
          {!(ftp > 0) && (
            <p className="text-[12px]" style={{ color: 'var(--color-medium-text)' }}>
              No FTP yet, so targets show as % of FTP and the trainer won't hold watts. Add your FTP in your profile to ride in ERG.
            </p>
          )}
          {ftp > 0 && trainer?.state === 'connected' && trainer.control === false && (
            <p className="text-[12px]" style={muted}>This trainer doesn't take commands, so ride each step by feel with its target on screen.</p>
          )}
          {ftp > 0 && trainer?.state === 'connected' && trainer.control && (
            <p className="text-[12px]" style={muted}>ERG is on: the trainer holds each step's watts. You can switch it off while riding.</p>
          )}
          {strava?.connected && strava.canUpload === false && (
            <p className="text-[12px] flex items-center gap-2 flex-wrap rounded-md px-3 py-2" style={{ backgroundColor: 'rgb(var(--rgb-medium) / 0.12)', color: 'var(--color-text)' }}>
              Strava can't take rides from CadenceIQ yet, so this one won't go there. Reconnect it first and leave every box ticked on Strava's page.
              <button onClick={connectStrava} className="btn-ghost text-[12px] px-2.5 py-1">Reconnect Strava</button>
            </p>
          )}
          <button onClick={onStart} disabled={!connected || !support.ok}
            className="btn-primary w-full justify-center flex items-center gap-2 py-2.5 text-[14px] font-semibold disabled:opacity-50">
            <Play size={16} strokeWidth={1.75} /> Start ride
          </button>
          {!connected && support.ok && <p className="text-[12px] text-center" style={muted}>Connect at least one device to start.</p>}
        </div>
      </div>
    </div>
  )
}
