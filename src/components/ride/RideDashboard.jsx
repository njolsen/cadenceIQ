import { Minus, Pause, Play, Plus, SkipBack, SkipForward } from 'lucide-react'
import RideProfile from './RideProfile'
import RideZones from './RideZones'
import RideFuel from './RideFuel'
import FuelReminder from './FuelReminder'
import { zoneIndex } from '../../lib/ride/rideZones'
import { clock, countdown, ergProblemText, rideSummary, stepLabel } from '../../lib/ride/ride'
import { zoneColor } from '../../sections/athlete/calendar/workout-builder/workoutMath'

const dim = { color: 'rgb(var(--rgb-white) / 0.62)' }
const shade = { backgroundColor: 'rgb(var(--rgb-white) / 0.06)' }

function Tile({ label, value, unit, big = false, accent, note = null }) {
  return (
    <div className="rounded-md px-3 py-2.5 flex flex-col" style={shade}>
      <span className="text-[12px]" style={dim}>{label}</span>
      <span className={`data-value font-semibold leading-none mt-1 ${big ? 'text-[56px] sm:text-[72px]' : 'text-[30px] sm:text-[36px]'}`}
        style={{ color: accent ?? 'var(--color-white)' }}>
        {value ?? '—'}{value != null && unit && <span className="text-[14px] font-normal ml-1" style={dim}>{unit}</span>}
      </span>
      {note && <span className="data-value text-[13px] mt-2" style={dim}>{note}</span>}
    </div>
  )
}

const ctl = 'flex items-center justify-center gap-1.5 rounded-md px-3 py-2 text-[13px] font-medium disabled:opacity-40'
const ctlStyle = { ...shade, color: 'var(--color-white)', border: '1px solid rgb(var(--rgb-white) / 0.14)' }

// The ride itself (CIQ-199): the numbers that matter, where you are in the workout and the
// controls. Drawn on navy, big enough to read from the saddle. zones = { power, hr } (CIQ-211); fuel = useFuel() (CIQ-212);
// children = a test's own panel under the fuel reminder (the lactate step test, CIQ-216).
export default function RideDashboard({ ride, ftp, zones, fuel, children }) {
  const { where, target, live, stats, steps, length, t } = ride
  // A free step (the critical power test's efforts, CIQ-218) has no target: it's all out, ERG off.
  const label = st => (ride.freeSteps.includes(st.index) ? 'all out, ERG off' : stepLabel(st, ftp, ride.bias))
  const sum = rideSummary(stats, ftp)
  const cd = countdown(steps, t)
  const step = where.step
  const hrAt = zoneIndex(zones.hr, live.hr) // Z1 stays white: its grey reads as switched off
  return (
    <div className="max-w-5xl mx-auto w-full p-3 sm:p-6 flex flex-col gap-3 sm:gap-4">
      {/* Where you are */}
      <div className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1">
        <p className="text-[15px] font-semibold" style={{ color: 'var(--color-white)' }}>
          Step {step ? step.index + 1 : '—'} of {steps.length}
          {step && <span className="ml-2 font-normal" style={dim}>{label(step)}</span>}
        </p>
        {where.next && <p className="text-[13px]" style={dim}>Next: {clock(where.next.dur)} {ride.freeSteps.includes(where.next.index) ? '' : 'at '}{label(where.next)}</p>}
      </div>

      <FuelReminder fuel={fuel} />
      {children}

      {ride.trainerLost && (
        <p role="status" className="rounded-md px-3 py-2 text-[13px]" style={{ backgroundColor: 'rgb(var(--rgb-medium) / 0.18)', color: 'var(--color-white)' }}>
          Lost the trainer, so the workout is paused. It carries on when the trainer reconnects.
        </p>
      )}
      {ride.ergProblem && (
        <p role="status" className="rounded-md px-3 py-2 text-[13px]" style={{ backgroundColor: 'rgb(var(--rgb-medium) / 0.18)', color: 'var(--color-white)' }}>
          {ergProblemText(ride.ergProblem)}
        </p>
      )}
      {ride.paused && !ride.trainerLost && <p role="status" className="text-[13px]" style={dim}>Paused</p>}
      {ride.coasting && <p role="status" className="text-[13px]" style={dim}>Paused at 0 W: the interval carries on when you pedal</p>}
      {cd != null && <p role="status" className="text-[15px] font-semibold" style={{ color: zoneColor(where.next.v) }}>Hard step in {cd}…</p>}

      {/* The numbers */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 sm:gap-3">
        <div className="col-span-2 row-span-2 grid">
          <Tile label="Power · 3 s" value={live.power3s != null ? Math.round(live.power3s) : null} unit="W" big
            accent={step ? zoneColor(live.power3s != null && ftp > 0 ? live.power3s / ftp : step.v) : undefined}
            note={live.power != null ? `Now ${Math.round(live.power)} W` : null} />
        </div>
        <Tile label={ride.ergActive ? 'Target (ERG)' : 'Target'} value={ride.free ? 'All out' : target ?? (step ? `${Math.round(step.v * ride.bias)}%` : null)} unit={target != null ? 'W' : null} />
        <Tile label="Interval left" value={step && !ride.done ? clock(where.left) : null} />
        <Tile label="Cadence" value={live.cadence != null ? Math.round(live.cadence) : null} unit="rpm" />
        <Tile label="Heart rate" value={live.hr ?? null} unit="bpm" accent={hrAt ? zones.hr[hrAt].color : undefined} />
        <Tile label="Time" value={clock(t)} />
        <Tile label="Time left" value={clock(length - t)} />
        <Tile label="Avg power" value={sum.avgPower} unit="W" />
        <Tile label="Avg heart rate" value={sum.avgHr} unit="bpm" />
      </div>

      {/* Where the numbers sit in the rider's zones (CIQ-211) */}
      <RideZones zones={zones} live={live} target={target} inZone={ride.inZone} />
      <RideFuel fuel={fuel} />

      {/* The workout */}
      <div className="rounded-md p-3" style={shade}>
        <RideProfile steps={steps} length={length} t={t} />
        <div className="flex justify-between text-[12px] mt-1 data-value" style={dim}>
          <span>{clock(t)}</span><span>{clock(length)}</span>
        </div>
      </div>

      {/* Controls */}
      <div className="flex flex-wrap items-center gap-2">
        <button onClick={ride.togglePause} className={ctl} style={ctlStyle} aria-label={ride.paused ? 'Resume' : 'Pause'}>
          {ride.paused ? <Play size={16} strokeWidth={1.75} /> : <Pause size={16} strokeWidth={1.75} />}{ride.paused ? 'Resume' : 'Pause'}
        </button>
        <button onClick={ride.back} className={ctl} style={ctlStyle} aria-label="Back a step"><SkipBack size={16} strokeWidth={1.75} /></button>
        <button onClick={ride.skip} className={ctl} style={ctlStyle} aria-label="Skip step"><SkipForward size={16} strokeWidth={1.75} /></button>
        <span className="flex items-center gap-1 ml-1">
          <button onClick={ride.easier} className={ctl} style={ctlStyle} aria-label="Easier"><Minus size={16} strokeWidth={1.75} /></button>
          <span className="data-value text-[14px] w-14 text-center" style={{ color: 'var(--color-white)' }} title="Intensity">{ride.bias}%</span>
          <button onClick={ride.harder} className={ctl} style={ctlStyle} aria-label="Harder"><Plus size={16} strokeWidth={1.75} /></button>
        </span>
        {ride.canErg && (
          <button onClick={ride.toggleErg} className={ctl} style={ctlStyle} aria-pressed={ride.ergOn}>
            ERG {ride.ergOn ? 'on' : 'off'}
          </button>
        )}
        <button onClick={ride.end} className={`${ctl} ml-auto`} style={ctlStyle}>End ride</button>
      </div>
    </div>
  )
}
