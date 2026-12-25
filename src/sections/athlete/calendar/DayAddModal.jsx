import { Bike, CalendarDays, Copy, Dumbbell, Flag, MapPin, Moon, PersonStanding, Pin, Trash2, X } from 'lucide-react'
import { useState, useEffect } from 'react'
import { RACE_EVENT_TYPES, RACE_PRIORITIES } from '../../../lib/races'
import { ITEM_TYPE_COLOR } from './calendarData'
import EventForm from './forms/EventForm'
import GymForm, { GYM_ACCENT } from './forms/GymForm'
import PlanForm from './forms/PlanForm'
import MobilityForm from './forms/MobilityForm'
import DoneTick from './DoneTick'
import KeyToggle from './KeyToggle'
import { checkLabel, isCheckable, toggleDone, toggleKey } from './checkOff'
import WorkoutBuilder from './workout-builder/WorkoutBuilder'
import RideItButton from '../../../components/ride/RideItButton'
import { rideable, startRide } from '../../../lib/ride/ride'
import FtpTestResult from '../../../components/FtpTestResult'
import { isFtpTest } from '../../../lib/ftpTest'
import { todayIso } from '../../../lib/dates'
import { tint } from '../../../lib/colors'

const ITEM_TYPE_ICON  = { bike: Bike, gym: Dumbbell, mobility: PersonStanding, event: Flag, plan: CalendarDays, rest: Moon }

function TypeIcon({ type }) {
  const Icon = ITEM_TYPE_ICON[type] ?? Pin
  return <Icon size={16} className="shrink-0" style={{ color: 'var(--color-icon)' }} />
}

export default function DayAddModal({ date, mode, onSetMode, onSave, onClose, athleteFtp, dayWorkouts = [], onRemoveWorkout, onUpdateWorkout, addMode = true, selectedItemId = null, onCopyItem, seasonRaces = [], dayRides = [], onClearWeek }) {
  const [editingId, setEditingId] = useState(null)
  const [editDraft, setEditDraft] = useState(null)
  const [editBikeItem, setEditBikeItem] = useState(null)
  const [editGymItem, setEditGymItem] = useState(null)
  const [editMobilityItem, setEditMobilityItem] = useState(null)
  const [modalContextMenu, setModalContextMenu] = useState(null)
  const [newKey, setNewKey] = useState(false) // the star on a ride not saved yet

  useEffect(() => {
    if (!modalContextMenu) return
    const close = () => setModalContextMenu(null)
    document.addEventListener('click', close)
    return () => document.removeEventListener('click', close)
  }, [modalContextMenu])

  function startEdit(w) { setEditingId(w.id); setEditDraft({ ...w }) }
  function cancelEdit() { setEditingId(null); setEditDraft(null) }
  function saveEdit() { onUpdateWorkout(editDraft); setEditingId(null); setEditDraft(null) }

  const d = new Date(date + 'T00:00:00')
  const label = d.toLocaleDateString('en-US', { weekday: 'long', month: 'long', day: 'numeric' })
  const isBike = mode === 'bike' || mode === 'edit_bike'
  const isGym  = mode === 'gym' || mode === 'edit_gym' || mode === 'mobility' || mode === 'edit_mobility'
  const today = todayIso()

  return (
    <div
      className="fixed inset-0 z-50 flex items-end justify-center sm:items-center"
      style={{ backgroundColor: 'rgb(var(--rgb-ink) / 0.45)' }}
      onClick={onClose}
    >
      <div
        className="relative w-full rounded-t-2xl sm:rounded-2xl"
        style={{
          backgroundColor: 'var(--color-white)',
          boxShadow: '0 20px 60px rgb(var(--rgb-ink) / 0.25)',
          maxWidth: isBike ? 680 : isGym ? 480 : 400,
          maxHeight: '90vh',
          overflowY: 'auto',
        }}
        onClick={e => e.stopPropagation()}
      >
        {/* Header */}
        <div className="flex items-center justify-between px-5 py-4" style={{ borderBottom: 'var(--border)' }}>
          <div className="flex items-center gap-2">
            {mode !== 'pick' && (
              <button onClick={() => onSetMode('pick')}
                className="text-xs flex items-center gap-1 pr-3"
                style={{ color: 'var(--color-text-muted)', borderRight: 'var(--border)' }}>
                ← Back
              </button>
            )}
            <p className="font-semibold text-sm">{label}</p>
          </div>
          <button onClick={onClose} aria-label="Close"
            className="w-9 h-9 sm:w-7 sm:h-7 rounded-full flex items-center justify-center"
            style={{ backgroundColor: 'rgb(var(--rgb-ink) / 0.06)', color: 'var(--color-text-muted)' }}><X size={14} strokeWidth={1.75} aria-hidden="true" /></button>
        </div>

        {/* Pick mode — existing items + three add options */}
        {mode === 'pick' && (
          <div className="p-5">

            {/* Existing user-added items for this day */}
            {dayWorkouts.length > 0 && !addMode && (
              <div className="mb-5">
                {!selectedItemId && <p className="section-title mb-3">On this day</p>}
                <div className="space-y-2">
                  {dayWorkouts.filter(w => !selectedItemId || w.id === selectedItemId).map(w => {
                    const color = ITEM_TYPE_COLOR[w.type] ?? 'var(--color-text-muted)'
                    const displayName = w.name || (w.type === 'bike' ? 'Bike workout' : w.type === 'gym' ? 'Gym or strength' : w.type === 'mobility' ? 'PT and mobility' : w.type === 'rest' ? 'Rest day' : 'Event')
                    const isEditing = editingId === w.id
                    return (
                      <div key={w.id} className="rounded-xl overflow-hidden"
                        style={{ border: isEditing ? `1.5px solid ${color}` : 'var(--border)', backgroundColor: 'rgb(var(--rgb-ink) / 0.02)' }}
                        onContextMenu={e => { e.preventDefault(); e.stopPropagation(); setModalContextMenu({ itemId: w.id, x: e.clientX, y: e.clientY }) }}>

                        {/* Header row — always visible */}
                        <div className="flex items-center gap-3 px-3 py-2.5">
                          <TypeIcon type={w.type} />
                          <div className="flex-1 min-w-0">
                            <p className="text-xs font-semibold truncate" style={{ color: 'var(--color-text)' }}>{displayName}</p>
                            {w.type === 'gym' && !isEditing && (
                              <p className="text-[10px]" style={{ color: 'var(--color-text-muted)' }}>
                                {w.duration ? `${w.duration} min` : ''}
                                {w.blocks?.length > 0 && ` · ${w.blocks.length} block${w.blocks.length !== 1 ? 's' : ''}`}
                                {` · ${checkLabel(w, date, today)}`}
                              </p>
                            )}
                            {w.type === 'mobility' && !isEditing && (
                              <p className="text-[10px]" style={{ color: 'var(--color-text-muted)' }}>
                                {w.duration ? `${w.duration} min` : ''}
                                {w.exercises?.length > 0 && ` · ${w.exercises.length} exercise${w.exercises.length !== 1 ? 's' : ''}`}
                                {` · ${checkLabel(w, date, today)}`}
                              </p>
                            )}
                            {w.type === 'event' && w.eventType && !isEditing && <p className="text-[10px]" style={{ color: 'var(--color-text-muted)' }}>{w.eventType} · {w.priority}</p>}
                            {w.type === 'rest' && <p className="text-[10px]" style={{ color: 'var(--color-text-muted)' }}>No training planned. Delete it to train here.</p>}
                            {w.type === 'plan' && !isEditing && <p className="text-[10px]" style={{ color: 'var(--color-medium-text)' }}>Appears in today's schedule</p>}
                          </div>
                          {!isEditing && (
                            <div className="flex items-center gap-2">
                              {isCheckable(w) && <DoneTick done={w.done} label={displayName} size={18} onToggle={() => onUpdateWorkout(toggleDone(w))} />}
                              {w.type !== 'rest' && <button className="text-[10px] font-medium px-2 py-1 rounded-lg"
                                style={{ backgroundColor: 'rgb(var(--rgb-ink) / 0.06)', color: 'var(--color-text-muted)' }}
                                onClick={() => {
                                  if (w.type === 'bike') { setEditBikeItem(w); onSetMode('edit_bike') }
                                  else if (w.type === 'gym') { setEditGymItem(w); onSetMode('edit_gym') }
                                  else if (w.type === 'mobility') { setEditMobilityItem(w); onSetMode('edit_mobility') }
                                  else startEdit(w)
                                }}>Edit</button>}
                              {onCopyItem && w.type !== 'event' && (
                                <button className="text-[10px] font-medium px-2 py-1 rounded-lg" data-testid="item-copy"
                                  style={{ backgroundColor: 'rgb(var(--rgb-ink) / 0.06)', color: 'var(--color-text-muted)' }}
                                  onClick={() => { onCopyItem(w); onClose() }}>Copy</button>
                              )}
                              <button className="text-[10px] font-medium px-2 py-1 rounded-lg"
                                style={{ backgroundColor: 'rgb(var(--rgb-bad) / 0.08)', color: 'var(--color-bad-text)' }}
                                onClick={() => onRemoveWorkout(w.id)}>Delete</button>
                            </div>
                          )}
                        </div>

                        {/* Expanded detail view — shown when this specific item is selected */}
                        {selectedItemId && !isEditing && (w.notes || w.location || w.type === 'bike' || w.exercises?.length > 0) && (
                          <div className="px-3 pb-3" style={{ borderTop: '0.5px solid rgb(var(--rgb-ink) / 0.08)' }}>
                            {w.type === 'gym' && (
                              w.blocks?.length > 0 ? (
                                <div className="mt-2 space-y-2.5">
                                  {w.blocks.map((block, bi) => (
                                    block.type === 'single' ? (
                                      <div key={block.id}>
                                        <p className="text-[11px] font-bold mb-1" style={{ color: GYM_ACCENT }}>{block.exercise?.name || 'Exercise'}</p>
                                        {(block.exercise?.sets ?? []).map((s, si) => (
                                          <p key={s.id} className="data-value text-[10px]" style={{ color: 'var(--color-text-muted)' }}>
                                            Set {si + 1}: {s.reps} reps{s.weight ? ` × ${s.weight} lbs` : ''}
                                          </p>
                                        ))}
                                      </div>
                                    ) : (
                                      <div key={block.id}>
                                        <p className="text-[11px] font-bold mb-1" style={{ color: GYM_ACCENT }}>
                                          Superset {bi + 1}
                                        </p>
                                        {(block.exercises ?? []).map((ex, ei) => (
                                          <div key={ex.id} className={ei > 0 ? 'mt-1.5' : ''}>
                                            <p className="text-[10px] font-semibold" style={{ color: 'var(--color-text)' }}>{ex.name || 'Exercise'}</p>
                                            {(ex.sets ?? []).map((s, si) => (
                                              <p key={s.id} className="data-value text-[10px]" style={{ color: 'var(--color-text-muted)' }}>
                                                Set {si + 1}: {s.reps} reps{s.weight ? ` × ${s.weight} lbs` : ''}
                                              </p>
                                            ))}
                                          </div>
                                        ))}
                                      </div>
                                    )
                                  ))}
                                </div>
                              ) : w.notes ? (
                                <p className="text-xs mt-2 leading-relaxed" style={{ color: 'var(--color-text-muted)' }}>{w.notes}</p>
                              ) : null
                            )}
                            {w.type === 'mobility' && (
                              <div className="mt-2 space-y-1">
                                {(w.exercises ?? []).map((ex, xi) => (
                                  <p key={ex.id ?? xi} className="text-[11px] flex justify-between gap-3">
                                    <span style={{ color: 'var(--color-text)' }}>{ex.name}</span>
                                    {ex.amount && <span className="data-value" style={{ color: 'var(--color-text-muted)' }}>{ex.amount}</span>}
                                  </p>
                                ))}
                                {w.notes && <p className="text-xs pt-1 leading-relaxed" style={{ color: 'var(--color-text-muted)' }}>{w.notes}</p>}
                              </div>
                            )}
                            {w.type === 'event' && (
                              <div className="mt-2 space-y-1">
                                {w.location && <p className="text-xs flex items-center gap-1" style={{ color: 'var(--color-text-muted)' }}><MapPin size={12} />{w.location}</p>}
                              </div>
                            )}
                            {w.type === 'bike' && (
                              <p className="text-[10px] mt-2" style={{ color: 'var(--color-text-muted)' }}>Tap Edit to open the full workout builder.</p>
                            )}
                          </div>
                        )}

                        {/* Edit form */}
                        {isEditing && editDraft && (
                          <div className="px-3 pb-3" style={{ borderTop: `0.5px solid ${tint(color, 20)}` }}>
                            {w.type === 'bike' && (
                              <div className="space-y-2 pt-2">
                                <div>
                                  <label className="text-[11px] mb-1 block" style={{ color: 'var(--color-text-muted)' }}>Name</label>
                                  <input className="w-full text-xs rounded-lg px-2.5 py-1.5 outline-none" style={{ border: 'var(--border)', backgroundColor: 'var(--color-white)' }}
                                    value={editDraft.name || ''} onChange={e => setEditDraft({ ...editDraft, name: e.target.value })} />
                                </div>
                                <div>
                                  <label className="text-[11px] mb-1 block" style={{ color: 'var(--color-text-muted)' }}>Notes</label>
                                  <textarea className="w-full text-xs rounded-lg px-2.5 py-1.5 outline-none resize-none" rows={2} style={{ border: 'var(--border)', backgroundColor: 'var(--color-white)' }}
                                    value={editDraft.notes || ''} onChange={e => setEditDraft({ ...editDraft, notes: e.target.value })} />
                                </div>
                              </div>
                            )}
                            {w.type === 'gym' && (
                              <div className="pt-2">
                                <p className="text-xs" style={{ color: 'var(--color-text-muted)' }}>
                                  Use the Edit button above to open the full workout builder.
                                </p>
                              </div>
                            )}
                            {w.type === 'plan' && (
                              <div className="space-y-2 pt-2">
                                <div>
                                  <label className="text-[11px] mb-1 block" style={{ color: 'var(--color-text-muted)' }}>Name</label>
                                  <input className="w-full text-xs rounded-lg px-2.5 py-1.5 outline-none" style={{ border: 'var(--border)', backgroundColor: 'var(--color-white)' }}
                                    value={editDraft.name || ''} onChange={e => setEditDraft({ ...editDraft, name: e.target.value })} />
                                </div>
                              </div>
                            )}
                            {w.type === 'event' && (
                              <div className="space-y-2 pt-2">
                                <div>
                                  <label className="text-[11px] mb-1 block" style={{ color: 'var(--color-text-muted)' }}>Name</label>
                                  <input className="w-full text-xs rounded-lg px-2.5 py-1.5 outline-none" style={{ border: 'var(--border)', backgroundColor: 'var(--color-white)' }}
                                    value={editDraft.name || ''} onChange={e => setEditDraft({ ...editDraft, name: e.target.value })} />
                                </div>
                                <div>
                                  <label className="text-[11px] mb-1 block" style={{ color: 'var(--color-text-muted)' }}>Location</label>
                                  <input className="w-full text-xs rounded-lg px-2.5 py-1.5 outline-none" style={{ border: 'var(--border)', backgroundColor: 'var(--color-white)' }}
                                    value={editDraft.location || ''} onChange={e => setEditDraft({ ...editDraft, location: e.target.value })} />
                                </div>
                                <div className="grid grid-cols-2 gap-2">
                                  <div>
                                    <label className="text-[11px] mb-1 block" style={{ color: 'var(--color-text-muted)' }}>Type</label>
                                    <select className="w-full text-xs rounded-lg px-2 py-1.5 outline-none" style={{ border: 'var(--border)', backgroundColor: 'var(--color-white)' }}
                                      value={editDraft.eventType || ''} onChange={e => setEditDraft({ ...editDraft, eventType: e.target.value })}>
                                      {RACE_EVENT_TYPES.map(t => <option key={t}>{t}</option>)}
                                    </select>
                                  </div>
                                  <div>
                                    <label className="text-[11px] mb-1 block" style={{ color: 'var(--color-text-muted)' }}>Priority</label>
                                    <select className="w-full text-xs rounded-lg px-2 py-1.5 outline-none" style={{ border: 'var(--border)', backgroundColor: 'var(--color-white)' }}
                                      value={editDraft.priority || ''} onChange={e => setEditDraft({ ...editDraft, priority: e.target.value })}>
                                      {RACE_PRIORITIES.map(p => <option key={p}>{p}</option>)}
                                    </select>
                                  </div>
                                </div>
                              </div>
                            )}
                            <div className="flex gap-2 mt-3">
                              <button className="flex-1 text-xs font-semibold py-1.5 rounded-lg"
                                style={{ backgroundColor: 'var(--color-blue-text)', color: 'var(--color-white)' }}
                                onClick={saveEdit}>Save</button>
                              <button className="flex-1 text-xs font-medium py-1.5 rounded-lg"
                                style={{ backgroundColor: 'rgb(var(--rgb-ink) / 0.06)', color: 'var(--color-text-muted)' }}
                                onClick={cancelEdit}>Cancel</button>
                            </div>
                          </div>
                        )}
                      </div>
                    )
                  })}
                </div>
              </div>
            )}

            {addMode && (
              <>
                <p className="section-title mb-3">What would you like to add?</p>
                <div className="space-y-2.5">
                  <button onClick={() => onSetMode('bike')}
                    className="w-full flex items-center gap-3 px-4 py-3.5 rounded-xl text-left"
                    style={{ border: '1px solid var(--color-navy)', backgroundColor: 'var(--color-white)' }}>
                    <Bike size={18} className="shrink-0" style={{ color: 'var(--color-icon)' }} />
                    <div>
                      <p className="font-semibold text-sm">Bike workout</p>
                      <p className="text-[11px] mt-0.5" style={{ color: 'var(--color-text-muted)' }}>Opens the workout builder</p>
                    </div>
                  </button>
                  <button onClick={() => onSetMode('gym')}
                    className="w-full flex items-center gap-3 px-4 py-3.5 rounded-xl text-left"
                    style={{ border: '1px solid var(--color-navy)', backgroundColor: 'var(--color-white)' }}>
                    <Dumbbell size={18} className="shrink-0" style={{ color: 'var(--color-icon)' }} />
                    <div>
                      <p className="font-semibold text-sm">Gym or strength</p>
                      <p className="text-[11px] mt-0.5" style={{ color: 'var(--color-text-muted)' }}>Log a strength session</p>
                    </div>
                  </button>
                  <button onClick={() => onSetMode('mobility')}
                    className="w-full flex items-center gap-3 px-4 py-3.5 rounded-xl text-left"
                    style={{ border: '1px solid var(--color-navy)', backgroundColor: 'var(--color-white)' }}>
                    <PersonStanding size={18} className="shrink-0" style={{ color: 'var(--color-icon)' }} />
                    <div>
                      <p className="font-semibold text-sm">PT and mobility</p>
                      <p className="text-[11px] mt-0.5" style={{ color: 'var(--color-text-muted)' }}>Stretching, mobility, physical therapy</p>
                    </div>
                  </button>
                  <button onClick={() => onSetMode('event')}
                    className="w-full flex items-center gap-3 px-4 py-3.5 rounded-xl text-left"
                    style={{ border: '1px solid var(--color-navy)', backgroundColor: 'var(--color-white)' }}>
                    <Flag size={18} className="shrink-0" style={{ color: 'var(--color-icon)' }} />
                    <div>
                      <p className="font-semibold text-sm">Race or event</p>
                      <p className="text-[11px] mt-0.5" style={{ color: 'var(--color-text-muted)' }}>Add a race or event</p>
                    </div>
                  </button>
                  <button onClick={() => onSetMode('plan')}
                    className="w-full flex items-center gap-3 px-4 py-3.5 rounded-xl text-left"
                    style={{ border: '1px solid var(--color-navy)', backgroundColor: 'var(--color-white)' }}>
                    <CalendarDays size={18} className="shrink-0" style={{ color: 'var(--color-icon)' }} />
                    <div>
                      <p className="font-semibold text-sm">Life event</p>
                      <p className="text-[11px] mt-0.5" style={{ color: 'var(--color-text-muted)' }}>Travel, vacation, schedule block</p>
                    </div>
                  </button>
                </div>
              </>
            )}
            {/* The whole week at once (CIQ-223), also on a phone, where the Total column is hidden */}
            {onClearWeek && (
              <button onClick={onClearWeek} className="mt-4 text-xs underline" style={{ color: 'var(--color-text-muted)' }}>
                Clear this week…
              </button>
            )}
          </div>
        )}

        {/* Bike: WorkoutBuilder inside modal — parent onSave handles close */}
        {mode === 'bike' && (
          <div className="p-4 flex flex-col gap-4">
            <KeyToggle on={newKey} onToggle={() => setNewKey(k => !k)} />
            <WorkoutBuilder
              dateStr={date}
              existing={null}
              ftp={athleteFtp}
              onClose={() => onSetMode('pick')}
              onSave={w => onSave({ ...w, type: 'bike', name: w.name || 'Bike workout', ...(newKey && { keySession: true }) })}
            />
          </div>
        )}

        {/* Edit user-added bike workout — derive item from selectedItemId so clicking the tile mini-box opens WorkoutBuilder directly */}
        {mode === 'edit_bike' && (() => {
          const bikeItem = editBikeItem ?? dayWorkouts.find(w => w.id === selectedItemId)
          if (!bikeItem) return null
          return (
            <div className="p-4 flex flex-col gap-4">
              {/* An FTP test, today or done (CIQ-138): enter the result here too */}
              {isFtpTest(bikeItem.name) && date <= todayIso() && <FtpTestResult title={bikeItem.name} rides={dayRides} />}
              {/* Saved at once, apart from the builder's Save */}
              <div className="flex flex-wrap items-center gap-2">
                <KeyToggle on={bikeItem.keySession} onToggle={() => {
                  const next = toggleKey(bikeItem)
                  onUpdateWorkout(next)
                  if (editBikeItem) setEditBikeItem(next)
                }} />
                {/* Copy and delete without a right-click (CIQ-288) */}
                {onCopyItem && (
                  <button className="btn-ghost min-h-[36px] text-[13px]" data-testid="item-copy" onClick={() => { onCopyItem(bikeItem); onClose() }}>
                    <Copy size={14} strokeWidth={1.75} aria-hidden="true" /> Copy to another day
                  </button>
                )}
                <button className="btn-ghost min-h-[36px] text-[13px]" data-testid="item-delete" style={{ color: 'var(--color-bad-text)' }}
                  onClick={() => { onRemoveWorkout(bikeItem.id); setEditBikeItem(null); onClose() }}>
                  <Trash2 size={14} strokeWidth={1.75} aria-hidden="true" /> Delete
                </button>
              </div>
              <WorkoutBuilder
                dateStr={date}
                existing={bikeItem}
                ftp={athleteFtp}
                onClose={() => { setEditBikeItem(null); onClose() }}
                onSave={w => { onUpdateWorkout({ ...bikeItem, ...w, id: bikeItem.id, type: 'bike', name: w.name || bikeItem.name }); setEditBikeItem(null); onClose() }}
              />
              {/* Not ridden yet (today or later): ride it indoors now (CIQ-199), below the builder */}
              {date >= todayIso() && rideable(bikeItem) && (
                <RideItButton onClick={() => { startRide({ ...bikeItem, date }); onClose() }} />
              )}
            </div>
          )
        })()}

        {/* Gym form — add new */}
        {mode === 'gym' && (
          <div className="p-5">
            <GymForm onSave={onSave} onCancel={() => onSetMode('pick')} />
          </div>
        )}

        {/* Gym form — edit existing */}
        {mode === 'edit_gym' && (() => {
          const gymItem = editGymItem ?? dayWorkouts.find(w => w.id === selectedItemId)
          if (!gymItem) return null
          return (
            <div className="p-5">
              <GymForm
                initial={gymItem}
                onSave={updated => {
                  onUpdateWorkout({ ...gymItem, ...updated, id: gymItem.id })
                  setEditGymItem(null)
                  onClose()
                }}
                onCancel={() => { setEditGymItem(null); onSetMode('pick') }}
              />
            </div>
          )
        })()}

        {/* PT and mobility (CIQ-214) — add new / edit existing */}
        {mode === 'mobility' && (
          <div className="p-5">
            <MobilityForm onSave={onSave} onCancel={() => onSetMode('pick')} />
          </div>
        )}
        {mode === 'edit_mobility' && (() => {
          const item = editMobilityItem ?? dayWorkouts.find(w => w.id === selectedItemId)
          if (!item) return null
          return (
            <div className="p-5">
              <MobilityForm initial={item}
                onSave={updated => { onUpdateWorkout({ ...item, ...updated, id: item.id }); setEditMobilityItem(null); onClose() }}
                onCancel={() => { setEditMobilityItem(null); onSetMode('pick') }} />
            </div>
          )
        })()}

        {/* Event form */}
        {mode === 'event' && (
          <div className="p-5">
            <EventForm onSave={onSave} onCancel={() => onSetMode('pick')} seasonRaces={seasonRaces} />
          </div>
        )}

        {mode === 'plan' && (
          <div className="p-5">
            <PlanForm onSave={onSave} onCancel={() => onSetMode('pick')} />
          </div>
        )}
      </div>

      {/* Right-click context menu for modal items */}
      {modalContextMenu && (
        <div
          className="fixed z-[300] rounded-lg overflow-hidden"
          style={{ top: modalContextMenu.y, left: modalContextMenu.x, backgroundColor: 'var(--color-white)', border: '1px solid rgb(var(--rgb-ink) / 0.25)', minWidth: 160 }}
          onClick={e => e.stopPropagation()}
        >
          <button
            className="w-full text-left px-3 py-2.5 text-xs font-medium flex items-center gap-2"
            style={{ color: 'var(--color-text)' }}
            onClick={() => {
              const item = dayWorkouts.find(w => w.id === modalContextMenu.itemId)
              if (item && onCopyItem) onCopyItem(item)
              setModalContextMenu(null)
            }}
          >
            <Copy size={14} strokeWidth={1.75} aria-hidden="true" /> Copy to another day
          </button>
          <button
            className="w-full text-left px-3 py-2.5 text-xs font-medium flex items-center gap-2"
            style={{ color: 'var(--color-bad-text)', borderTop: 'var(--border)' }}
            onClick={() => { onRemoveWorkout(modalContextMenu.itemId); setModalContextMenu(null) }}
          >
            <Trash2 size={14} strokeWidth={1.75} aria-hidden="true" /> Delete
          </button>
        </div>
      )}
    </div>
  )
}
