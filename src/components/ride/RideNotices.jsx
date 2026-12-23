import { useDevices } from '../../context/DevicesContext'
import { dim } from './rideStyle'
import { countdown, ergProblemText } from '../../lib/ride/ride'
import { zoneColor } from '../../sections/athlete/calendar/workout-builder/workoutMath'

const amber = { backgroundColor: 'rgb(var(--rgb-medium) / 0.18)', color: 'var(--color-white)' }

// What the rider needs to know right now, above any view: why the clock isn't running, a trainer
// that won't take ERG, a hard step about to start, the trainer asking for (or doing) a calibration (CIQ-202).
export default function RideNotices({ ride, onMenu }) {
  const cd = ride.open ? null : countdown(ride.steps, ride.t)
  const { devices } = useDevices()
  const asked = devices.trainer?.state === 'connected' && devices.trainer.calibration?.step === 'requested'
  return (
    <>
      {ride.trainerLost && (
        <p role="status" className="rounded-md px-3 py-2 text-[13px]" style={amber}>
          Lost the trainer, so the {ride.open ? 'ride' : 'workout'} is paused. It carries on when the trainer reconnects.{' '}
          <button onClick={onMenu} className="underline font-medium">Devices</button>
        </p>
      )}
      {ride.noDevice && !ride.trainerLost && (
        <p role="status" className="rounded-md px-3 py-2 text-[13px]" style={amber}>
          {ride.open && ride.seconds === 0 ? 'No device is connected yet. The clock starts when you connect one and pedal.' : 'No device is connected, so the ride is paused.'} <button onClick={onMenu} className="underline font-medium">Connect one</button>
        </p>
      )}
      {asked && (
        <p role="status" className="rounded-md px-3 py-2 text-[13px]" style={amber}>
          Your trainer asks to be calibrated. <button onClick={onMenu} className="underline font-medium">Calibrate</button>
        </p>
      )}
      {ride.calibrating && <p role="status" className="rounded-md px-3 py-2 text-[13px]" style={amber}>Calibrating: the trainer takes no target until it&apos;s done. Follow its steps in <button onClick={onMenu} className="underline font-medium">Devices</button>.</p>}
      {ride.ergProblem && <p role="status" className="rounded-md px-3 py-2 text-[13px]" style={amber}>{ergProblemText(ride.ergProblem)}</p>}
      {ride.paused && !ride.trainerLost && <p role="status" className="text-[13px]" style={dim}>Paused</p>}
      {ride.coasting && <p role="status" className="text-[13px]" style={dim}>Paused at 0 W: the {ride.open ? 'clock' : 'interval'} carries on when you pedal</p>}
      {cd != null && <p role="status" className="text-[15px] font-semibold" style={{ color: zoneColor(ride.where.next.v) }}>Hard step in {cd}…</p>}
    </>
  )
}
