// A short, soft chime for the ride view's reminders (CIQ-212), made with the Web Audio API (no
// sound file). Browsers only play sound after a tap, so unlockSound() runs on Start ride.
let ctx = null

export function unlockSound() {
  const Ctx = typeof window !== 'undefined' ? (window.AudioContext ?? window.webkitAudioContext) : null
  if (!Ctx) return
  try {
    ctx ??= new Ctx()
    ctx.resume?.().catch(() => {})
  } catch { ctx = null }
}

// Two rising notes, about half a second. Silent when sound isn't unlocked or supported.
export function chime() {
  if (!ctx) return
  try {
    const now = ctx.currentTime
    ;[660, 880].forEach((freq, i) => {
      const osc = ctx.createOscillator(), gain = ctx.createGain()
      osc.type = 'sine'
      osc.frequency.value = freq
      const at = now + i * 0.18
      gain.gain.setValueAtTime(0.0001, at)
      gain.gain.exponentialRampToValueAtTime(0.25, at + 0.02)
      gain.gain.exponentialRampToValueAtTime(0.0001, at + 0.3)
      osc.connect(gain).connect(ctx.destination)
      osc.start(at)
      osc.stop(at + 0.32)
    })
  } catch { /* no sound is fine */ }
}
