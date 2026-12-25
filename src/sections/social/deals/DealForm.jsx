import { useState } from 'react'
import DealPhotoPicker from './DealPhotoPicker'
import { AUDIENCES, CONDITIONS, DEAL_KINDS, dealRow, dealToForm, emptyDeal, ITEM_TYPES, LIMITS } from './deals'

const input = 'w-full rounded px-2.5 py-1.5 text-sm'
const inputStyle = { border: 'var(--border)', backgroundColor: 'var(--color-surface)' }
const label = 'block text-xs'
const labelStyle = { color: 'var(--color-text-muted)' }

// Post or edit a deal (CIQ-275). onSave(row, photos) resolves when saved; throws to show an error.
// photos: a listing's photos as the picker holds them (CIQ-278), always [] for a found deal.
export default function DealForm({ deal, kind = 'link', photoUrls, onSave, onCancel }) {
  const [form, setForm] = useState(() => (deal ? dealToForm(deal) : emptyDeal(kind)))
  const [photos, setPhotos] = useState(() => (deal?.photos ?? []).map(path => ({ path })))
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState(null)
  const set = key => e => setForm(f => ({ ...f, [key]: e.target.value }))
  const isLink = form.kind === 'link'

  async function submit(e) {
    e.preventDefault()
    const { row, error: problem } = dealRow(form)
    if (problem) { setError(problem); return }
    setBusy(true)
    setError(null)
    try { await onSave(row, form.kind === 'listing' ? photos : []) } catch (err) { setError(err.message); setBusy(false) }
  }

  return (
    <form onSubmit={submit} className="px-5 py-4 space-y-2.5" data-testid="deal-form"
      style={{ borderTop: 'var(--border)', backgroundColor: 'rgb(var(--rgb-blue) / 0.03)' }}>
      {!deal && (
        <div role="radiogroup" aria-label="What are you posting" className="flex flex-wrap gap-2">
          {DEAL_KINDS.map(k => (
            <button key={k.key} type="button" role="radio" aria-checked={form.kind === k.key}
              className={`tab-pill ${form.kind === k.key ? 'active' : ''}`}
              onClick={() => setForm(f => ({ ...emptyDeal(k.key), title: f.title, note: f.note, audience: f.audience, price: f.price, url: f.url, brand: f.brand }))}>
              {k.label}
            </button>
          ))}
        </div>
      )}
      <p className="text-xs" style={labelStyle}>{DEAL_KINDS.find(k => k.key === form.kind).hint}</p>
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
        <label className={`${label} sm:col-span-2`} style={labelStyle}>
          Title
          <input className={input} style={inputStyle} value={form.title} onChange={set('title')} maxLength={LIMITS.title}
            placeholder={isLink ? 'Carbon wheelset, 40% off' : 'My 54 cm road bike'} />
        </label>
        <label className={label} style={labelStyle}>
          What it is
          <select className={input} style={inputStyle} value={form.itemType} onChange={set('itemType')}>
            {ITEM_TYPES.map(t => <option key={t} value={t}>{t}</option>)}
          </select>
        </label>
        <label className={label} style={labelStyle}>
          Brand (optional)
          <input className={input} style={inputStyle} value={form.brand} onChange={set('brand')} maxLength={LIMITS.brand} />
        </label>
        <label className={label} style={labelStyle}>
          {isLink ? 'Deal price, $ (optional)' : 'Asking price, $ (optional)'}
          <input className={input} style={inputStyle} value={form.price} onChange={set('price')} inputMode="decimal" />
        </label>
        {isLink ? (
          <label className={label} style={labelStyle}>
            Usual price, $ (optional)
            <input className={input} style={inputStyle} value={form.wasPrice} onChange={set('wasPrice')} inputMode="decimal" />
          </label>
        ) : (
          <label className={label} style={labelStyle}>
            Condition
            <select className={input} style={inputStyle} value={form.condition} onChange={set('condition')}>
              {CONDITIONS.map(c => <option key={c.key} value={c.key}>{c.label}</option>)}
            </select>
          </label>
        )}
        <label className={`${label} ${isLink ? 'sm:col-span-2' : ''}`} style={labelStyle}>
          {isLink ? 'Link to the deal' : 'Link (optional, like your own listing elsewhere)'}
          <input className={input} style={inputStyle} value={form.url} onChange={set('url')} maxLength={LIMITS.url}
            inputMode="url" placeholder="https://" />
        </label>
        {!isLink && (
          <label className={label} style={labelStyle}>
            Area (optional, a town, never your address)
            <input className={input} style={inputStyle} value={form.area} onChange={set('area')} maxLength={LIMITS.area} />
          </label>
        )}
        <label className={`${label} sm:col-span-2`} style={labelStyle}>
          Note (optional)
          <textarea className={input} style={inputStyle} rows={2} value={form.note} onChange={set('note')} maxLength={LIMITS.note}
            placeholder={isLink ? 'Code, sizes left, when it ends' : 'Size, what’s been replaced, how to try it'} />
        </label>
        {!isLink && <DealPhotoPicker photos={photos} urls={photoUrls} onChange={setPhotos} disabled={busy} />}
        <fieldset className="sm:col-span-2">
          <legend className={label} style={labelStyle}>Who sees it</legend>
          <div className="flex flex-col sm:flex-row gap-2 mt-1">
            {AUDIENCES.map(a => (
              <label key={a.key} className="flex items-start gap-2 text-sm flex-1 rounded px-2.5 py-1.5 cursor-pointer"
                style={{ border: 'var(--border)', backgroundColor: form.audience === a.key ? 'rgb(var(--rgb-blue) / 0.06)' : 'var(--color-surface)' }}>
                <input type="radio" name="deal-audience" value={a.key} checked={form.audience === a.key} onChange={set('audience')} className="mt-1" />
                <span>{a.label}<span className="block text-xs" style={labelStyle}>{a.hint}</span></span>
              </label>
            ))}
          </div>
        </fieldset>
      </div>
      <p className="text-xs" style={labelStyle}>
        CadenceIQ doesn’t handle payments. Riders sort out a sale between themselves. Nothing stolen or illegal. Never post your address or phone number.
      </p>
      {error && <p className="text-xs" role="alert" style={{ color: 'var(--color-bad-text)' }}>{error}</p>}
      <div className="flex gap-2">
        <button type="submit" className="btn-primary text-xs" disabled={busy}>{busy ? 'Saving…' : deal ? 'Save' : 'Post'}</button>
        <button type="button" className="btn-ghost text-xs" onClick={onCancel} disabled={busy}>Cancel</button>
      </div>
    </form>
  )
}
