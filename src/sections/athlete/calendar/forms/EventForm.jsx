import { MapPin } from 'lucide-react'
import { useState } from 'react'
import { useBikeRegEvents } from '../../../../hooks/useBikeRegEvents'
import { RACE_EVENT_TYPES, RACE_PRIORITIES } from '../../../../lib/races'
import { BIKEREG_REGIONS, bikeRegTypeOptions, filterBikeRegEvents } from '../../../../services/bikeregApi'

const US_STATES = [
  'AL','AK','AZ','AR','CA','CO','CT','DE','FL','GA',
  'HI','ID','IL','IN','IA','KS','KY','LA','ME','MD',
  'MA','MI','MN','MS','MO','MT','NE','NV','NH','NJ',
  'NM','NY','NC','ND','OH','OK','OR','PA','RI','SC',
  'SD','TN','TX','UT','VT','VA','WA','WV','WI','WY',
  'DC',
]

export default function EventForm({ onSave, onCancel, seasonRaces = [] }) {
  const [tab,       setTab]       = useState('manual')  // 'manual' | 'bikereg'
  const [name,      setName]      = useState('')
  const [city,      setCity]      = useState('')
  const [stateCode, setStateCode] = useState('')
  const [eventType, setEventType] = useState('Road Race')
  const [priority,  setPriority]  = useState('B Race')
  const [brSearch,  setBrSearch]  = useState('')
  const [brRegion,  setBrRegion]  = useState('All')
  const [brType,    setBrType]    = useState('All')
  const [brPick,    setBrPick]    = useState(null)  // the BikeReg event the form was filled from
  const canSubmit = name.trim().length > 0
  const location  = [city.trim(), stateCode].filter(Boolean).join(', ')

  const { events: brEvents, loading: brLoading, error: brError } = useBikeRegEvents(tab === 'bikereg', brRegion)
  const addedNames = new Set(seasonRaces.map(r => r.name.toLowerCase()))
  const brTypeOptions = bikeRegTypeOptions(brEvents)
  const brResults = filterBikeRegEvents(brEvents, { type: brType, query: brSearch })

  // Map BikeReg type names to the app's EventForm type options
  const BR_TO_APP_TYPE = {
    Criterium: 'Crit', 'Mountain Bike': 'Other', Cyclocross: 'Other', Track: 'Other', Gravel: 'Other',
  }

  function fillFromBikeReg(e) {
    const [loc, st] = e.location.split(', ')
    setName(e.name)
    setCity(loc ?? '')
    setStateCode(st ?? '')
    setEventType(BR_TO_APP_TYPE[e.eventType] ?? e.eventType)
    setBrPick({ source: 'bikereg', externalId: String(e.id), url: e.url ?? '' })
    setTab('manual')
  }

  return (
    <div className="space-y-3">
      {/* Tabs */}
      <div className="flex gap-0 -mx-1" style={{ borderBottom: 'var(--border)' }}>
        {[
          { key: 'manual', label: 'Manual' },
          { key: 'bikereg', label: 'Find on BikeReg', badge: 'BR' },
        ].map(t => (
          <button key={t.key} onClick={() => setTab(t.key)}
            className="flex items-center gap-1.5 px-3 py-2 text-xs font-medium relative"
            style={{
              color: tab === t.key ? 'var(--color-text)' : 'var(--color-text-muted)',
              borderBottom: tab === t.key ? '2px solid var(--color-navy)' : '2px solid transparent',
              marginBottom: '-1px',
            }}>
            {t.label}
            {t.badge && (
              <span className="text-[8px] font-bold px-1 py-px rounded"
                style={{ backgroundColor: 'var(--color-blue-text)', color: 'var(--color-white)' }}>{t.badge}</span>
            )}
          </button>
        ))}
      </div>

      {/* BikeReg search panel */}
      {tab === 'bikereg' && (
        <div className="space-y-2">
          {/* Region pills */}
          <div className="flex gap-1 flex-wrap">
            {['All', ...BIKEREG_REGIONS].map(r => (
              <button key={r} onClick={() => setBrRegion(r)}
                className="px-2 py-0.5 rounded text-[9px] font-medium transition-all"
                style={{ backgroundColor: brRegion === r ? 'var(--color-navy)' : 'rgb(var(--rgb-ink) / 0.06)', color: brRegion === r ? 'var(--color-white)' : 'var(--color-text-muted)' }}>
                {r}
              </button>
            ))}
          </div>
          <input
            className="w-full rounded-xl px-3 py-2.5 text-sm outline-none"
            style={{ border: 'var(--border)', backgroundColor: 'rgb(var(--rgb-ink) / 0.03)' }}
            placeholder="Search events or locations…"
            value={brSearch} onChange={e => setBrSearch(e.target.value)}
            autoFocus
          />
          {/* Type filter pills — derived from loaded events */}
          {brTypeOptions.length > 1 && (
            <div className="flex gap-1 flex-wrap">
              {brTypeOptions.map(t => (
                <button key={t} onClick={() => setBrType(t)}
                  className="px-2 py-0.5 rounded text-[9px] font-medium transition-all"
                  style={{ backgroundColor: brType === t ? 'var(--color-navy)' : 'rgb(var(--rgb-ink) / 0.06)', color: brType === t ? 'var(--color-white)' : 'var(--color-text-muted)' }}>
                  {t}
                </button>
              ))}
            </div>
          )}
          <div className="space-y-1.5 max-h-52 overflow-y-auto pr-0.5">
            {brLoading && (
              <div className="flex items-center justify-center gap-2 py-6">
                <div className="w-4 h-4 rounded-full border-2 animate-spin"
                  style={{ borderColor: 'rgb(var(--rgb-ink) / 0.1)', borderTopColor: 'var(--color-navy)' }} />
                <span className="text-xs" style={{ color: 'var(--color-text-muted)' }}>Loading…</span>
              </div>
            )}
            {!brLoading && brError && (
              <p className="text-xs text-center py-4" style={{ color: 'var(--color-bad-text)' }}>Could not load events. Is the API server running?</p>
            )}
            {!brLoading && !brError && brResults.length === 0 && (
              <p className="text-xs text-center py-4" style={{ color: 'var(--color-text-muted)' }}>No events found.</p>
            )}
            {!brLoading && !brError && brResults.map(e => {
              const isAdded = addedNames.has(e.name.toLowerCase())
              const d = new Date(e.date + 'T12:00:00').toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' })
              return (
                <div key={e.id}
                  className="rounded-xl px-3 py-2.5 flex items-start justify-between gap-2"
                  style={{ border: 'var(--border)', backgroundColor: 'var(--color-white)' }}>
                  <div className="flex-1 min-w-0">
                    <p className="font-semibold text-xs leading-tight truncate">{e.name}</p>
                    <p className="text-[10px] mt-0.5" style={{ color: 'var(--color-text-muted)' }}>
                      {d} · {e.eventType}
                    </p>
                    <p className="text-[10px]" style={{ color: 'var(--color-text-muted)' }}><MapPin size={11} className="inline -mt-px mr-0.5" />{e.location}</p>
                  </div>
                  {isAdded ? (
                    <span className="shrink-0 text-[10px] font-semibold px-2 py-1 rounded"
                      style={{ backgroundColor: 'rgb(var(--rgb-good) / 0.1)', color: 'var(--color-good-text)' }}>In season</span>
                  ) : (
                    <button onClick={ev => { ev.stopPropagation(); fillFromBikeReg(e) }}
                      className="shrink-0 text-[10px] font-semibold px-2.5 py-1 rounded"
                      style={{ backgroundColor: 'var(--color-navy)', color: 'var(--color-white)' }}>Select</button>
                  )}
                </div>
              )
            })}
          </div>
          <div className="flex gap-2 pt-1">
            <button onClick={onCancel}
              className="flex-1 py-2.5 rounded-full text-sm font-medium"
              style={{ backgroundColor: 'rgb(var(--rgb-ink) / 0.05)', color: 'var(--color-text-muted)' }}>Cancel</button>
          </div>
        </div>
      )}

      {/* Manual entry form */}
      {tab === 'manual' && (
        <div className="space-y-3">
          <input
            className="w-full rounded-xl px-3 py-2.5 text-sm outline-none"
            style={{ border: 'var(--border)', backgroundColor: 'rgb(var(--rgb-ink) / 0.03)' }}
            placeholder="Event name (e.g. Tour of Somerville)"
            value={name} onChange={e => setName(e.target.value)}
          />
          <div className="flex gap-2">
            <input
              className="flex-1 rounded-xl px-3 py-2.5 text-sm outline-none"
              style={{ border: 'var(--border)', backgroundColor: 'rgb(var(--rgb-ink) / 0.03)' }}
              placeholder="City"
              value={city} onChange={e => setCity(e.target.value)}
            />
            <select
              value={stateCode} onChange={e => setStateCode(e.target.value)}
              className="rounded-xl px-3 py-2.5 text-sm outline-none"
              style={{ border: 'var(--border)', backgroundColor: 'rgb(var(--rgb-ink) / 0.03)', color: stateCode ? 'var(--color-text)' : 'var(--color-text-muted)', width: 80 }}>
              <option value="">State</option>
              {US_STATES.map(s => <option key={s} value={s}>{s}</option>)}
            </select>
          </div>
          <div>
            <p className="text-xs font-medium mb-2" style={{ color: 'var(--color-text-muted)' }}>Event Type</p>
            <div className="flex gap-2 flex-wrap">
              {RACE_EVENT_TYPES.map(t => (
                <button key={t} onClick={() => setEventType(t)}
                  className="px-3 py-1.5 rounded text-xs font-medium transition-all"
                  style={{
                    backgroundColor: eventType === t ? 'var(--color-navy)' : 'rgb(var(--rgb-ink) / 0.05)',
                    color: eventType === t ? 'var(--color-white)' : 'var(--color-text)',
                  }}>
                  {t}
                </button>
              ))}
            </div>
          </div>
          <div>
            <p className="text-xs font-medium mb-2" style={{ color: 'var(--color-text-muted)' }}>Race Priority</p>
            <div className="flex gap-2">
              {RACE_PRIORITIES.map(p => (
                <button key={p} onClick={() => setPriority(p)}
                  className="flex-1 py-2 rounded-full text-xs font-semibold transition-all"
                  style={{
                    backgroundColor: priority === p ? 'var(--color-pink)' : 'rgb(var(--rgb-ink) / 0.05)',
                    color: priority === p ? 'var(--color-white)' : 'var(--color-text)',
                  }}>
                  {p}
                </button>
              ))}
            </div>
          </div>
          <div className="flex gap-2 pt-1">
            <button onClick={onCancel}
              className="flex-1 py-2.5 rounded-full text-sm font-medium"
              style={{ backgroundColor: 'rgb(var(--rgb-ink) / 0.05)', color: 'var(--color-text-muted)' }}>Cancel</button>
            <button
              onClick={() => { if (canSubmit) onSave({ type: 'event', name: name.trim(), location, eventType, priority, ...brPick }) }}
              className="flex-1 py-2.5 rounded-full text-sm font-semibold"
              style={{ backgroundColor: 'var(--color-pink)', color: 'var(--color-white)', opacity: canSubmit ? 1 : 0.45 }}>
              Add event
            </button>
          </div>
        </div>
      )}
    </div>
  )
}
