import { Flag, Minus, Pause, Play, Plus, SkipBack, SkipForward } from 'lucide-react'
import { useProfile } from '../../context/ProfileContext'
import { RIDE } from '../../lib/ride/ride'
import { TRAINER, gradeText } from '../../lib/ride/trainerMode'
import { speedFromKmh, speedUnit } from '../../lib/units'
import { ctl, ctlStyle, dim } from './rideStyle'

const icon = { size: 16, strokeWidth: 1.75 }
const START_HOLD = 120 // watts to hold when there's no power reading to start from
const on = { backgroundColor: 'var(--color-white)', color: 'var(--color-navy)', border: '1px solid var(--color-white)' }

// − value + for whatever the trainer is holding.
function Stepper({ less, more, onLess, onMore, title, width = 'w-16', children }) {
  return (
    <span className="flex items-center gap-1">
      <button onClick={onLess} className={ctl} style={ctlStyle} aria-label={less}><Minus {...icon} /></button>
      <span className={`data-value text-[14px] ${width} text-center leading-tight`} style={{ color: 'var(--color-white)' }} title={title}>{children}</span>
      <button onClick={onMore} className={ctl} style={ctlStyle} aria-label={more}><Plus {...icon} /></button>
    </span>
  )
}

// The gradient, with the road speed it gives at the rider's weight.
function Grade({ ride }) {
  const { profile } = useProfile()
  return (
    <Stepper less="Less steep" more="Steeper" title="Gradient" width="w-20"
      onLess={() => ride.setGrade(ride.grade - TRAINER.GRADE_STEP)} onMore={() => ride.setGrade(ride.grade + TRAINER.GRADE_STEP)}>
      {gradeText(ride.grade)}
      {ride.speedKmh != null && <span className="block text-[11px]" style={dim}>{speedFromKmh(ride.speedKmh, profile.units)} {speedUnit(profile.units)}</span>}
    </Stepper>
  )
}

// The ride's buttons, the same under every view: pause, then a workout's steps, intensity and ERG,
// or a free ride's laps and how the trainer is driven (CIQ-228; gradient and resistance CIQ-202):
// Free, ERG (held watts), Gradient or Resistance, each with − / +.
export default function RideControls({ ride }) {
  const { open, hold } = ride
  const modes = ride.modes ?? []
  const pick = key => (key === 'erg' ? ride.setMode('erg', ride.live.power3s || START_HOLD) : ride.setMode(key))
  return (
    <div className="flex flex-wrap items-center gap-2">
      <button onClick={ride.togglePause} className={ctl} style={ctlStyle} aria-label={ride.paused ? 'Resume' : 'Pause'}>
        {ride.paused ? <Play {...icon} /> : <Pause {...icon} />}{ride.paused ? 'Resume' : 'Pause'}
      </button>
      {open ? (
        <>
          <button onClick={ride.newLap} className={ctl} style={ctlStyle}><Flag {...icon} /> Lap</button>
          {modes.length > 0 && (
            <span role="group" aria-label="Trainer mode" className="flex items-center gap-1">
              {[{ key: 'free', label: 'Free', hint: 'The trainer leaves you to it' }, ...modes].map(m => (
                <button key={m.key} onClick={() => pick(m.key)} aria-pressed={ride.mode === m.key} title={m.hint}
                  className={ctl} style={ride.mode === m.key ? on : ctlStyle}>{m.label}</button>
              ))}
            </span>
          )}
          {ride.mode === 'erg' && hold != null && (
            <Stepper less="Hold less" more="Hold more" title="Held power" onLess={() => ride.setHold(hold - RIDE.HOLD_STEP)} onMore={() => ride.setHold(hold + RIDE.HOLD_STEP)}>{hold} W</Stepper>
          )}
          {ride.mode === 'gradient' && <Grade ride={ride} />}
          {ride.mode === 'resistance' && (
            <Stepper less="Less resistance" more="More resistance" title="Resistance (% of the trainer's range)"
              onLess={() => ride.setLevel(ride.level - TRAINER.LEVEL_STEP)} onMore={() => ride.setLevel(ride.level + TRAINER.LEVEL_STEP)}>{ride.level}%</Stepper>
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
          {ride.canErg && !ride.feel && <button onClick={ride.toggleErg} className={ctl} style={ctlStyle} aria-pressed={ride.ergOn}>ERG {ride.ergOn ? 'on' : 'off'}</button>}
          {ride.mode === 'gradient' && <><span className="text-[12px]" style={dim}>By feel</span><Grade ride={ride} /></>}
        </>
      )}
      <button onClick={ride.end} className={`${ctl} ml-auto`} style={ctlStyle}>End ride</button>
    </div>
  )
}
