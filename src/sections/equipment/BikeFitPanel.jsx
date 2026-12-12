import { TriangleAlert } from 'lucide-react'
import { useState } from 'react'
import { todayIso } from '../../lib/dates'
import { isRefitNeeded, FIT_MEASUREMENTS } from './garageData'
import FitReport from './FitReport'

const inputStyle = { backgroundColor: 'var(--color-white)', border: '0.5px solid rgb(var(--rgb-ink) / 0.12)', color: 'var(--color-text)' }
const monthYear = iso => new Date(iso + 'T12:00:00').toLocaleDateString('en-US', { month: 'long', year: 'numeric' })

// A bike's fits, newest first. "Edit" changes the latest fit; "New fit" saves another one
// (earlier fits stay as history). onSave(fit) resolves true once saved. reports: see FitReport.
export default function BikeFitPanel({ fits, weightKg, onSave, reports }) {
  const [draft, setDraft] = useState(null) // the fit being edited or added
  const [saving, setSaving] = useState(false)
  const fit = fits[0] ?? null
  const earlier = fits.slice(1)
  const refit = isRefitNeeded(fit, weightKg)

  const startNew = () => setDraft({
    fitDate: todayIso(), fitter: fit?.fitter ?? '', email: fit?.email ?? '', phone: fit?.phone ?? '', weightKg,
    measurements: fit ? fit.measurements.map(m => ({ ...m })) : FIT_MEASUREMENTS.map(label => ({ label, value: '' })),
  })
  const startEdit = () => setDraft({ ...fit, measurements: fit.measurements.map(m => ({ ...m })) })
  const setM = (i, patch) => setDraft(d => ({ ...d, measurements: d.measurements.map((m, j) => (j === i ? { ...m, ...patch } : m)) }))

  async function save() {
    setSaving(true)
    const ok = await onSave(draft)
    setSaving(false)
    if (ok) setDraft(null)
  }

  return (
    <div style={{ borderTop: '0.5px solid rgb(var(--rgb-ink) / 0.10)', backgroundColor: 'var(--color-bg)' }}>
      <div className="px-5 py-4">
        <div className="flex items-center justify-between mb-3">
          <p className="section-title">Bike Fit</p>
          {!draft && (
            <div className="flex items-center gap-1.5">
              {fit && (
                <button onClick={startEdit} className="text-[11px] px-3 py-1 rounded font-medium"
                  style={{ backgroundColor: 'rgb(var(--rgb-ink) / 0.07)', color: 'var(--color-text-muted)' }}>Edit</button>
              )}
              <button onClick={startNew} className="text-[11px] px-3 py-1 rounded font-medium"
                style={{ backgroundColor: 'rgb(var(--rgb-ink) / 0.07)', color: 'var(--color-text-muted)' }}>{fit ? '+ New fit' : '+ Add fit'}</button>
            </div>
          )}
        </div>

        {draft ? (
          <div className="space-y-3">
            <div className="grid grid-cols-2 gap-3">
              {[['Fit date', 'fitDate', 'date', ''], ['Fitter name', 'fitter', 'text', 'e.g. Retül @ Trek Store'],
                ['Fitter email', 'email', 'email', 'fitter@studio.com'], ['Fitter phone', 'phone', 'tel', '+1 (512) 555-0100']].map(([label, field, type, ph]) => (
                <label key={field} className="block">
                  <span className="section-title mb-1.5 block">{label}</span>
                  <input type={type} placeholder={ph} max={type === 'date' ? todayIso() : undefined}
                    className={`w-full rounded-xl px-3 py-2 text-sm outline-none ${type === 'date' ? 'data-value' : ''}`} style={inputStyle}
                    value={draft[field] ?? ''} onChange={ev => setDraft(d => ({ ...d, [field]: ev.target.value }))} />
                </label>
              ))}
            </div>
            <div>
              <p className="section-title mb-1.5">Measurements</p>
              <div className="space-y-1.5">
                {draft.measurements.map((m, i) => (
                  <div key={i} className="flex items-center gap-2">
                    <input value={m.label} onChange={ev => setM(i, { label: ev.target.value })} placeholder="Measurement"
                      className="flex-1 rounded-xl px-3 py-1.5 text-sm outline-none" style={inputStyle} />
                    <input value={m.value} onChange={ev => setM(i, { value: ev.target.value })} placeholder="e.g. 710 mm"
                      className="w-36 rounded-xl px-3 py-1.5 text-sm outline-none data-value" style={inputStyle} />
                    <button onClick={() => setDraft(d => ({ ...d, measurements: d.measurements.filter((_, j) => j !== i) }))}
                      aria-label={`Remove ${m.label || 'measurement'}`} className="text-sm px-1 hover:opacity-50" style={{ color: 'var(--color-text-muted)' }}>×</button>
                  </div>
                ))}
              </div>
              <button onClick={() => setDraft(d => ({ ...d, measurements: [...d.measurements, { label: '', value: '' }] }))}
                className="mt-2 text-[11px] font-semibold" style={{ color: 'var(--color-blue-text)' }}>+ Add measurement</button>
            </div>
            <div className="flex gap-2 justify-end">
              <button onClick={() => setDraft(null)} className="px-3 py-1.5 rounded-xl text-sm"
                style={{ color: 'var(--color-text-muted)', border: 'var(--border)' }}>Cancel</button>
              <button onClick={save} disabled={!draft.fitDate || saving} className="btn-primary" style={{ opacity: draft.fitDate && !saving ? 1 : 0.4 }}>
                {saving ? 'Saving…' : 'Save fit'}
              </button>
            </div>
          </div>
        ) : !fit ? (
          <p className="text-sm" style={{ color: 'var(--color-text-muted)' }}>No fit recorded yet.</p>
        ) : (
          <div className="space-y-3">
            {refit && (
              <div className="rounded-xl px-4 py-3 flex items-start gap-3"
                style={{ backgroundColor: 'rgb(var(--rgb-medium) / 0.08)', border: '0.5px solid rgb(var(--rgb-medium) / 0.3)' }}>
                <TriangleAlert size={15} className="shrink-0 mt-0.5" style={{ color: 'var(--color-medium-text)' }} />
                <div>
                  <p className="text-sm font-medium" style={{ color: 'var(--color-medium-text)' }}>Refit recommended</p>
                  <p className="text-xs mt-0.5" style={{ color: 'var(--color-text-muted)' }}>
                    Weight has changed {Math.round(Math.abs(weightKg - fit.weightKg) * 10) / 10} kg since your {monthYear(fit.fitDate)} fit.
                  </p>
                </div>
              </div>
            )}
            <div className="flex flex-wrap gap-x-8 gap-y-2">
              {[['Last fit', monthYear(fit.fitDate)], ['Fitter', fit.fitter], ['Email', fit.email], ['Phone', fit.phone]]
                .filter(([, v]) => v).map(([label, v]) => (
                  <div key={label}>
                    <p className="section-title mb-1">{label}</p>
                    <p className="text-sm font-medium">{v}</p>
                  </div>
                ))}
            </div>
            <FitReport fit={fit} reports={reports} />
            {fit.measurements.length > 0 && (
              <div className="grid grid-cols-3 gap-2">
                {fit.measurements.map(m => (
                  <div key={m.label} className="rounded-xl px-3 py-2.5" style={{ backgroundColor: 'var(--color-white)', border: '0.5px solid rgb(var(--rgb-ink) / 0.10)' }}>
                    <p className="text-[11px] font-medium mb-1" style={{ color: 'var(--color-text-muted)' }}>{m.label}</p>
                    <p className="data-value text-base font-semibold" style={{ color: 'var(--color-text)' }}>{m.value || '—'}</p>
                  </div>
                ))}
              </div>
            )}
            {earlier.length > 0 && (
              <div>
                <p className="section-title mb-1">Earlier fits</p>
                {earlier.map(f => (
                  <p key={f.id} className="text-xs" style={{ color: 'var(--color-text-muted)' }}>
                    <span className="font-medium" style={{ color: 'var(--color-text)' }}>{monthYear(f.fitDate)}</span>
                    {f.fitter && ` · ${f.fitter}`}
                    {f.measurements.length > 0 && ` · ${f.measurements.map(m => `${m.label} ${m.value}`).join(', ')}`}
                    {f.report && ' · report attached'}
                  </p>
                ))}
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  )
}
