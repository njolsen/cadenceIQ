import { useState } from 'react'
import DealPhotoPicker from './DealPhotoPicker'
import Field from '../Field'
import { FIELD_INPUT as input, FIELD_INPUT_STYLE as inputStyle } from '../fieldStyles'
import FormButtons from '../FormButtons'
import { AUDIENCES, CONDITIONS, DEAL_KINDS, dealRow, dealToForm, emptyDeal, ITEM_TYPES, LIMITS } from './deals'

const muted = { color: 'var(--color-text-muted)' }

// Post or edit a deal (CIQ-275). onSave(row, photos) resolves when saved; throws to show an error.
// photos: a listing's photos as the picker holds them (CIQ-278), always [] for a found deal.
// The kind (a deal found online, or the rider's own listing) is chosen by the button that opened the form.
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
    <form onSubmit={submit} className="px-5 py-4 space-y-3" data-testid="deal-form"
      style={{ borderTop: 'var(--border)', backgroundColor: 'rgb(var(--rgb-blue) / 0.03)' }}>
      <p className="text-[13px]" style={muted}>{DEAL_KINDS.find(k => k.key === form.kind).hint}</p>
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
        <Field label="Title" need="required" className="sm:col-span-2">
          <input className={input} style={inputStyle} value={form.title} onChange={set('title')} maxLength={LIMITS.title}
            placeholder={isLink ? 'Carbon wheelset, 40% off' : 'My 54 cm road bike'} />
        </Field>
        {/* Short fields pair up on a phone too, so the form is shorter */}
        <div className="grid grid-cols-2 gap-3 sm:col-span-2">
          <Field label="What it is">
            <select className={input} style={inputStyle} value={form.itemType} onChange={set('itemType')}>
              {ITEM_TYPES.map(t => <option key={t} value={t}>{t}</option>)}
            </select>
          </Field>
          <Field label="Brand" need="optional">
            <input className={input} style={inputStyle} value={form.brand} onChange={set('brand')} maxLength={LIMITS.brand} />
          </Field>
          <Field label={isLink ? 'Deal price, $' : 'Asking price, $'} need="optional">
            <input className={input} style={inputStyle} value={form.price} onChange={set('price')} inputMode="decimal" />
          </Field>
          {isLink ? (
            <Field label="Usual price, $" need="optional">
              <input className={input} style={inputStyle} value={form.wasPrice} onChange={set('wasPrice')} inputMode="decimal" />
            </Field>
          ) : (
            <Field label="Condition">
              <select className={input} style={inputStyle} value={form.condition} onChange={set('condition')}>
                {CONDITIONS.map(c => <option key={c.key} value={c.key}>{c.label}</option>)}
              </select>
            </Field>
          )}
        </div>
        <Field label={isLink ? 'Link to the deal' : 'Link, like your own listing elsewhere'} need={isLink ? 'required' : 'optional'} className={isLink ? 'sm:col-span-2' : ''}>
          <input className={input} style={inputStyle} value={form.url} onChange={set('url')} maxLength={LIMITS.url}
            inputMode="url" placeholder="https://" />
        </Field>
        {!isLink && (
          <Field label="Area: a town, never your address" need="optional">
            <input className={input} style={inputStyle} value={form.area} onChange={set('area')} maxLength={LIMITS.area} />
          </Field>
        )}
        <Field label="Note" need="optional" className="sm:col-span-2">
          <textarea className={input} style={inputStyle} rows={2} value={form.note} onChange={set('note')} maxLength={LIMITS.note}
            placeholder={isLink ? 'Code, sizes left, when it ends' : 'Size, what’s been replaced, how to try it'} />
        </Field>
        {!isLink && <DealPhotoPicker photos={photos} urls={photoUrls} onChange={setPhotos} disabled={busy} />}
        <fieldset className="sm:col-span-2">
          <legend className="text-[13px] mb-1.5" style={muted}>Who sees it</legend>
          <div className="flex flex-col sm:flex-row gap-2">
            {AUDIENCES.map(a => (
              <label key={a.key} className="flex items-start gap-2 text-sm flex-1 rounded px-3 py-2 cursor-pointer"
                style={{ border: 'var(--border)', backgroundColor: form.audience === a.key ? 'rgb(var(--rgb-blue) / 0.06)' : 'var(--color-surface)' }}>
                <input type="radio" name="deal-audience" value={a.key} checked={form.audience === a.key} onChange={set('audience')} className="mt-1" />
                <span>{a.label}<span className="block text-[13px]" style={muted}>{a.hint}</span></span>
              </label>
            ))}
          </div>
        </fieldset>
      </div>
      <p className="text-[13px]" style={muted}>
        CadenceIQ doesn’t handle payments. Riders sort out a sale between themselves. Nothing stolen or illegal. Never post your address or phone number.
      </p>
      {error && <p className="text-[13px]" role="alert" style={{ color: 'var(--color-bad-text)' }}>{error}</p>}
      <FormButtons busy={busy} label={deal ? 'Save' : 'Post'} onCancel={onCancel} />
    </form>
  )
}
