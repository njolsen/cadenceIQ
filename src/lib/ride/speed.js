import { TRAINER } from './trainerMode.js'

// Road speed and distance in the ride view (CIQ-273), worked out from power, weight and gradient as
// if on the road: the watts push against gravity, rolling resistance and air, and what's left over
// speeds up the rider (so speed builds and fades with momentum). Pure; the numbers are TRAINER's.
//   m·v·dv/dt = P − v·(m g (sin θ + Crr cos θ) + ½ ρ CdA v²)

export const SPEED = { STEP_S: 0.1, MAX: 40 } // integration step; 40 m/s is 90 mph

// The speed (m/s) `seconds` after v, at these watts on this gradient, for a rider of riderKg.
export function advanceSpeed(v, watts, gradePct, riderKg, seconds = 1) {
  const m = (riderKg > 0 ? riderKg : TRAINER.DEFAULT_KG) + TRAINER.BIKE_KG
  const theta = Math.atan((Number(gradePct) || 0) / 100)
  const slope = m * TRAINER.G * (Math.sin(theta) + TRAINER.CRR * Math.cos(theta))
  const power = Math.max(0, Number(watts) || 0)
  let speed = Math.max(0, Number(v) || 0)
  for (let i = 0; i < Math.round(seconds / SPEED.STEP_S); i++) {
    const spare = power - speed * (slope + 0.5 * TRAINER.RHO * TRAINER.CDA * speed * speed)
    // In energy (v²), which stays finite from a standstill.
    speed = Math.min(SPEED.MAX, Math.sqrt(Math.max(0, speed * speed + 2 * spare * SPEED.STEP_S / m)))
  }
  return speed
}
