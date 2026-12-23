import { Bike, Gauge, HeartPulse, RotateCw } from 'lucide-react'
import { isStale } from '../../lib/ble/devices'
import { speedFromKmh, speedUnit } from '../../lib/units'

const ICONS = { bike: Bike, heart: HeartPulse, gauge: Gauge, cadence: RotateCw }
const muted = { color: 'var(--color-text-muted)' }
const pill = {
  blue: { backgroundColor: 'rgb(var(--rgb-blue) / 0.10)', color: 'var(--color-blue-text)', border: '0.5px solid rgb(var(--rgb-blue) / 0.25)' },
  ghost: { color: 'var(--color-text-muted)', border: 'var(--border)' },
}

// What a connected device says, in words (CIQ-198).
function stateLine(d) {
  if (d.state === 'connecting') return { text: 'Connecting…' }
  if (d.state === 'reconnecting') return { text: 'Connection dropped · reconnecting…', tone: 'medium' }
  if (d.state === 'lost') return { text: 'Lost the connection', tone: 'bad' }
  if (d.dropped) return { text: 'Reconnected', tone: 'good' }
  return { text: 'Connected', tone: 'good' }
}
const TONE = { good: 'var(--color-good-text)', medium: 'var(--color-medium-text)', bad: 'var(--color-bad-text)' }

// The numbers a kind shows, from its latest reading.
function numbers(kind, r, units) {
  const out = []
  if (kind === 'trainer' || kind === 'power') out.push({ label: 'Power', value: r?.power, unit: 'W' })
  out.push(...(kind === 'hr' ? [] : [{ label: 'Cadence', value: r?.cadence != null ? Math.round(r.cadence) : null, unit: 'rpm' }]))
  if (kind === 'trainer') out.push({ label: 'Speed', value: r?.speedKmh != null ? speedFromKmh(r.speedKmh, units) : null, unit: speedUnit(units) })
  if (kind === 'hr' || r?.hr != null) out.push({ label: 'Heart rate', value: r?.hr, unit: 'bpm' })
  return out
}

// One kind of device in the ride view's Trainer and sensors: what it is, its state, live numbers and
// Connect / Disconnect. device: useDevices().devices[kind] or undefined; saved: the remembered
// one; now: for staleness (ticks each second); children: more under it (the trainer's calibration, CIQ-202).
export default function DeviceRow({ kind, device, saved, now, units, onConnect, onRetry, onDisconnect, onForget, children }) {
  const Icon = ICONS[kind.icon] ?? Bike
  const live = Boolean(device?.state)
  const line = live ? stateLine(device) : null
  const stale = !live || device.state !== 'connected' || isStale(device.at, now)
  const reading = stale ? null : device.reading

  return (
    <li aria-label={kind.name} className="rounded-lg p-4" style={{ border: 'var(--border)', backgroundColor: live ? 'rgb(var(--rgb-blue) / 0.03)' : 'var(--color-surface)' }}>
      <div className="flex items-start gap-3">
        <span className="w-9 h-9 rounded flex items-center justify-center shrink-0" aria-hidden="true"
          style={{ backgroundColor: live ? 'rgb(var(--rgb-blue) / 0.10)' : 'rgb(var(--rgb-ink) / 0.05)', color: live ? 'var(--color-blue-text)' : 'var(--color-icon)' }}>
          <Icon size={18} strokeWidth={1.75} />
        </span>
        <div className="flex-1 min-w-0">
          <p className="text-sm font-semibold">{kind.name}</p>
          {live
            ? <p className="text-[12px] leading-snug truncate">{device.name}</p>
            : <p className="text-[12px] leading-snug" style={muted}>{kind.hint}</p>}
          {line && <p className="text-[11px] mt-1" style={{ color: TONE[line.tone] ?? 'var(--color-text-muted)' }}>{line.text}</p>}
          {live && kind.key === 'trainer' && device.features && !device.features.erg && (
            <p className="text-[11px] mt-1" style={{ color: 'var(--color-medium-text)' }}>This trainer can&rsquo;t hold a set power (ERG), so workouts will ride on resistance.</p>
          )}
        </div>
        <div className="flex flex-col items-end gap-1.5 shrink-0">
          {!live && saved && (
            <button onClick={() => onConnect(kind.key, { again: true })} className="min-h-[36px] text-[12px] px-3 rounded font-semibold max-w-[160px] truncate" style={pill.blue}>
              Connect {saved.name}
            </button>
          )}
          {!live && (
            <button onClick={() => onConnect(kind.key)} className="min-h-[32px] text-[12px] px-3 rounded font-semibold" style={saved ? pill.ghost : pill.blue}>
              {saved ? 'Another' : 'Connect'}
            </button>
          )}
          {live && device.state === 'lost' && (
            <button onClick={() => onRetry(kind.key)} className="min-h-[32px] text-[12px] px-3 rounded font-semibold" style={pill.blue}>Connect again</button>
          )}
          {live && <button onClick={() => onDisconnect(kind.key)} className="min-h-[32px] text-[12px] px-3 rounded font-medium" style={pill.ghost}>Disconnect</button>}
          {!live && saved && (
            <button onClick={() => onForget(kind.key)} className="text-[11px] underline" style={muted}>Forget</button>
          )}
        </div>
      </div>

      {live && (
        <dl className="mt-3 pt-3 grid grid-cols-4 gap-2" style={{ borderTop: 'var(--border)' }}>
          {numbers(kind.key, reading, units).map(n => (
            <div key={n.label}>
              <dt className="text-[11px]" style={muted}>{n.label}</dt>
              <dd className="data-value text-base font-semibold">
                {n.value ?? '—'}{n.value != null && <span className="text-[11px] font-normal ml-0.5" style={muted}>{n.unit}</span>}
              </dd>
            </div>
          ))}
        </dl>
      )}

      {children}

      {device?.error && <p role="alert" className="text-xs rounded px-3 py-2 mt-3" style={{ backgroundColor: 'rgb(var(--rgb-bad) / 0.08)', color: 'var(--color-bad-text)' }}>{device.error}</p>}
    </li>
  )
}
