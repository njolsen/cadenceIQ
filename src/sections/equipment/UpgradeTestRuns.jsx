import { useState } from 'react'
import { WIND } from './upgradeTest'
import { speedIn, speedUnit } from './upgradeGains.js'
import { KM_PER_MI } from '../../lib/units'

const muted = { color: 'var(--color-text-muted)' }
const SHOWN = 8
const day = iso => new Date(iso + 'T12:00:00').toLocaleDateString('en-US', { weekday: 'short', month: 'short', day: 'numeric' })
const clock = s => `${Math.floor(s / 60)}:${String(Math.round(s % 60)).padStart(2, '0')}`
const toF = c => Math.round(c * 9 / 5 + 32)
const fromF = f => (f - 32) * 5 / 9

// Tick which rides were runs of the test, before and after the change, with the wind and
// temperature. Once a run is ticked, rides that don't look like the course sit behind a link.
export default function UpgradeTestRuns({ candidates, runs, units, busy, onChange }) {
  const byRide = new Map(runs.map(r => [r.ride, r]))
  const toggle = (c, on) => onChange(on ? [...runs, { ride: c.id, side: c.side, wind: 'calm' }] : runs.filter(r => r.ride !== c.id))
  const edit = (id, patch) => onChange(runs.map(r => (r.ride === id ? { ...r, ...patch } : r)))

  return (
    <div className="grid md:grid-cols-2 gap-4">
      {['before', 'after'].map(side => (
        <Side key={side} side={side} list={candidates.filter(c => c.side === side)} byRide={byRide} hasRuns={runs.length > 0}
          units={units} busy={busy} onToggle={toggle} onEdit={edit} />
      ))}
    </div>
  )
}

function Side({ side, list, byRide, hasRuns, units, busy, onToggle, onEdit }) {
  const [all, setAll] = useState(false)
  const main = list.filter(c => c.picked || c.likeCourse || !hasRuns)
  const other = list.length - main.length
  const shown = all ? list : main.slice(0, SHOWN)
  const picked = list.filter(c => c.picked).length
  return (
    <section aria-label={`Runs ${side} the change`}>
      <p className="section-title">{side === 'before' ? 'Before the change' : 'After the change'} <span className="data-value font-normal" style={muted}>· {picked} run{picked === 1 ? '' : 's'}</span></p>
      {!list.length && <p className="text-[13px] mt-1" style={muted}>No outdoor rides on this bike {side === 'before' ? 'in the 8 weeks before' : 'since'} yet.</p>}
      <ul className="mt-1">
        {shown.map(c => (
          <Run key={c.id} c={c} run={byRide.get(c.id)} units={units} busy={busy} onToggle={onToggle} onEdit={onEdit} />
        ))}
      </ul>
      {(other > 0 || main.length > SHOWN) && (
        <button className="text-xs underline mt-1" style={muted} onClick={() => setAll(a => !a)}>
          {all ? 'Show fewer' : other > 0 ? `Show ${other} ride${other === 1 ? '' : 's'} unlike the course` : 'Show all'}
        </button>
      )}
    </section>
  )
}

function Run({ c, run, units, busy, onToggle, onEdit }) {
  const dist = units === 'metric' ? `${c.km.toFixed(1)} km` : `${(c.km / KM_PER_MI).toFixed(1)} mi`
  const temp = run?.tempC == null ? '' : units === 'metric' ? run.tempC : toF(run.tempC)
  return (
    <li className="py-2 text-[13px]" style={{ borderTop: 'var(--border)' }}>
      <label className="flex items-start gap-2 cursor-pointer">
        <input type="checkbox" className="mt-0.5" checked={Boolean(run)} disabled={busy} onChange={e => onToggle(c, e.target.checked)}
          aria-label={`Use the ride on ${day(c.date)} as a run`} />
        <span className="flex-1">
          <span className="font-medium">{day(c.date)}</span>
          <span className="data-value" style={muted}> · {dist} · {clock(c.seconds)} · {speedIn(c.kmh, units).toFixed(1)} {speedUnit(units)}{c.power ? ` · ${Math.round(c.power)} W` : ''}</span>
          {!c.likeCourse && <span className="block text-[11px]" style={muted}>Not like the course</span>}
        </span>
      </label>
      {run && (
        <div className="flex flex-wrap items-center gap-2 mt-1.5 pl-6">
          <select value={run.wind ?? ''} disabled={busy} aria-label="Wind" onChange={e => onEdit(c.id, { wind: e.target.value || null })}
            className="text-xs rounded px-2 py-1" style={{ border: 'var(--border)', backgroundColor: 'var(--color-surface)' }}>
            <option value="">Wind?</option>
            {WIND.map(w => <option key={w.value} value={w.value}>{w.label} wind</option>)}
          </select>
          <input type="number" inputMode="numeric" defaultValue={temp} key={temp} disabled={busy} aria-label={`Temperature in ${units === 'metric' ? '°C' : '°F'}`}
            placeholder="Temp" className="w-16 text-xs rounded px-2 py-1 data-value" style={{ border: 'var(--border)', backgroundColor: 'var(--color-surface)' }}
            onBlur={e => {
              const v = e.target.value === '' ? null : Number(e.target.value)
              const tempC = v == null ? null : units === 'metric' ? v : fromF(v)
              if (tempC !== run.tempC) onEdit(c.id, { tempC })
            }} />
          <span className="text-xs" style={muted}>{units === 'metric' ? '°C' : '°F'}</span>
        </div>
      )}
    </li>
  )
}
