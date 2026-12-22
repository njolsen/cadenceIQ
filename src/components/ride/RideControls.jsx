import { Flag, Minus, Pause, Play, Plus, SkipBack, SkipForward } from 'lucide-react'
import { RIDE } from '../../lib/ride/ride'
import { ctl, ctlStyle } from './rideStyle'

const icon = { size: 16, strokeWidth: 1.75 }
const START_HOLD = 120 // watts to hold when there's no power reading to start from

// The ride's buttons, the same under every view: pause, then a workout's steps, intensity and ERG,
// or a free ride's laps and the watts to hold (CIQ-228).
export default function RideControls({ ride }) {
  const { open, hold } = ride
  return (
    <div className="flex flex-wrap items-center gap-2">
      <button onClick={ride.togglePause} className={ctl} style={ctlStyle} aria-label={ride.paused ? 'Resume' : 'Pause'}>
        {ride.paused ? <Play {...icon} /> : <Pause {...icon} />}{ride.paused ? 'Resume' : 'Pause'}
      </button>
      {open ? (
        <>
          <button onClick={ride.newLap} className={ctl} style={ctlStyle}><Flag {...icon} /> Lap</button>
          {ride.canErg && hold == null && (
            <button onClick={() => ride.setHold(ride.live.power3s || START_HOLD)} className={ctl} style={ctlStyle} title="The trainer holds these watts whatever your cadence">Hold this power</button>
          )}
          {hold != null && (
            <span className="flex items-center gap-1">
              <button onClick={() => ride.setHold(hold - RIDE.HOLD_STEP)} className={ctl} style={ctlStyle} aria-label="Hold less"><Minus {...icon} /></button>
              <span className="data-value text-[14px] w-16 text-center" style={{ color: 'var(--color-white)' }} title="Held power">{hold} W</span>
              <button onClick={() => ride.setHold(hold + RIDE.HOLD_STEP)} className={ctl} style={ctlStyle} aria-label="Hold more"><Plus {...icon} /></button>
              <button onClick={() => ride.setHold(null)} className={ctl} style={ctlStyle}>Let go</button>
            </span>
          )}
        </>
      ) : (
        <>
          <button onClick={ride.back} className={ctl} style={ctlStyle} aria-label="Back a step"><SkipBack {...icon} /></button>
          <button onClick={ride.skip} className={ctl} style={ctlStyle} aria-label="Skip step"><SkipForward {...icon} /></button>
          <span className="flex items-center gap-1 ml-1">
            <button onClick={ride.easier} className={ctl} style={ctlStyle} aria-label="Easier"><Minus {...icon} /></button>
            <span className="data-value text-[14px] w-14 text-center" style={{ color: 'var(--color-white)' }} title="Intensity">{ride.bias}%</span>
            <button onClick={ride.harder} className={ctl} style={ctlStyle} aria-label="Harder"><Plus {...icon} /></button>
          </span>
          {ride.canErg && <button onClick={ride.toggleErg} className={ctl} style={ctlStyle} aria-pressed={ride.ergOn}>ERG {ride.ergOn ? 'on' : 'off'}</button>}
        </>
      )}
      <button onClick={ride.end} className={`${ctl} ml-auto`} style={ctlStyle}>End ride</button>
    </div>
  )
}
