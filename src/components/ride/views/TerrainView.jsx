import { useMemo } from 'react'
import Tile from '../Tile'
import Rider from './Rider'
import { dim } from '../rideStyle'
import { clock } from '../../../lib/ride/ride'
import { workGap } from '../../../lib/ride/trace'
import { ghostSpot, groundAt, groundPoints, riddenGround } from '../../../lib/ride/terrain'
import { zoneColor } from '../../../sections/athlete/calendar/workout-builder/workoutMath'

const W = 900, H = 340
const PX = 1.8                 // pixels a second: about 8 minutes across
const AT = 330                 // where the rider is
const FLOOR = H - 60, RISE = 170
const GHOST_PX = 170           // the ghost's furthest from the rider
const NO_FTP = 200             // watts drawn as 100% on a free ride without an FTP
const FAR = 0.18               // the far hills' share of the speed
const y = h => FLOOR - h * RISE
const line = (pts, px = PX) => pts.map(([t, h]) => `${(t * px).toFixed(1)},${y(h).toFixed(1)}`).join(' ')
const ridge = (width, base, size, k) => {
  const pts = []
  for (let i = -40; i <= width; i += 20) pts.push(`${i},${(base - size * (Math.sin(i / 97 + k) + 0.6 * Math.sin(i / 41 + k * 2) + 0.3 * Math.sin(i / 23))).toFixed(1)}`)
  return `${pts.join(' ')} ${width},${H} -40,${H}`
}
const slide = { transition: 'transform 1s linear' }

// The workout as hills that roll past (CIQ-229): the harder the step, the higher the ground, in its
// zone colour. The dashed rider is the plan: ahead when you've done less work than it asked for,
// behind when you've done more. A free ride draws the ground from your own power as you go.
export default function TerrainView({ ride, ftp }) {
  const { steps, t, open, trace, live, where, target } = ride
  const planned = useMemo(() => (open ? [] : steps.map(s => ({ id: s.id, v: s.v, pts: groundPoints(at => groundAt(steps, at), s.start, s.end) }))), [open, steps])
  const base = ftp > 0 ? ftp : NO_FTP
  const ridden = open ? riddenGround(trace, base) : []
  const heightAt = at => (open ? ridden[Math.min(ridden.length - 1, Math.max(0, Math.round(at)))] ?? 0 : groundAt(steps, at))
  const here = heightAt(t)
  const tilt = Math.max(-24, Math.min(24, -Math.atan2(y(heightAt(t - 6)) - y(heightAt(t + 6)), 12 * PX) * 180 / Math.PI))
  const gap = workGap(trace)
  const ghost = open ? null : ghostSpot(gap)
  const ghostT = t + (ghost ?? 0) * GHOST_PX / PX
  const far = 900 + ((open ? Math.ceil((t + 1) / 1800) * 1800 : ride.length) * PX * FAR)
  // The free ride's ground: what's been ridden in view, then level from here on.
  const from = Math.max(0, t - AT / PX - 10)
  const openLine = open ? [...groundPoints(heightAt, from, t), [t + W / PX, here]] : []
  const openColor = zoneColor((live.power3s ?? 0) / base)
  return (
    <>
      <div className="relative rounded-md overflow-hidden" style={{ backgroundColor: 'rgb(var(--rgb-blue) / 0.10)' }}>
        <svg viewBox={`0 0 ${W} ${H}`} preserveAspectRatio="xMidYMax slice" className="block w-full h-[280px] sm:h-[380px]" role="img"
          aria-label={ghost == null ? 'Terrain from your power' : `Terrain of the workout. ${gap >= 0 ? 'Ahead of' : 'Behind'} the plan by ${Math.abs(Math.round(gap))} kJ`}>
          <g style={{ ...slide, transform: `translateX(${-t * PX * FAR / 2}px)` }}><polygon points={ridge(far, 150, 34, 1)} fill="rgb(var(--rgb-white) / 0.04)" /></g>
          <g style={{ ...slide, transform: `translateX(${-t * PX * FAR}px)` }}><polygon points={ridge(far, 205, 26, 4)} fill="rgb(var(--rgb-white) / 0.05)" /></g>
          <g style={{ ...slide, transform: `translateX(${AT - t * PX}px)` }}>
            {!open && <rect x={-AT} width={AT} y={y(heightAt(0))} height={H} fill="rgb(var(--rgb-white) / 0.10)" />}
            {!open && <rect x={ride.length * PX} width={W} y={y(heightAt(ride.length))} height={H} fill="rgb(var(--rgb-white) / 0.10)" />}
            {planned.map(s => (
              <g key={s.id}>
                <polygon points={`${line(s.pts)} ${s.pts.at(-1)[0] * PX},${H} ${s.pts[0][0] * PX},${H}`} fill={zoneColor(s.v)} opacity="0.32" />
                <polyline points={line(s.pts)} fill="none" stroke={zoneColor(s.v)} strokeWidth="4" strokeLinejoin="round" />
              </g>
            ))}
            {!open && <g transform={`translate(${ride.length * PX}, ${y(heightAt(ride.length))})`}><path d="M0 0 V-46" stroke="var(--color-white)" strokeWidth="3" /><path d="M0 -46 H26 L19 -38 L26 -30 H0 Z" fill="var(--color-pink)" /></g>}
            {open && openLine.length > 1 && (
              <g>
                <polygon points={`${line(openLine)} ${openLine.at(-1)[0] * PX},${H} ${openLine[0][0] * PX},${H}`} fill={openColor} opacity="0.32" />
                <polyline points={line(openLine)} fill="none" stroke={openColor} strokeWidth="4" strokeLinejoin="round" />
              </g>
            )}
          </g>
          {ghost != null && (
            <g style={{ ...slide, transform: `translate(${AT + ghost * GHOST_PX}px, ${y(heightAt(ghostT)) - 2}px)` }}><Rider ghost /></g>
          )}
          <g style={{ ...slide, transform: `translate(${AT}px, ${y(here) - 2}px) rotate(${tilt.toFixed(1)}deg)` }}><Rider cadence={live.cadence ?? 0} /></g>
        </svg>
        <div className="absolute left-3 top-3 sm:left-4 sm:top-4">
          <p className="data-value font-semibold leading-none text-[44px] sm:text-[56px]" style={{ color: 'var(--color-white)' }}>
            {live.power3s != null ? Math.round(live.power3s) : '—'}<span className="text-[15px] font-normal ml-1" style={dim}>{target != null ? `/ ${target} W` : 'W'}</span>
          </p>
          <p className="text-[13px] mt-1" style={dim}>{open ? `Lap ${ride.lap + 1}` : where.next ? `${where.next.v > where.step.v ? 'Climb' : where.next.v < where.step.v ? 'Descent' : 'Next step'} in ${clock(where.left)}` : `Finish in ${clock(where.left)}`}</p>
        </div>
      </div>
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 sm:gap-3">
        {open ? <Tile label="Time" value={clock(t)} /> : <Tile label="Against the plan" value={gap == null ? null : Math.abs(Math.round(gap))} unit={gap == null ? null : gap >= 0 ? 'kJ ahead' : 'kJ behind'} />}
        <Tile label="Heart rate" value={live.hr ?? null} unit="bpm" />
        <Tile label="Cadence" value={live.cadence != null ? Math.round(live.cadence) : null} unit="rpm" />
        {open ? <Tile label="Target" value={target ?? 'None'} unit={target != null ? 'W' : null} /> : <Tile label="Time left" value={clock(ride.length - t)} />}
      </div>
    </>
  )
}
