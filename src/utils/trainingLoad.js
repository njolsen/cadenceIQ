// TSS = (hours × IF² × 100) where IF = normalized_power / FTP
// Mirrors api/utils.cjs:estTSS — keep the two in sync (they can't share a module directly
// because api/ is plain Node.js/CJS and can't import from src/).

export function estTSS(movingSecs, avgPower, ftp) {
  if (avgPower > 0 && ftp > 0) {
    const ifVal = avgPower / ftp
    return Math.round((movingSecs / 3600) * ifVal * ifVal * 100)
  }
  // Duration-based fallback — no power data; assumes an endurance-zone effort (~52 TSS/hr).
  return Math.round((movingSecs / 3600) * 52)
}

// Convenience wrapper for planned-workout segments: [{ dur: minutes, v: IF_fraction }, ...]
export function estTSSFromSegs(segs) {
  if (!segs) return 0
  return Math.round(segs.reduce((s, x) => s + (x.dur / 60) * x.v * x.v * 100, 0))
}
