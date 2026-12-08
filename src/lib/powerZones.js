// Coggan-style 7-zone power model derived from FTP (watts). No FTP → null (no zones yet).
export function computeZones(ftp) {
  const f = Number(ftp)
  if (!(f > 0)) return null
  return [
    { id: 'z1', name: 'Z1', label: 'Active Recovery', low: 0,                        high: Math.round(f * 0.55), color: 'var(--zone-1)' },
    { id: 'z2', name: 'Z2', label: 'Endurance',       low: Math.round(f * 0.55) + 1, high: Math.round(f * 0.75), color: 'var(--zone-2)' },
    { id: 'z3', name: 'Z3', label: 'Tempo',           low: Math.round(f * 0.75) + 1, high: Math.round(f * 0.90), color: 'var(--zone-3)' },
    { id: 'z4', name: 'Z4', label: 'Threshold',       low: Math.round(f * 0.90) + 1, high: Math.round(f * 1.05), color: 'var(--zone-4)' },
    { id: 'z5', name: 'Z5', label: 'VO2 Max',         low: Math.round(f * 1.05) + 1, high: Math.round(f * 1.20), color: 'var(--zone-5)' },
    { id: 'z6', name: 'Z6', label: 'Anaerobic',       low: Math.round(f * 1.20) + 1, high: Math.round(f * 1.50), color: 'var(--zone-6)' },
    { id: 'z7', name: 'Z7', label: 'Neuromuscular',   low: Math.round(f * 1.50) + 1, high: null,                 color: 'var(--zone-7)' },
  ]
}
