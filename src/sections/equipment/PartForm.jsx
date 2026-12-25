import { useState } from 'react'
import { PART_TYPES, PART_STATUSES, BIKE_TYPE } from './partsData'
import { safeLink } from '../../lib/links'

const fieldStyle = { border: 'var(--border)', backgroundColor: 'var(--color-white)', color: 'var(--color-text)' }
const field = 'w-full text-xs rounded-lg px-2 py-1.5 outline-none'

// Add or edit one part, or with bike a wishlist bike (type Bike, always on the wishlist, CIQ-276).
// onSave(fields) resolves true once saved (the form then closes); on false it stays open with
// what was typed. A link is optional and must be plain https (safeLink).
export default function PartForm({ part, bike = false, onSave, onCancel }) {
  const [d, setD] = useState({
    name: part?.name ?? '', type: bike ? BIKE_TYPE : (part?.type ?? 'Wheels'), brand: part?.brand ?? '',
    status: bike ? 'wishlist' : (part?.status ?? 'owned'),
    price: part?.price == null ? '' : String(part.price), condition: part?.condition ?? '', note: part?.note ?? '',
    url: part?.url ?? '',
  })
  const [saving, setSaving] = useState(false)
  const set = k => e => setD(x => ({ ...x, [k]: e.target.value }))
  const priceOk = d.price === '' || Number(d.price) >= 0
  const linkOk = !d.url.trim() || Boolean(safeLink(d.url))
  const ok = d.name.trim() && priceOk && linkOk

  async function submit(e) {
    e.preventDefault()
    if (!ok) return
    setSaving(true)
    const saved = await onSave({ ...d, price: d.price === '' ? null : Number(d.price), url: d.url.trim() || null })
    setSaving(false)
    if (saved) onCancel()
  }

  return (
    <form onSubmit={submit} className="px-4 py-3 grid grid-cols-2 sm:grid-cols-4 gap-2.5" style={{ backgroundColor: 'rgb(var(--rgb-ink) / 0.03)' }}>
      <label className="col-span-2">
        <span className="section-title block mb-1">Name</span>
        <input autoFocus value={d.name} onChange={set('name')} placeholder={bike ? 'e.g. Canyon Aeroad CF SLX' : 'e.g. Zipp 303 Firecrest'} className={field} style={fieldStyle} />
      </label>
      {!bike && (
        <label>
          <span className="section-title block mb-1">Type</span>
          <select value={d.type} onChange={set('type')} className={field} style={fieldStyle}>
            {PART_TYPES.map(t => <option key={t}>{t}</option>)}
          </select>
        </label>
      )}
      <label>
        <span className="section-title block mb-1">Brand</span>
        <input value={d.brand} onChange={set('brand')} className={field} style={fieldStyle} />
      </label>
      {!bike && (
        <label>
          <span className="section-title block mb-1">Status</span>
          <select value={d.status} onChange={set('status')} className={field} style={fieldStyle}>
            {Object.entries(PART_STATUSES).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
          </select>
        </label>
      )}
      <label>
        <span className="section-title block mb-1">{d.status === 'owned' ? 'Paid ($)' : 'Expected ($)'}</span>
        <input type="number" min="0" step="any" value={d.price} onChange={set('price')} className={`${field} data-value`}
          style={{ ...fieldStyle, ...(priceOk ? {} : { border: '1px solid var(--color-bad)' }) }} />
      </label>
      <label className="col-span-2">
        <span className="section-title block mb-1">Condition</span>
        <input value={d.condition} onChange={set('condition')} placeholder="New in box, lightly used…" className={field} style={fieldStyle} />
      </label>
      <label className="col-span-2">
        <span className="section-title block mb-1">Link</span>
        <input type="url" inputMode="url" value={d.url} onChange={set('url')} placeholder="https://" className={field}
          style={{ ...fieldStyle, ...(linkOk ? {} : { border: '1px solid var(--color-bad)' }) }} aria-invalid={!linkOk} />
        {!linkOk && <span className="block text-[11px] mt-0.5" style={{ color: 'var(--color-bad-text)' }}>Use a plain https:// link.</span>}
      </label>
      <label className="col-span-2">
        <span className="section-title block mb-1">Note</span>
        <input value={d.note} onChange={set('note')} className={field} style={fieldStyle} />
      </label>
      <div className="col-span-2 sm:col-span-4 flex justify-end gap-2">
        <button type="button" onClick={onCancel} className="text-[11px] px-3 py-1 rounded-lg"
          style={{ color: 'var(--color-text-muted)', backgroundColor: 'rgb(var(--rgb-ink) / 0.06)' }}>Cancel</button>
        <button type="submit" disabled={!ok || saving} className="btn-primary text-[11px] px-3 py-1 rounded-lg font-semibold"
          style={{ opacity: ok && !saving ? 1 : 0.4 }}>{saving ? 'Saving…' : part ? (bike ? 'Save bike' : 'Save part') : (bike ? 'Add bike' : 'Add part')}</button>
      </div>
    </form>
  )
}
