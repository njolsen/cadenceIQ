import { MapPin } from 'lucide-react'
import { useState } from 'react'
import { useBikeRegEvents } from '../../../hooks/useBikeRegEvents'
import { todayIso } from '../../../lib/dates'
import { RACE_EVENT_TYPES, RACE_PRIORITIES } from '../../../lib/races'
import { BIKEREG_REGIONS, bikeRegTypeOptions, filterBikeRegEvents } from '../../../services/bikeregApi'
import SeasonPlanTab from './SeasonPlanTab'
import TrainingPlanTab from './TrainingPlanTab'
import RaceForecast from './RaceForecast'
import PastSeasons from './PastSeasons'

// initialTab: 'my_races' | 'find_races' | 'plan'. usual: the rider's usual week (TSS) for the
// Plan tab's suggestion; onSavePlan(plan) → true when saved. forecasts: raceForecasts() by race id.
// pastSeasons: seasons that ended before this one (CIQ-144), listed under My races.
export default function SeasonViewModal({ season, races, pastSeasons, forecasts = {}, initialTab = 'my_races', usual, today, trainingPlan, onSavePlanWeeks, onClose, onSaveDates, onAddRace, onRemoveRace, onUpdateRace, onSavePlan }) {
  const [activeTab, setActiveTab] = useState(initialTab)
  const [start, setStart] = useState(season?.start ?? '')
  const [end,   setEnd]   = useState(season?.end   ?? '')
  const [editingDates, setEditingDates] = useState(!season?.start || !season?.end)
  const canSaveDates = start && end && new Date(start) < new Date(end)

  // BikeReg browser state
  const [brSearch,      setBrSearch]      = useState('')
  const [brType,        setBrType]        = useState('All')
  const [brRegion,      setBrRegion]      = useState('All')
  const [pendingAddId,  setPendingAddId]  = useState(null)
  const [pendingPri,    setPendingPri]    = useState('B Race')

  const { events: brEvents, loading: brLoading, error: brError } = useBikeRegEvents(activeTab === 'find_races', brRegion)

  // New event form state
  const [adding,    setAdding]    = useState(false)
  const [evtName,   setEvtName]   = useState('')
  const [evtDate,   setEvtDate]   = useState('')
  const [evtLoc,    setEvtLoc]    = useState('')
  const [evtType,   setEvtType]   = useState('Road Race')
  const [evtPri,    setEvtPri]    = useState('B Race')
  const canAddEvt = evtName.trim().length > 0 && evtDate.length > 0

  function handleSaveDates() {
    if (!canSaveDates) return
    onSaveDates({ start, end })
    setEditingDates(false)
  }

  function handleAddEvent() {
    if (!canAddEvt) return
    onAddRace({ name: evtName.trim(), date: evtDate, location: evtLoc.trim(), eventType: evtType, priority: evtPri })
    setEvtName(''); setEvtDate(''); setEvtLoc(''); setEvtType('Road Race'); setEvtPri('B Race')
    setAdding(false)
  }

  const sortedRaces = [...races].sort((a, b) => a.date.localeCompare(b.date))

  const addedNames = new Set(races.map(r => r.name.toLowerCase()))
  const brTypeOptions = bikeRegTypeOptions(brEvents)
  const filteredBR = filterBikeRegEvents(brEvents, { type: brType, query: brSearch, fromDate: todayIso() })

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4"
      style={{ backgroundColor: 'rgb(var(--rgb-navy) / 0.55)', backdropFilter: 'blur(4px)' }}
      onClick={e => { if (e.target === e.currentTarget) onClose() }}
    >
      <div className="w-full max-w-md rounded-2xl relative flex flex-col overflow-hidden"
        style={{ backgroundColor: 'var(--color-white)', boxShadow: '0 8px 40px rgb(var(--rgb-ink) / 0.16)', maxHeight: '90vh' }}>

        {/* Header */}
        <div className="px-6 pt-5 pb-0 shrink-0">
          <div className="flex items-start justify-between mb-4">
            <div>
              <p className="font-semibold text-base">Season Races</p>
              <p className="text-xs mt-0.5" style={{ color: 'var(--color-text-muted)' }}>
                {start && end
                  ? `${new Date(start + 'T00:00:00').toLocaleDateString('en-US', { month: 'short', day: 'numeric' })} – ${new Date(end + 'T00:00:00').toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' })}`
                  : 'Manage your racing season'}
              </p>
            </div>
            <div className="flex items-center gap-2">
              {start && end && (
                <button onClick={() => setEditingDates(v => !v)}
                  className="text-[11px] font-medium px-2.5 py-1 rounded"
                  style={{ backgroundColor: 'rgb(var(--rgb-ink) / 0.05)', color: 'var(--color-text-muted)', border: 'var(--border)' }}>
                  {editingDates ? 'Cancel' : 'Edit dates'}
                </button>
              )}
              <button onClick={onClose}
                className="w-7 h-7 rounded-full flex items-center justify-center text-sm"
                style={{ backgroundColor: 'rgb(var(--rgb-ink) / 0.06)', color: 'var(--color-text-muted)' }}>✕</button>
            </div>
          </div>

          {/* Inline date editor */}
          {editingDates && (
            <div className="mb-4 rounded-xl p-3 space-y-3" style={{ backgroundColor: 'rgb(var(--rgb-ink) / 0.03)', border: 'var(--border)' }}>
              <div className="flex gap-3">
                <div className="flex-1">
                  <p className="text-[11px] mb-1" style={{ color: 'var(--color-text-muted)' }}>Season start</p>
                  <input type="date" value={start} onChange={e => setStart(e.target.value)}
                    className="w-full rounded-xl px-3 py-2 text-sm outline-none"
                    style={{ border: 'var(--border)', backgroundColor: 'var(--color-white)' }} />
                </div>
                <div className="flex-1">
                  <p className="text-[11px] mb-1" style={{ color: 'var(--color-text-muted)' }}>Season end</p>
                  <input type="date" value={end} onChange={e => setEnd(e.target.value)}
                    className="w-full rounded-xl px-3 py-2 text-sm outline-none"
                    style={{ border: 'var(--border)', backgroundColor: 'var(--color-white)' }} />
                </div>
              </div>
              <button onClick={handleSaveDates}
                className="w-full py-2 rounded-full text-sm font-semibold"
                style={{ backgroundColor: canSaveDates ? 'var(--color-navy)' : 'rgb(var(--rgb-ink) / 0.1)', color: canSaveDates ? 'var(--color-white)' : 'var(--color-text-muted)', cursor: canSaveDates ? 'pointer' : 'not-allowed' }}>
                Save dates
              </button>
            </div>
          )}

          {/* Tabs */}
          <div className="flex gap-0" style={{ borderBottom: 'var(--border)' }}>
            {[
              { key: 'my_races', label: `My races${races.length > 0 ? ` (${races.length})` : ''}` },
              { key: 'find_races', label: 'Find races', badge: 'BR' },
              { key: 'plan', label: 'Plan' },
            ].map(tab => (
              <button
                key={tab.key}
                onClick={() => setActiveTab(tab.key)}
                className="flex items-center gap-1.5 px-4 py-2.5 text-sm font-medium transition-colors relative"
                style={{
                  color: activeTab === tab.key ? 'var(--color-text)' : 'var(--color-text-muted)',
                  borderBottom: activeTab === tab.key ? '2px solid var(--color-navy)' : '2px solid transparent',
                  marginBottom: '-1px',
                }}
              >
                {tab.label}
                {tab.badge && (
                  <span className="text-[9px] font-bold px-1 py-px rounded"
                    style={{ backgroundColor: 'var(--color-blue-text)', color: 'var(--color-white)' }}>
                    {tab.badge}
                  </span>
                )}
              </button>
            ))}
          </div>
        </div>

        {activeTab === 'plan' && (trainingPlan
          ? <TrainingPlanTab plan={trainingPlan} races={races} today={today} onSave={onSavePlanWeeks} />
          : <SeasonPlanTab season={season} races={races} usual={usual} today={today} onSave={onSavePlan} />)}

        {/* Find Races tab — BikeReg explorer */}
        {activeTab === 'find_races' && (
          <div className="flex-1 overflow-y-auto flex flex-col">
            {/* Region + Search + filter */}
            <div className="px-4 pt-4 pb-3 shrink-0 space-y-2.5" style={{ borderBottom: 'var(--border)' }}>
              {/* Region selector */}
              <div className="flex items-center gap-2">
                <span className="text-[11px] shrink-0" style={{ color: 'var(--color-text-muted)' }}>Region</span>
                <div className="flex gap-1.5 flex-wrap flex-1">
                  {['All', ...BIKEREG_REGIONS].map(r => (
                    <button key={r} onClick={() => setBrRegion(r)}
                      className="px-2 py-0.5 rounded text-[10px] font-medium transition-all"
                      style={{ backgroundColor: brRegion === r ? 'var(--color-navy)' : 'rgb(var(--rgb-ink) / 0.06)', color: brRegion === r ? 'var(--color-white)' : 'var(--color-text-muted)' }}>
                      {r}
                    </button>
                  ))}
                </div>
              </div>
              <input
                className="w-full rounded-xl px-3 py-2.5 text-sm outline-none"
                style={{ border: 'var(--border)', backgroundColor: 'rgb(var(--rgb-ink) / 0.03)' }}
                placeholder="Search events or locations…"
                value={brSearch} onChange={e => setBrSearch(e.target.value)}
                autoFocus
              />
              <div className="flex gap-1.5 flex-wrap">
                {brTypeOptions.map(t => (
                  <button key={t} onClick={() => setBrType(t)}
                    className="px-2.5 py-1 rounded text-xs font-medium transition-all"
                    style={{ backgroundColor: brType === t ? 'var(--color-navy)' : 'rgb(var(--rgb-ink) / 0.06)', color: brType === t ? 'var(--color-white)' : 'var(--color-text)' }}>
                    {t}
                  </button>
                ))}
              </div>
            </div>

            {/* Event list */}
            <div className="flex-1 overflow-y-auto px-4 py-3 space-y-2">
              {brLoading && (
                <div className="flex flex-col items-center py-10 gap-2">
                  <div className="w-5 h-5 rounded-full border-2 animate-spin"
                    style={{ borderColor: 'rgb(var(--rgb-ink) / 0.1)', borderTopColor: 'var(--color-navy)' }} />
                  <p className="text-xs" style={{ color: 'var(--color-text-muted)' }}>Loading from BikeReg…</p>
                </div>
              )}
              {!brLoading && brError && (
                <div className="text-center py-8">
                  <p className="text-xs font-medium" style={{ color: 'var(--color-bad-text)' }}>Could not load events</p>
                  <p className="text-[11px] mt-1" style={{ color: 'var(--color-text-muted)' }}>Make sure the API server is running</p>
                </div>
              )}
              {!brLoading && !brError && filteredBR.length === 0 && (
                <p className="text-xs text-center py-8" style={{ color: 'var(--color-text-muted)' }}>No events match your search.</p>
              )}
              {!brLoading && !brError && filteredBR.map(e => {
                const isAdded   = addedNames.has(e.name.toLowerCase())
                const isPending = pendingAddId === e.id
                const d = new Date(e.date + 'T12:00:00')
                const dateStr   = d.toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' })
                return (
                  <div key={e.id} className="rounded-xl px-3 py-3"
                    style={{ border: isPending ? '1px solid var(--color-navy)' : 'var(--border)', backgroundColor: 'var(--color-white)', boxShadow: '0 1px 4px rgb(var(--rgb-ink) / 0.05)' }}>
                    <div className="flex items-start justify-between gap-2">
                      <div className="flex-1 min-w-0">
                        <p className="font-semibold text-sm leading-tight truncate" style={{ color: 'var(--color-text)' }}>{e.name}</p>
                        <p className="text-[11px] mt-0.5" style={{ color: 'var(--color-text-muted)' }}><MapPin size={11} className="inline -mt-px mr-0.5" />{e.location}</p>
                      </div>
                      {isAdded ? (
                        <span className="shrink-0 px-3 py-1.5 rounded text-xs font-semibold"
                          style={{ backgroundColor: 'rgb(var(--rgb-good) / 0.1)', color: 'var(--color-good-text)' }}>Added</span>
                      ) : isPending ? (
                        <button onClick={() => setPendingAddId(null)}
                          className="shrink-0 text-xs"
                          style={{ color: 'var(--color-text-muted)' }}>Cancel</button>
                      ) : (
                        <button onClick={() => { setPendingAddId(e.id); setPendingPri('B Race') }}
                          className="shrink-0 px-3 py-1.5 rounded text-xs font-semibold"
                          style={{ backgroundColor: 'var(--color-navy)', color: 'var(--color-white)' }}>+ Add</button>
                      )}
                    </div>

                    {/* Priority picker — shown when pending */}
                    {isPending && (
                      <div className="mt-3 pt-3" style={{ borderTop: 'var(--border)' }}>
                        <p className="text-[11px] mb-2" style={{ color: 'var(--color-text-muted)' }}>Priority for your season</p>
                        <div className="flex gap-1.5 mb-3">
                          {RACE_PRIORITIES.map(p => {
                            const pc = p === 'A Race' ? 'var(--color-pink)' : p === 'B Race' ? 'var(--color-medium)' : 'var(--color-text-muted)'
                            const active = pendingPri === p
                            return (
                              <button key={p} onClick={() => setPendingPri(p)}
                                className="flex-1 py-1.5 rounded-full text-xs font-semibold transition-all"
                                style={{ backgroundColor: active ? pc : 'rgb(var(--rgb-ink) / 0.06)', color: active ? 'var(--color-white)' : 'var(--color-text)' }}>
                                {p}
                              </button>
                            )
                          })}
                        </div>
                        <button onClick={() => {
                          onAddRace({ name: e.name, date: e.date, location: e.location, eventType: e.eventType, priority: pendingPri, url: e.url, registered: false, source: 'bikereg', externalId: String(e.id) })
                          setPendingAddId(null)
                          setActiveTab('my_races')
                        }}
                          className="w-full py-2 rounded-full text-sm font-semibold"
                          style={{ backgroundColor: 'var(--color-navy)', color: 'var(--color-white)' }}>
                          Add to my races
                        </button>
                      </div>
                    )}

                    <div className="flex items-center gap-1.5 flex-wrap mt-2">
                      <span className="data-value text-[10px]" style={{ color: 'var(--color-text-muted)' }}>{dateStr}</span>
                      <span style={{ color: 'var(--color-text-muted)', fontSize: 10 }}>·</span>
                      <span className="text-[10px]" style={{ color: 'var(--color-text-muted)' }}>{e.eventType}</span>
                      {e.isSeries && (
                        <>
                          <span style={{ color: 'var(--color-text-muted)', fontSize: 10 }}>·</span>
                          <span className="text-[9px] font-semibold px-1.5 py-px rounded"
                            style={{ backgroundColor: 'rgb(var(--rgb-ink) / 0.1)', color: 'var(--color-text-muted)' }}>
                            SERIES
                          </span>
                        </>
                      )}
                      {e.url && (
                        <>
                          <span style={{ color: 'var(--color-text-muted)', fontSize: 10 }}>·</span>
                          <a href={e.url} target="_blank" rel="noopener noreferrer"
                            className="text-[10px] font-medium" style={{ color: 'var(--color-blue-text)' }}>bikereg.com</a>
                        </>
                      )}
                    </div>
                  </div>
                )
              })}
            </div>
          </div>
        )}

        {/* My Races tab */}
        {activeTab === 'my_races' && <div className="flex-1 overflow-y-auto px-6 py-5 space-y-4">

          {/* Events list */}
          <div>
            <div className="flex items-center justify-between mb-3">
              <p className="section-title">Events &amp; Races</p>
              <div className="flex items-center gap-2">
                {!adding && (
                  <button onClick={() => setAdding(true)}
                    className="text-[11px] font-semibold px-2.5 py-1 rounded"
                    style={{ backgroundColor: 'rgb(var(--rgb-pink) / 0.08)', color: 'var(--color-pink-text)' }}>
                    + Add manually
                  </button>
                )}
              </div>
            </div>

            {sortedRaces.length === 0 && !adding && (
              <p className="text-xs" style={{ color: 'var(--color-text-muted)' }}>No events yet. Add your first race above.</p>
            )}

            <div className="space-y-3">
              {sortedRaces.map(r => {
                const priColor = r.priority === 'A Race' ? 'var(--color-pink-text)' : r.priority === 'B Race' ? 'var(--color-medium-text)' : 'var(--color-text-muted)'
                const nextPri  = RACE_PRIORITIES[(RACE_PRIORITIES.indexOf(r.priority) + 1) % RACE_PRIORITIES.length]
                const priBg    = r.priority === 'A Race' ? 'rgb(var(--rgb-pink) / 0.08)' : r.priority === 'B Race' ? 'rgb(var(--rgb-medium) / 0.10)' : 'rgb(var(--rgb-ink) / 0.08)'
                const d        = new Date(r.date + 'T12:00:00')
                const today    = new Date(todayIso())
                const days     = Math.ceil((d - today) / 86400000)
                const dateLabel = d.toLocaleDateString('en-US', { weekday: 'short', month: 'short', day: 'numeric', year: 'numeric' })
                const countdown = days < 0 ? { text: 'Past', color: 'var(--color-text-muted)' }
                  : days === 0 ? { text: 'Today', color: 'var(--color-pink-text)' }
                  : days <= 14 ? { text: `${days}d away`, color: 'var(--color-bad-text)' }
                  : days <= 60 ? { text: `${days}d away`, color: 'var(--color-medium-text)' }
                  : { text: `${days}d away`, color: 'var(--color-text-muted)' }
                return (
                  <div key={r.id} className="rounded-2xl overflow-hidden"
                    style={{ border: 'var(--border)', backgroundColor: 'var(--color-white)', boxShadow: '0 2px 8px rgb(var(--rgb-ink) / 0.08), 0 1px 3px rgb(var(--rgb-ink) / 0.06)' }}>
                    <div className="px-4 py-3">
                      {/* Name row */}
                      <div className="flex items-start justify-between gap-2 mb-2">
                        <p className="font-semibold text-sm leading-tight" style={{ color: 'var(--color-text)' }}>{r.name}</p>
                        <button onClick={() => onRemoveRace(r.id)}
                          className="w-5 h-5 rounded-full flex items-center justify-center shrink-0 text-xs mt-0.5"
                          style={{ backgroundColor: 'rgb(var(--rgb-ink) / 0.06)', color: 'var(--color-text-muted)' }}>✕</button>
                      </div>
                      {/* Chips row */}
                      <div className="flex items-center gap-1.5 flex-wrap mb-2.5">
                        <button onClick={() => onUpdateRace(r.id, { priority: nextPri })}
                          title={`Change to ${nextPri}`}
                          className="text-[10px] font-semibold px-2 py-0.5 rounded transition-opacity hover:opacity-75"
                          style={{ backgroundColor: priBg, color: priColor }}>
                          {r.priority}
                        </button>
                        {r.eventType && (
                          <span className="text-[10px] font-medium px-2 py-0.5 rounded"
                            style={{ backgroundColor: 'rgb(var(--rgb-ink) / 0.05)', color: 'var(--color-text-muted)' }}>
                            {r.eventType}
                          </span>
                        )}
                        {r.location && (
                          <span className="text-[10px] font-medium px-2 py-0.5 rounded"
                            style={{ backgroundColor: 'rgb(var(--rgb-ink) / 0.05)', color: 'var(--color-text-muted)' }}>
                            <MapPin size={11} className="inline -mt-px mr-0.5" />{r.location}
                          </span>
                        )}
                        {/* Registration status badge */}
                        {r.registered ? (
                          <span className="text-[10px] font-semibold px-2 py-0.5 rounded"
                            style={{ backgroundColor: 'rgb(var(--rgb-good) / 0.08)', color: 'var(--color-good-text)', border: '1px solid rgb(var(--rgb-good) / 0.2)' }}>
                            Registered
                          </span>
                        ) : (
                          <span className="text-[10px] font-semibold px-2 py-0.5 rounded"
                            style={{ backgroundColor: 'rgb(var(--rgb-medium) / 0.12)', color: 'var(--color-medium-text)', border: '1px solid rgb(var(--rgb-medium) / 0.30)' }}>
                            Not registered
                          </span>
                        )}
                      </div>
                      {/* Date + countdown */}
                      <div className="flex items-center justify-between mb-2.5">
                        <span className="data-value text-[11px]" style={{ color: 'var(--color-text-muted)' }}>{dateLabel}</span>
                        <span className="data-value text-[11px] font-semibold" style={{ color: countdown.color }}>{countdown.text}</span>
                      </div>
                      <RaceForecast forecast={forecasts[r.id]} />
                      {/* Registration action row */}
                      <div className="flex items-center justify-between pt-2.5" style={{ borderTop: 'var(--border)' }}>
                        <button
                          onClick={() => onUpdateRace(r.id, { registered: !r.registered })}
                          className="flex items-center gap-1.5 text-[11px] font-medium rounded px-2.5 py-1 transition-all"
                          style={{
                            backgroundColor: r.registered ? 'rgb(var(--rgb-good) / 0.08)' : 'rgb(var(--rgb-medium) / 0.12)',
                            color: r.registered ? 'var(--color-good)' : 'var(--color-medium-text)',
                          }}>
                          <span>{r.registered ? 'Mark unregistered' : 'Mark as registered'}</span>
                        </button>
                        {r.url && !r.registered && (
                          <a href={r.url} target="_blank" rel="noopener noreferrer"
                            className="text-[11px] font-semibold"
                            style={{ color: 'var(--color-blue-text)' }}>
                            Register on BikeReg
                          </a>
                        )}
                      </div>
                    </div>
                  </div>
                )
              })}
            </div>

            {/* Inline add form */}
            {adding && (
              <div className="mt-3 rounded-xl p-4 space-y-3" style={{ backgroundColor: 'rgb(var(--rgb-ink) / 0.03)', border: 'var(--border)' }}>
                <p className="text-xs font-semibold" style={{ color: 'var(--color-text)' }}>New event</p>
                <input
                  className="w-full rounded-xl px-3 py-2.5 text-sm outline-none"
                  style={{ border: 'var(--border)', backgroundColor: 'var(--color-white)' }}
                  placeholder="Event name (e.g. Tour of Somerville)"
                  value={evtName} onChange={e => setEvtName(e.target.value)}
                  autoFocus
                />
                <div className="flex gap-2">
                  <div className="flex-1">
                    <p className="text-[11px] mb-1" style={{ color: 'var(--color-text-muted)' }}>Date</p>
                    <input type="date" value={evtDate} onChange={e => setEvtDate(e.target.value)}
                      className="w-full rounded-xl px-3 py-2 text-sm outline-none"
                      style={{ border: 'var(--border)', backgroundColor: 'var(--color-white)' }} />
                  </div>
                  <div className="flex-1">
                    <p className="text-[11px] mb-1" style={{ color: 'var(--color-text-muted)' }}>Location</p>
                    <input
                      className="w-full rounded-xl px-3 py-2 text-sm outline-none"
                      style={{ border: 'var(--border)', backgroundColor: 'var(--color-white)' }}
                      placeholder="City, State"
                      value={evtLoc} onChange={e => setEvtLoc(e.target.value)}
                    />
                  </div>
                </div>
                <div>
                  <p className="text-[11px] mb-1.5" style={{ color: 'var(--color-text-muted)' }}>Type</p>
                  <div className="flex gap-1.5 flex-wrap">
                    {RACE_EVENT_TYPES.map(t => (
                      <button key={t} onClick={() => setEvtType(t)}
                        className="px-2.5 py-1 rounded text-xs font-medium transition-all"
                        style={{ backgroundColor: evtType === t ? 'var(--color-navy)' : 'rgb(var(--rgb-ink) / 0.06)', color: evtType === t ? 'var(--color-white)' : 'var(--color-text)' }}>
                        {t}
                      </button>
                    ))}
                  </div>
                </div>
                <div>
                  <p className="text-[11px] mb-1.5" style={{ color: 'var(--color-text-muted)' }}>Priority</p>
                  <div className="flex gap-1.5">
                    {RACE_PRIORITIES.map(p => (
                      <button key={p} onClick={() => setEvtPri(p)}
                        className="flex-1 py-1.5 rounded-full text-xs font-semibold transition-all"
                        style={{ backgroundColor: evtPri === p ? 'var(--color-pink)' : 'rgb(var(--rgb-ink) / 0.06)', color: evtPri === p ? 'var(--color-white)' : 'var(--color-text)' }}>
                        {p}
                      </button>
                    ))}
                  </div>
                </div>
                <div className="flex gap-2 pt-1">
                  <button onClick={() => setAdding(false)}
                    className="flex-1 py-2 rounded-full text-sm font-medium"
                    style={{ backgroundColor: 'rgb(var(--rgb-ink) / 0.05)', color: 'var(--color-text-muted)' }}>Cancel</button>
                  <button onClick={handleAddEvent}
                    className="flex-1 py-2 rounded-full text-sm font-semibold"
                    style={{ backgroundColor: 'var(--color-pink)', color: 'var(--color-white)', opacity: canAddEvt ? 1 : 0.4, cursor: canAddEvt ? 'pointer' : 'not-allowed' }}>
                    Add event
                  </button>
                </div>
              </div>
            )}
          </div>
          <PastSeasons seasons={pastSeasons} races={races} />
        </div>}

        {/* Footer — only on My Races tab */}
        {activeTab === 'my_races' && (
          <div className="px-6 py-4 shrink-0" style={{ borderTop: 'var(--border)' }}>
            <button onClick={onClose}
              className="w-full py-2.5 rounded-full text-sm font-semibold"
              style={{ backgroundColor: 'var(--color-navy)', color: 'var(--color-white)' }}>
              Done
            </button>
          </div>
        )}
      </div>
    </div>
  )
}
