import { useState } from 'react'
import { useProfile } from '../../context/ProfileContext'
import { distanceUnit, distanceFromDisplay } from '../../lib/units'
import { todayIso } from '../../lib/dates'
import { BIKE_TYPES, EQUIPMENT_TYPES, TYPE_COLORS, TYPE_PLACEHOLDERS, TYPE_DESCS } from './garageData'

// Pick a type, name and starting odometer for a new bike or piece of equipment.
export default function AddBikeModal({ group, onAdd, onClose }) {
  const types = group === 'Bikes' ? BIKE_TYPES : EQUIPMENT_TYPES
  const [type,  setType]  = useState(types[0])
  const [name,  setName]  = useState('')
  const { profile: { units } } = useProfile()
  const [miles, setMiles] = useState('') // typed in the profile's units (CIQ-132)
  const [purchasedOn, setPurchasedOn] = useState('')

  function handleAdd() {
    onAdd({ name: name.trim(), type, miles: distanceFromDisplay(miles, units) || 0, purchasedOn })
    onClose()
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4"
      style={{ backgroundColor: 'rgb(var(--rgb-navy) / 0.55)', backdropFilter: 'blur(4px)' }}
      onClick={e => { if (e.target === e.currentTarget) onClose() }}>
      <div className="w-full max-w-md rounded-2xl p-6"
        style={{ backgroundColor: 'var(--color-white)', boxShadow: '0 8px 40px rgb(var(--rgb-ink) / 0.16)' }}>

        {/* Header */}
        <div className="flex items-start justify-between mb-5">
          <div>
            <p className="section-title mb-0.5">Add to {group}</p>
            <p className="font-semibold text-base">{group === 'Bikes' ? 'New bike' : 'New item'}</p>
          </div>
          <button onClick={onClose} className="w-7 h-7 rounded-full flex items-center justify-center text-sm shrink-0 mt-0.5"
            style={{ backgroundColor: 'rgb(var(--rgb-ink) / 0.06)', color: 'var(--color-text-muted)' }}>✕</button>
        </div>

        {/* Type selector */}
        <div className="mb-4">
          <p className="section-title mb-2">{group === 'Bikes' ? 'Bike type' : 'Equipment type'}</p>
          <div className="space-y-2">
            {types.map(t => (
              <button key={t} onClick={() => setType(t)}
                className="w-full flex items-center gap-3 px-4 py-3 rounded-xl text-left transition-all"
                style={{
                  border: `0.5px solid ${type === t ? 'var(--color-navy)' : 'rgb(var(--rgb-ink) / 0.10)'}`,
                  backgroundColor: type === t ? 'rgb(var(--rgb-navy) / 0.04)' : 'transparent',
                }}>
                <span className="w-2 h-2 rounded-full shrink-0" style={{ backgroundColor: TYPE_COLORS[t] }} />
                <div className="flex-1 min-w-0">
                  <p className="text-sm font-medium" style={{ color: 'var(--color-text)' }}>{t}</p>
                  <p className="text-[11px]" style={{ color: 'var(--color-text-muted)' }}>{TYPE_DESCS[t]}</p>
                </div>
                {type === t && (
                  <svg width="16" height="16" viewBox="0 0 16 16" fill="none" className="shrink-0">
                    <circle cx="8" cy="8" r="7.25" stroke="var(--color-navy)" strokeWidth="1.5"/>
                    <path d="M5 8l2 2 4-4" stroke="var(--color-navy)" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round"/>
                  </svg>
                )}
              </button>
            ))}
          </div>
        </div>

        {/* Name */}
        <div className="mb-4">
          <p className="section-title mb-2">{group === 'Bikes' ? 'Bike name' : 'Item name'}</p>
          <input
            autoFocus
            className="w-full rounded-xl px-3 py-2.5 text-sm outline-none"
            style={{ border: '0.5px solid rgb(var(--rgb-ink) / 0.12)', backgroundColor: 'rgb(var(--rgb-ink) / 0.03)', color: 'var(--color-text)' }}
            placeholder={TYPE_PLACEHOLDERS[type]}
            value={name}
            onChange={e => setName(e.target.value)}
            onKeyDown={e => { if (e.key === 'Enter' && name.trim()) handleAdd() }}
          />
        </div>

        {/* Starting mileage + purchase date: together they let component wear be estimated */}
        <div className="mb-6 grid grid-cols-2 gap-3">
          <label className="block">
            <span className="section-title mb-2 block">Odometer ({distanceUnit(units)}) <span className="normal-case font-normal tracking-normal">(optional)</span></span>
            <input type="number" min="0"
              className="w-full rounded-xl px-3 py-2.5 text-sm outline-none data-value"
              style={{ border: '0.5px solid rgb(var(--rgb-ink) / 0.12)', backgroundColor: 'rgb(var(--rgb-ink) / 0.03)', color: 'var(--color-text)' }}
              placeholder="0"
              value={miles}
              onChange={e => setMiles(e.target.value)}
            />
          </label>
          <label className="block">
            <span className="section-title mb-2 block">Date purchased <span className="normal-case font-normal tracking-normal">(optional)</span></span>
            <input type="date" max={todayIso()}
              className="w-full rounded-xl px-3 py-2.5 text-sm outline-none data-value"
              style={{ border: '0.5px solid rgb(var(--rgb-ink) / 0.12)', backgroundColor: 'rgb(var(--rgb-ink) / 0.03)', color: 'var(--color-text)' }}
              value={purchasedOn}
              onChange={e => setPurchasedOn(e.target.value)}
            />
          </label>
        </div>

        <button onClick={handleAdd} disabled={!name.trim()}
          className="btn-primary w-full justify-center"
          style={{ opacity: name.trim() ? 1 : 0.4 }}>
          Add to garage
        </button>
      </div>
    </div>
  )
}
