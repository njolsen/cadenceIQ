import { useState } from 'react'
import { HardHat, Footprints, Gauge, Bike as BikeIcon } from 'lucide-react'
import Locked from '../../components/Locked'
import { useProfile } from '../../context/ProfileContext'
import { distanceUnit, distanceToDisplay, distanceFromDisplay, formatDistance } from '../../lib/units'
import { todayIso } from '../../lib/dates'
import { BIKE_TYPES, GROUPSET_BRANDS, GROUPSET_GROUPS, GROUPSET_ACTUATION, STATUS, isAgeBased, computeOwned, mostWorn, partStatuses } from './garageData'
import ComponentRow from './ComponentRow'
import BikeDiagram from './BikeDiagram.jsx'
import BikeFitPanel from './BikeFitPanel'
import BikeThumb from './BikeThumb'
import BikePhotoPanel from './BikePhotoPanel'
import BikeRides from './BikeRides'

const fieldStyle = { border: 'var(--border)', backgroundColor: 'rgb(var(--rgb-ink) / 0.03)', color: 'var(--color-text)' }
const rowStyle = { borderTop: '0.5px solid rgb(var(--rgb-ink) / 0.08)', backgroundColor: 'var(--color-white)' }

// A text input that saves when it loses focus (or on Enter), and only if the value changed.
function BlurInput({ value, onSave, type = 'text', className, style, placeholder, ariaLabel }) {
  const [draft, setDraft] = useState(null)
  const commit = () => { if (draft !== null && draft !== String(value ?? '')) onSave(draft); setDraft(null) }
  return (
    <input type={type} aria-label={ariaLabel} placeholder={placeholder} min={type === 'number' ? 0 : undefined}
      className={className} style={style} value={draft ?? value ?? ''}
      onChange={e => setDraft(e.target.value)} onBlur={commit} onKeyDown={e => { if (e.key === 'Enter') e.currentTarget.blur() }} />
  )
}

const ITEM_ICONS = { Helmet: HardHat, Shoes: Footprints, Trainer: Gauge, 'Stationary Bike': BikeIcon }

// Equipment's picture (CIQ-268): an icon for its type on a soft tile, the size of a bike's photo row.
function ItemIcon({ type }) {
  const Icon = ITEM_ICONS[type] ?? Gauge
  return (
    <span className="w-12 h-12 rounded-lg inline-flex items-center justify-center shrink-0" aria-hidden="true"
      style={{ backgroundColor: 'rgb(var(--rgb-blue) / 0.1)', color: 'var(--color-blue-text)' }}>
      <Icon size={24} strokeWidth={1.75} />
    </span>
  )
}

// The bike's type as a small badge.
function TypeBadge({ type }) {
  return (
    <span className="text-[10px] px-1.5 py-0.5 rounded font-semibold uppercase tracking-wide whitespace-nowrap"
      style={{ backgroundColor: 'rgb(var(--rgb-navy) / 0.08)', color: 'var(--color-icon)' }}>{type}</span>
  )
}

// One segment per part, coloured by its wear (CIQ-268), so a glance shows the bike's state.
function PartsStrip({ parts }) {
  return (
    <span className="flex gap-0.5 mt-2 max-w-xs" role="img"
      aria-label={parts.map(p => `${p.name}: ${STATUS[p.status].label}`).join(', ')}>
      {parts.map(p => (
        <span key={p.id} title={`${p.name}: ${STATUS[p.status].label}${p.pct != null ? ` (${Math.min(p.pct, 999)}%)` : ''}`}
          className="h-1.5 flex-1 rounded-full" style={{ backgroundColor: STATUS[p.status].bar }} />
      ))}
    </span>
  )
}

// One bike or piece of equipment (CIQ-259: a calmer card). Closed: photo, name, type and
// odometer, the most worn part and whether anything needs attention. Open: three tabs, Wear
// (the diagram and parts, where it opens), Fit (bikes) and Details (name, odometer, purchase
// date, photo, which rides count on it, groupset / wheelset and Retire), so the settings sit
// together instead of between the parts. Every edit is saved through the on… props;
// photo = { url, available, onAttach, onRemove } (CIQ-65).
export default function BikeCard({ bike, components, fits, weightKg, photo, open, onToggle, onUpdateBike, onDefault, onRetire, onAddComponent, onUpdateComponent, onRetireComponent, onSaveFit, fitReports, gear, readOnly = false }) {
  const { profile: { units } } = useProfile()
  const unit = distanceUnit(units)
  const [openComp, setOpenComp] = useState(null)
  const [confirmRetire, setConfirmRetire] = useState(false)
  const [newComp, setNewComp] = useState(null) // { name, limit } while adding
  const [tab, setTab] = useState('wear')
  const isBike = BIKE_TYPES.includes(bike.type)
  const ageBased = isAgeBased(bike)
  const parts = partStatuses(bike, components)
  const statuses = parts.map(p => p.status)
  const hasUrgent = statuses.some(s => s === 'overdue' || s === 'now')
  const issueCount = statuses.filter(s => s !== 'good').length
  const healthColor = hasUrgent ? 'var(--color-bad-text)' : statuses.includes('soon') ? 'var(--color-medium-text)' : 'var(--color-good-text)'
  const worn = ageBased ? null : mostWorn(bike, components)
  const { groupset, wheelset } = bike
  const gs = groupset ?? {}, ws = wheelset ?? {}
  const chip = { backgroundColor: 'rgb(var(--rgb-ink) / 0.06)', color: 'var(--color-text-muted)' }
  const tabs = [['wear', ageBased ? 'Age' : 'Wear'], ...(isBike ? [['fit', 'Fit']] : []), ['details', 'Details']]
  const what = isBike ? 'bike' : 'item'

  async function addComponent() {
    if (await onAddComponent({ name: newComp.name.trim(), limit: newComp.limit === '' ? null : distanceFromDisplay(newComp.limit, units) || null, miles: 0, lastReplaced: todayIso() })) setNewComp(null)
  }

  return (
    <div id={`bike-${bike.id}`} className="card overflow-hidden scroll-mt-4" data-testid="bike-card"
      style={open ? { boxShadow: '0 2px 12px rgb(var(--rgb-ink) / 0.09)' } : undefined}>

      {/* ── Header: the glance (CIQ-268: a bigger photo, the type, the defaults and a strip of every part's wear) ── */}
      <button type="button" aria-expanded={open} onClick={() => { onToggle(); setOpenComp(null); setConfirmRetire(false); setTab('wear') }}
        className="w-full px-4 sm:px-5 py-3.5 flex flex-wrap sm:flex-nowrap items-center gap-x-3 gap-y-2 sm:gap-4 text-left transition-colors hover:bg-[rgb(var(--rgb-ink)/0.02)]"
        style={{ borderLeft: `3px solid ${hasUrgent ? 'var(--color-bad)' : statuses.includes('soon') ? 'var(--color-medium)' : 'var(--color-good)'}` }}>
        {isBike ? <BikeThumb url={photo.url} name={bike.name} width={76} height={48} /> : <ItemIcon type={bike.type} />}
        <span className="min-w-0 flex-1">
          <span className="flex items-center gap-2 min-w-0 flex-wrap">
            <span className="font-semibold text-[15px] truncate" style={{ color: 'var(--color-text)' }}>{bike.name}</span>
            <TypeBadge type={bike.type} />
            {bike.defaultOutdoor && <span className="text-[10px] px-1.5 py-0.5 rounded font-semibold whitespace-nowrap" style={{ backgroundColor: 'rgb(var(--rgb-good) / 0.12)', color: 'var(--color-good-text)' }}>Outdoor default</span>}
            {bike.defaultIndoor && <span className="text-[10px] px-1.5 py-0.5 rounded font-semibold whitespace-nowrap" style={{ backgroundColor: 'rgb(var(--rgb-pink) / 0.1)', color: 'var(--color-pink-text)' }}>Indoor default</span>}
            {isBike && (gs.brand || ws.brand) && (
              <span className="hidden lg:flex items-center gap-1.5 min-w-0">
                {gs.brand && <span className="text-[10px] px-2 py-0.5 rounded font-medium whitespace-nowrap" style={chip}>{gs.brand} {gs.group}{gs.actuation ? ` · ${gs.actuation}` : ''}</span>}
                {ws.brand && <span className="text-[10px] px-2 py-0.5 rounded font-medium whitespace-nowrap" style={chip}>{ws.brand}{ws.depth ? ` ${ws.depth}` : ''}</span>}
              </span>
            )}
          </span>
          <span className="block data-value text-[11px] mt-0.5" style={{ color: 'var(--color-text-muted)' }}>
            {ageBased && computeOwned(bike.purchasedOn) ? `${computeOwned(bike.purchasedOn)} old` : formatDistance(bike.miles, units)}
            {parts.length > 0 && ` · ${parts.length} part${parts.length === 1 ? '' : 's'} tracked`}
          </span>
          {parts.length > 0 && <PartsStrip parts={parts} />}
        </span>
        {worn && (
          <span className="hidden md:flex flex-col items-end gap-1 w-40 shrink-0" data-testid="most-worn">
            <span className="text-[11px] whitespace-nowrap" style={{ color: 'var(--color-text-muted)' }}>
              {worn.name} <span className="data-value" style={{ color: STATUS[worn.status].badge.text }}>{Math.min(worn.pct, 100)}%</span>
            </span>
            <span className="block w-full h-1 rounded-full" style={{ backgroundColor: 'rgb(var(--rgb-ink) / 0.08)' }}>
              <span className="block h-1 rounded-full" style={{ width: `${Math.min(worn.pct, 100)}%`, backgroundColor: STATUS[worn.status].bar }} />
            </span>
          </span>
        )}
        <span className="order-last sm:order-none basis-full sm:basis-auto text-[11px] font-medium whitespace-nowrap shrink-0 sm:w-28 sm:text-right" style={{ color: healthColor }}>
          {issueCount > 0 ? `${issueCount} need${issueCount > 1 ? '' : 's'} attention` : 'All good'}
        </span>
        <svg width="10" height="6" viewBox="0 0 10 6" fill="none" aria-hidden="true" className="shrink-0 transition-transform"
          style={{ transform: open ? 'rotate(180deg)' : 'none', opacity: 0.4 }}>
          <path d="M1 1l4 4 4-4" stroke="var(--color-text)" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round"/>
        </svg>
      </button>

      {open && <fieldset disabled={readOnly} className="contents">
        {readOnly && (
          <div className="px-5 py-3" style={rowStyle}>
            <Locked feature="garage" note="Free keeps 2 bikes to edit. This one stays here with its history, read-only; retire a bike or move to Base to edit it." />
          </div>
        )}
        <div role="tablist" aria-label={`${bike.name} sections`} className="px-4 sm:px-5 flex gap-5" style={{ borderTop: '0.5px solid rgb(var(--rgb-ink) / 0.08)' }}>
          {tabs.map(([key, label]) => (
            <button key={key} type="button" role="tab" aria-selected={tab === key} onClick={() => setTab(key)}
              className="text-xs font-semibold py-2.5 -mb-px"
              style={{ color: tab === key ? 'var(--color-text)' : 'var(--color-text-muted)', borderBottom: `2px solid ${tab === key ? 'var(--color-pink)' : 'transparent'}` }}>
              {label}
            </button>
          ))}
        </div>

        {tab === 'wear' && <div role="tabpanel" aria-label={tabs[0][1]}>
        {isBike && <div style={rowStyle}><BikeDiagram bike={bike} components={components} openId={openComp}
          onPick={id => setOpenComp(prev => (prev === id ? null : id))} /></div>}
        {components.map(c => (
          <ComponentRow key={c.id} comp={c} bike={bike} ageBased={ageBased}
            open={openComp === c.id} onToggle={() => setOpenComp(prev => (prev === c.id ? null : c.id))}
            onUpdate={patch => onUpdateComponent(c.id, patch)} onRetire={() => onRetireComponent(c.id)} />
        ))}
        {!ageBased && (
          <div className="px-5 py-2.5" style={{ borderTop: '0.5px solid rgb(var(--rgb-ink) / 0.07)', backgroundColor: 'var(--color-white)' }}>
            {newComp ? (
              <div className="flex items-center gap-2">
                <input autoFocus aria-label="Component name" placeholder="Component (e.g. Chain)" value={newComp.name}
                  onChange={e => setNewComp(n => ({ ...n, name: e.target.value }))}
                  className="flex-1 text-xs rounded-lg px-2 py-1.5 outline-none" style={fieldStyle} />
                <input type="number" min="0" aria-label={`Limit (${unit})`} placeholder={`Limit (${unit})`} value={newComp.limit}
                  onChange={e => setNewComp(n => ({ ...n, limit: e.target.value }))}
                  className="w-28 text-xs rounded-lg px-2 py-1.5 outline-none data-value" style={fieldStyle} />
                <button onClick={() => setNewComp(null)} className="text-[11px] px-2.5 py-1 rounded-lg"
                  style={{ color: 'var(--color-text-muted)', backgroundColor: 'rgb(var(--rgb-ink) / 0.06)' }}>Cancel</button>
                <button onClick={addComponent} disabled={!newComp.name.trim()} className="text-[11px] px-3 py-1 rounded-lg font-semibold"
                  style={{ backgroundColor: 'var(--color-blue-text)', color: 'var(--color-white)', opacity: newComp.name.trim() ? 1 : 0.4 }}>Add</button>
              </div>
            ) : (
              <button onClick={() => setNewComp({ name: '', limit: '' })} className="text-[11px] font-semibold"
                style={{ color: 'var(--color-blue-text)' }}>+ Add component</button>
            )}
          </div>
        )}

        </div>}

        {tab === 'fit' && isBike && <div role="tabpanel" aria-label="Fit"><BikeFitPanel fits={fits} weightKg={weightKg} onSave={onSaveFit} reports={fitReports} /></div>}

        {tab === 'details' && <div role="tabpanel" aria-label="Details">
        {/* ── Details: name, odometer, purchase date ── */}
        <div className="px-5 py-3 grid grid-cols-2 sm:grid-cols-3 gap-4 items-end" style={rowStyle}>
          <label className="block col-span-2 sm:col-span-1">
            <span className="section-title mb-1.5 block">Name</span>
            <BlurInput value={bike.name} onSave={v => v.trim() && onUpdateBike({ name: v })}
              className="w-full text-xs rounded-lg px-2 py-1.5 outline-none" style={fieldStyle} />
          </label>
          <label className="block">
            <span className="section-title mb-1.5 block">Odometer ({unit})</span>
            <BlurInput type="number" value={String(distanceToDisplay(bike.miles, units))} onSave={v => onUpdateBike({ miles: distanceFromDisplay(v, units) || 0 })}
              className="w-full text-xs rounded-lg px-2 py-1.5 outline-none data-value" style={fieldStyle} />
          </label>
          <label className="block">
            <span className="section-title mb-1.5 flex justify-between items-end gap-2">
              Date purchased
              {computeOwned(bike.purchasedOn) && <span className="data-value normal-case tracking-normal whitespace-nowrap" style={{ color: 'var(--color-text)' }}>{computeOwned(bike.purchasedOn)}</span>}
            </span>
            <input type="date" value={bike.purchasedOn} max={todayIso()} onChange={e => onUpdateBike({ purchasedOn: e.target.value })}
              className="w-full data-value text-xs rounded-lg px-2 py-1 outline-none" style={{ ...fieldStyle, cursor: 'pointer' }} />
          </label>
        </div>

        {isBike && <BikePhotoPanel bike={bike} photo={photo} />}
        {isBike && <BikeRides bike={bike} gear={gear} onLink={id => onUpdateBike({ stravaGearId: id })} onDefault={onDefault} />}

        {/* ── Groupset + wheelset (bikes only) ── */}
        {isBike && (
          <div className="px-5 py-4 grid grid-cols-1 sm:grid-cols-2 gap-x-6 gap-y-4" style={rowStyle}>
            <div>
              <p className="section-title mb-2">Groupset</p>
              <div className="flex flex-col gap-2">
                <div className="flex gap-2">
                  <select aria-label="Groupset brand" value={gs.brand ?? ''} onChange={e => onUpdateBike({ groupset: { ...gs, brand: e.target.value, group: '' } })}
                    className="flex-1 min-w-0 text-xs rounded-lg px-2 py-1.5 outline-none" style={fieldStyle}>
                    <option value="">Brand…</option>
                    {GROUPSET_BRANDS.map(b => <option key={b} value={b}>{b}</option>)}
                  </select>
                  <select aria-label="Groupset type" value={gs.actuation ?? ''} onChange={e => onUpdateBike({ groupset: { ...gs, actuation: e.target.value } })}
                    className="flex-1 min-w-0 text-xs rounded-lg px-2 py-1.5 outline-none" style={fieldStyle}>
                    <option value="">Type…</option>
                    {GROUPSET_ACTUATION.map(a => <option key={a} value={a}>{a}</option>)}
                  </select>
                </div>
                {gs.brand && (
                  <select aria-label="Groupset" value={gs.group ?? ''} onChange={e => onUpdateBike({ groupset: { ...gs, group: e.target.value } })}
                    className="w-full text-xs rounded-lg px-2 py-1.5 outline-none" style={fieldStyle}>
                    <option value="">Group…</option>
                    {(GROUPSET_GROUPS[gs.brand] ?? []).map(g => <option key={g} value={g}>{g}</option>)}
                  </select>
                )}
              </div>
            </div>
            <div>
              <p className="section-title mb-2">Wheelset</p>
              <div className="flex flex-col gap-2">
                <BlurInput ariaLabel="Wheelset brand" placeholder="Brand (e.g. Zipp, Enve, Roval)" value={ws.brand}
                  onSave={v => onUpdateBike({ wheelset: { ...ws, brand: v } })} className="w-full text-xs rounded-lg px-2 py-1.5 outline-none" style={fieldStyle} />
                <BlurInput ariaLabel="Wheelset depth" placeholder="Depth (e.g. 50mm, 808, 45/65)" value={ws.depth}
                  onSave={v => onUpdateBike({ wheelset: { ...ws, depth: v } })} className="w-full text-xs rounded-lg px-2 py-1.5 outline-none" style={fieldStyle} />
              </div>
            </div>
          </div>
        )}

        {/* ── Retire: kept with its history, restored from the Retired list ── */}
        <div className="px-5 py-3 flex flex-wrap items-center gap-3" style={rowStyle}>
          {confirmRetire ? (
            <>
              <span className="text-xs" style={{ color: 'var(--color-text)' }}>Retire {bike.name}? Its history stays and you can restore it.</span>
              <button type="button" onClick={onRetire} className="text-[11px] px-3 py-1 rounded-lg font-semibold"
                style={{ backgroundColor: 'var(--color-bad)', color: 'var(--color-white)' }}>Retire</button>
              <button type="button" onClick={() => setConfirmRetire(false)} className="text-[11px] px-3 py-1 rounded-lg font-semibold"
                style={{ backgroundColor: 'rgb(var(--rgb-ink) / 0.08)', color: 'var(--color-text)' }}>Keep it</button>
            </>
          ) : (
            <>
              <button type="button" onClick={() => setConfirmRetire(true)} className="text-[11px] px-3 py-1 rounded-lg font-semibold"
                style={{ backgroundColor: 'rgb(var(--rgb-ink) / 0.06)', color: 'var(--color-bad-text)' }}>Retire this {what}</button>
              <span className="text-[11px]" style={{ color: 'var(--color-text-muted)' }}>Sold it or stopped riding it? Retired {what}s keep their history.</span>
            </>
          )}
        </div>
        </div>}
      </fieldset>}
    </div>
  )
}
