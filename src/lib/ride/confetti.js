// The confetti at the end of a ride (CIQ-230): two bursts from the bottom corners, then a light fall.
// Pure: `random` is passed in, times in seconds, places in px; the drawing is components/ride/Confetti.jsx.
export const CONFETTI = {
  PER_SIDE: 90,
  FALLING: 60,
  LASTS_S: 5.5,
  FADE_S: 1.2,        // fades out over the last seconds
  GRAVITY: 620,       // px / s²
  DRAG: 0.9,          // how fast the sideways speed dies down (per s)
  FALL_MAX: 210,      // the fastest a piece flutters down, px / s
  SHAPES: ['strip', 'dot', 'ring'], // ring = a little chainring
}

// Every piece at the start, for a screen of w × h.
export function burst(w, h, colors, random) {
  const pick = list => list[Math.floor(random() * list.length)]
  const piece = p => ({
    size: 6 + random() * 7, spin: (random() - 0.5) * 12, turn: random() * 6.28, sway: random() * 6.28,
    color: pick(colors), shape: pick(CONFETTI.SHAPES), delay: 0, ...p,
  })
  const power = Math.min(1.25, Math.max(0.75, h / 850))
  const side = left => Array.from({ length: CONFETTI.PER_SIDE }, () => {
    const angle = (left ? -1 : 1) * (0.12 + random() * 0.65) // from straight up, inwards
    const speed = (620 + random() * 620) * power
    return piece({ x: left ? 0 : w, y: h, vx: -Math.sin(angle) * speed * Math.min(1, w / 700), vy: -Math.cos(angle) * speed, delay: random() * 0.35 })
  })
  const rain = Array.from({ length: CONFETTI.FALLING }, () => piece({ x: random() * w, y: -20, vx: 0, vy: 60 + random() * 80, delay: 0.8 + random() * 1.8 }))
  return [...side(true), ...side(false), ...rain]
}

// One piece `dt` seconds later (unchanged while it waits its turn).
export function move(p, dt) {
  if (p.delay > 0) return { ...p, delay: p.delay - dt }
  const vy = Math.min(CONFETTI.FALL_MAX, p.vy + CONFETTI.GRAVITY * dt)
  const vx = p.vx * Math.max(0, 1 - CONFETTI.DRAG * dt)
  const sway = p.sway + dt * 5
  return { ...p, vx, vy, sway, x: p.x + vx * dt + (vy > 0 ? Math.sin(sway) * 40 * dt : 0), y: p.y + vy * dt, turn: p.turn + p.spin * dt }
}

export const fadeAt = s => Math.max(0, Math.min(1, (CONFETTI.LASTS_S - s) / CONFETTI.FADE_S))
