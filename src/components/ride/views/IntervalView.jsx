import Tile from '../Tile'
import TargetGauge from './TargetGauge'
import TeamCar from './TeamCar'
import { dim, pctText, shade } from '../rideStyle'
import { clock, stepLabel } from '../../../lib/ride/ride'
import { carShout, intervalSet, isEffort } from '../../../lib/ride/intervals'
import { lapRows, segment } from '../../../lib/ride/trace'
import { zoneColor } from '../../../sections/athlete/calendar/workout-builder/workoutMath'

const R = 136, ROUND = 2 * Math.PI * R
const LAPS = 6 // laps listed under a free ride's current one

// Only the interval being ridden (CIQ-229): a ring that empties as it runs out, the time left and
// power inside it, a balance against the target and how this interval has gone so far. A workout
// says which interval of its set this is, and a team car drives by during an effort. On a free
// ride it's the lap: the ring goes round once a minute and the laps before it are listed.
export default function IntervalView({ ride, ftp }) {
  const { where, live, target, open } = ride
  const step = where.step
  const now = segment(ride.trace, ride.seg)
  const power = live.power3s != null ? Math.round(live.power3s) : null
  const share = open ? (now.seconds % 60) / 60 : step ? where.left / step.dur : 0
  const color = step ? zoneColor(step.v) : power != null && ftp > 0 ? zoneColor(power / ftp) : 'var(--color-blue)'
  const set = step && !open ? intervalSet(ride.steps, step.index) : null
  const effort = step && !open && !where.done && isEffort(ride.steps, step.index)
  const shout = effort ? carShout({ dur: step.dur, into: where.into, pick: step.index, last: set != null && set.n === set.of }) : null
  const laps = open ? lapRows(ride.trace).filter(l => l.n !== ride.lap + 1).slice(0, LAPS) : []
  const time = open ? clock(now.seconds) : clock(where.left)
  // h:mm:ss needs smaller figures to stay inside the ring.
  const big = time.length > 5 ? 'text-[52px] sm:text-[64px]' : 'text-[80px] sm:text-[96px]'
  const title = open ? `Lap ${ride.lap + 1}`
    : set ? (set.rest ? `Rest after ${set.n} of ${set.of}` : `Interval ${set.n} of ${set.of}`)
      : effort ? 'Effort' : 'Easy'
  return (
    <div className="grid gap-3 sm:gap-4 md:grid-cols-[1.2fr_1fr] items-stretch">
      <div className="rounded-md p-4 flex flex-col items-center gap-4" style={shade}>
        {set && (
          <div className="w-full flex flex-col items-center gap-2">
            <p className="data-value font-semibold text-[24px] leading-none" style={{ color: 'var(--color-white)' }}>{title}</p>
            <div className="flex w-full max-w-[340px] gap-1" aria-hidden="true">
              {Array.from({ length: set.of }, (_, i) => (
                <span key={i} className="h-2 flex-1 rounded-sm" style={{
                  backgroundColor: i + 1 < set.n || (set.rest && i + 1 === set.n) ? 'var(--color-blue)' : i + 1 === set.n ? 'var(--color-pink)' : 'rgb(var(--rgb-white) / 0.14)',
                }} />
              ))}
            </div>
          </div>
        )}
        <div className="relative w-full max-w-[340px] aspect-square" role="img"
          aria-label={open ? `${title}: ${clock(now.seconds)}` : `${title}: ${clock(where.left)} left`}>
          <svg viewBox="0 0 320 320" className="w-full h-full -rotate-90" aria-hidden="true">
            <circle cx="160" cy="160" r={R} fill="none" stroke="rgb(var(--rgb-white) / 0.10)" strokeWidth="16" />
            <circle cx="160" cy="160" r={R} fill="none" stroke={color} strokeWidth="16" strokeLinecap="round"
              strokeDasharray={ROUND} strokeDashoffset={ROUND * (1 - share)} className="motion-safe:transition-[stroke-dashoffset] duration-1000 ease-linear" />
          </svg>
          <div className="absolute inset-0 flex flex-col items-center justify-center text-center">
            {!set && <p className="text-[14px] font-medium" style={dim}>{title}</p>}
            <p className={`data-value font-semibold leading-none ${big}`} style={{ color: 'var(--color-white)' }}>{time}</p>
            <p className="data-value font-semibold leading-none mt-2 text-[34px]" style={{ color }}>
              {power ?? '—'}<span className="text-[15px] font-normal ml-1" style={dim}>{target != null ? `/ ${target} W` : 'W'}</span>
            </p>
          </div>
        </div>
        <TargetGauge power={live.power3s} target={target} />
        {effort && <div className="w-full"><TeamCar shout={shout} /></div>}
        {!open && where.next && (
          <p className="text-[14px]" style={dim}>
            Then <span className="font-semibold" style={{ color: 'var(--color-white)' }}>{clock(where.next.dur)}</span> {ride.freeSteps.includes(where.next.index) ? 'all out' : stepLabel(where.next, ftp, ride.bias)}
          </p>
        )}
      </div>
      <div className="flex flex-col gap-2 sm:gap-3">
        <div className="grid grid-cols-2 gap-2 sm:gap-3 flex-1">
          <Tile label={open ? 'Lap average' : 'This interval'} value={now.avgPower} unit="W avg" />
          {target != null || now.inRange != null
            ? <Tile label="On target" value={pctText(now.inRange)} unit="%" accent={now.inRange >= 0.8 ? 'var(--color-good)' : undefined} />
            : <Tile label="Highest" value={now.maxPower} unit="W" />}
          <Tile label="Heart rate" value={live.hr ?? null} unit="bpm" />
          <Tile label="Cadence" value={live.cadence != null ? Math.round(live.cadence) : null} unit="rpm" />
        </div>
        {open && (
          <div className="rounded-md p-3 text-[13px]" style={shade}>
            {laps.length ? (
              <table className="w-full data-value" aria-label="Laps">
                <tbody>
                  {laps.map(l => (
                    <tr key={l.n} style={{ color: 'var(--color-white)' }}>
                      <td className="py-0.5" style={dim}>Lap {l.n}</td><td className="text-right">{clock(l.seconds)}</td>
                      <td className="text-right">{l.avgPower ?? '—'} W</td><td className="text-right">{l.avgHr ?? '—'} bpm</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            ) : <p style={dim}>Press Lap to start a new one. Finished laps are listed here.</p>}
          </div>
        )}
      </div>
    </div>
  )
}
