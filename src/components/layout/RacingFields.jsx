import { DISCIPLINES } from '../../lib/raceCategories'

const FIELD_STYLE = { border: 'var(--border)', backgroundColor: 'rgb(var(--rgb-ink) / 0.03)' }

// The Profile drawer's Racing section (CIQ-63): USA Cycling license number and the rider's
// category per discipline. Entered by hand: USA Cycling has no public lookup to read them from.
export default function RacingFields({ license, categories, onLicense, onCategory }) {
  return (
    <section>
      <p className="section-title">Racing</p>
      <p className="text-[11px] mt-0.5 mb-3" style={{ color: 'var(--color-text-muted)' }}>
        Your USA Cycling categories, shown on your Athlete page. Leave a discipline blank if you don&apos;t race it.
      </p>
      <div className="space-y-3">
        <div>
          <label htmlFor="usac-license" className="text-[11px] font-medium block mb-1" style={{ color: 'var(--color-text-muted)' }}>
            USA Cycling license #
          </label>
          <input id="usac-license" inputMode="numeric" maxLength={10}
            className="data-value w-full rounded-xl px-3 py-2 text-sm outline-none" style={FIELD_STYLE}
            placeholder="Optional"
            value={license}
            onChange={e => onLicense(e.target.value.replace(/\D/g, ''))} />
        </div>
        <div className="grid grid-cols-2 gap-3">
          {DISCIPLINES.map(d => (
            <div key={d.id}>
              <label htmlFor={`cat-${d.id}`} className="text-[11px] font-medium block mb-1" style={{ color: 'var(--color-text-muted)' }}>
                {d.label}
              </label>
              <select id={`cat-${d.id}`} className="w-full rounded-xl px-3 py-2 text-sm outline-none" style={FIELD_STYLE}
                value={categories[d.id] ?? ''}
                onChange={e => onCategory(d.id, e.target.value)}>
                <option value="">—</option>
                {d.cats.map(c => <option key={c} value={c}>{c === 'Pro' ? 'Pro' : `Cat ${c}`}</option>)}
              </select>
            </div>
          ))}
        </div>
      </div>
    </section>
  )
}
