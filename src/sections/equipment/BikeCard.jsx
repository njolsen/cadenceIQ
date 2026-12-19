import { useState } from 'react'
import Locked from '../../components/Locked'
import { useProfile } from '../../context/ProfileContext'
import { distanceUnit, distanceToDisplay, distanceFromDisplay, formatDistance } from '../../lib/units'
import { todayIso } from '../../lib/dates'
import { BIKE_TYPES, GROUPSET_BRANDS, GROUPSET_GROUPS, GROUPSET_ACTUATION, isAgeBased, deriveStatus, deriveAgeStatus, computeOwned, componentWear } from './garageData'
import ComponentRow from './ComponentRow'
import BikeDiagram from './BikeDiagram'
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

// One bike or piece of equipment: header with wear summary, details, groupset/wheelset,
// components and (bikes only) photo and fits. Every edit is saved through the on… props;
// photo = { url, available, onAttach, onRemove } (CIQ-65).
export default function BikeCard({ bike, components, fits, weightKg, photo, open, onToggle, onUpdateBike, onDefault, onRetire, onAddComponent, onUpdateComponent, onRetireComponent, onSaveFit, fitReports, gear, readOnly = false }) {
  const { profile: { units } } = useProfile()
  const unit = distanceUnit(units)
  const [openComp, setOpenComp] = useState(null)
  const [confirmRetire, setConfirmRetire] = useState(false)
  const [newComp, setNewComp] = useState(null) // { name, limit } while adding
  const isBike = BIKE_TYPES.includes(bike.type)
  const ageBased = isAgeBased(bike)
  const statuses = components.map(c => (ageBased ? deriveAgeStatus(bike.purchasedOn) : deriveStatus(componentWear(c, bike).miles, c.limit)))
  const hasUrgent = statuses.some(s => s === 'overdue' || s === 'now')
  const issueCount = statuses.filter(s => s !== 'good').length
  const healthColor = hasUrgent ? 'var(--color-bad)' : statuses.includes('soon') ? 'var(--color-medium)' : 'var(--color-good)'
  const { groupset, wheelset } = bike
  const gs = groupset ?? {}, ws = wheelset ?? {}
  const chip = { backgroundColor: open ? 'rgb(var(--rgb-white) / 0.12)' : 'rgb(var(--rgb-ink) / 0.07)', color: open ? 'rgb(var(--rgb-white) / 0.70)' : 'var(--color-text-muted)' }

  async function addComponent() {
    if (await onAddComponent({ name: newComp.name.trim(), limit: newComp.limit === '' ? null : distanceFromDisplay(newComp.limit, units) || null, miles: 0, lastReplaced: todayIso() })) setNewComp(null)
  }

  return (
    <div id={`bike-${bike.id}`} className="group rounded-2xl overflow-hidden scroll-mt-4"
      style={{ border: '0.5px solid rgb(var(--rgb-ink) / 0.12)', boxShadow: '0 1px 6px rgb(var(--rgb-ink) / 0.07)' }}>

      {/* ── Header ── */}
      <div onClick={() => { onToggle(); setOpenComp(null); setConfirmRetire(false) }}
        className="w-full px-5 py-4 flex items-center gap-3 cursor-pointer transition-colors"
        style={{ backgroundColor: open ? 'var(--color-navy)' : 'var(--color-white)' }}>
        {isBike && <BikeThumb url={photo.url} name={bike.name} width={56} height={36} dark={open} />}
        <span className="font-semibold text-sm min-w-0 truncate shrink-0 max-w-[50%]" style={{ color: open ? 'var(--color-white)' : 'var(--color-text)' }}>{bike.name}</span>
        <span className="hidden sm:inline data-value text-[11px] whitespace-nowrap" style={{ color: open ? 'rgb(var(--rgb-white) / 0.40)' : 'var(--color-text-muted)' }}>
          {bike.type} · {formatDistance(bike.miles, units)}
        </span>
        {isBike && (gs.brand || ws.brand) && (
          <div className="hidden md:flex items-center gap-1.5 min-w-0">
            {gs.brand && <span className="text-[10px] px-2 py-0.5 rounded font-medium whitespace-nowrap" style={chip}>{gs.brand} {gs.group}{gs.actuation ? ` · ${gs.actuation}` : ''}</span>}
            {ws.brand && <span className="text-[10px] px-2 py-0.5 rounded font-medium whitespace-nowrap" style={chip}>{ws.brand}{ws.depth ? ` ${ws.depth}` : ''}</span>}
          </div>
        )}
        <div className="flex-1" />
        <span className="text-[11px] whitespace-nowrap" style={{ color: open ? 'rgb(var(--rgb-white) / 0.45)' : healthColor }}>
          {issueCount > 0 ? `${issueCount} item${issueCount > 1 ? 's need' : ' needs'} attention` : 'All good'}
        </span>

        {/* Retire — two-step inline confirm */}
        {confirmRetire ? (
          <div className="flex items-center gap-1.5 ml-3" onClick={e => e.stopPropagation()}>
            <span className="text-[11px]" style={{ color: open ? 'rgb(var(--rgb-white) / 0.55)' : 'var(--color-text-muted)' }}>Retire?</span>
            <button onClick={onRetire} className="text-[11px] px-2.5 py-0.5 rounded font-semibold"
              style={{ backgroundColor: 'var(--color-bad)', color: 'var(--color-white)' }}>Yes</button>
            <button onClick={() => setConfirmRetire(false)} className="text-[11px] px-2.5 py-0.5 rounded font-semibold"
              style={{ backgroundColor: open ? 'rgb(var(--rgb-white) / 0.15)' : 'rgb(var(--rgb-ink) / 0.10)', color: open ? 'var(--color-white)' : 'var(--color-text)' }}>No</button>
          </div>
        ) : (
          <button onClick={e => { e.stopPropagation(); setConfirmRetire(true) }} title="Retire" aria-label={`Retire ${bike.name}`}
            className="ml-3 text-[10px] px-2 py-0.5 rounded shrink-0 opacity-0 group-hover:opacity-100 transition-opacity"
            style={{ backgroundColor: open ? 'rgb(var(--rgb-white) / 0.12)' : 'rgb(var(--rgb-ink) / 0.07)', color: open ? 'rgb(var(--rgb-white) / 0.70)' : 'var(--color-text-muted)' }}>
            Retire
          </button>
        )}
        <svg width="10" height="6" viewBox="0 0 10 6" fill="none" className="ml-2 shrink-0 transition-transform"
          style={{ transform: open ? 'rotate(180deg)' : 'none', opacity: 0.4 }}>
          <path d="M1 1l4 4 4-4" stroke={open ? 'var(--color-white)' : 'var(--color-text)'} strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round"/>
        </svg>
      </div>

      {open && <fieldset disabled={readOnly} className="contents">
        {readOnly && (
          <div className="px-5 py-3" style={rowStyle}>
            <Locked feature="garage" note="Free keeps 2 bikes to edit. This one stays here with its history, read-only; retire a bike or move to Base to edit it." />
          </div>
        )}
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

        {/* ── Components ── */}
        <div className="px-5 pt-3.5 pb-2" style={rowStyle}>
          <p className="section-title">Component Wear</p>
        </div>
        {isBike && <BikeDiagram bike={bike} components={components} openId={openComp}
          onPick={id => setOpenComp(prev => (prev === id ? null : id))} />}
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

        {isBike && <BikeFitPanel fits={fits} weightKg={weightKg} onSave={onSaveFit} reports={fitReports} />}
      </fieldset>}
    </div>
  )
}
