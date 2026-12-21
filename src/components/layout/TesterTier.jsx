import { useState } from 'react'
import { TIERS, BETA } from '../../lib/tiers'
import { setTesterTier } from '../../services/testersApi'

const field = { border: 'var(--border)', backgroundColor: 'var(--color-white)' }

// One tester's tier in the owner's Testers card (CIQ-159): Free / Base / Peak and the grant's last
// day (Base until the beta ends by default). Saves the beta grant; Free removes it. The thank-you
// year after the beta (CIQ-197) is shown, not edited here.
export default function TesterTier({ tester, onSaved }) {
  const [tier, setTier] = useState(tester.grant?.tier ?? 'free')
  const [endsOn, setEndsOn] = useState(tester.grant?.endsOn ?? BETA.endsOn)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState(null)
  const changed = tier !== (tester.grant?.tier ?? 'free') || (tier !== 'free' && endsOn !== tester.grant?.endsOn)

  async function save() {
    setBusy(true); setError(null)
    try {
      await setTesterTier(tester.id, tier, tier === 'free' ? undefined : endsOn)
      await onSaved()
    } catch (err) {
      setError(err.message)
    }
    setBusy(false)
  }

  const name = tester.name || tester.email
  return (
    <div className="flex flex-wrap items-center gap-1.5 mt-1">
      <select value={tier} onChange={e => setTier(e.target.value)} aria-label={`${name}'s tier`}
        className="text-[11px] px-1.5 py-0.5 rounded" style={field}>
        {TIERS.map(t => <option key={t.key} value={t.key}>{t.name}</option>)}
      </select>
      {tier !== 'free' && (
        <label className="text-[10px] flex items-center gap-1" style={{ color: 'var(--color-text-muted)' }}>
          until
          <input type="date" value={endsOn} onChange={e => setEndsOn(e.target.value)} aria-label={`${name}'s grant ends`}
            className="text-[11px] px-1.5 py-0.5 rounded data-value" style={field} />
        </label>
      )}
      {changed && (
        <button type="button" onClick={save} disabled={busy || (tier !== 'free' && !endsOn)}
          className="text-[11px] px-2.5 py-0.5 rounded-full font-medium disabled:opacity-50"
          style={{ backgroundColor: 'rgb(var(--rgb-blue) / 0.10)', color: 'var(--color-blue-text)', border: '0.5px solid rgb(var(--rgb-blue) / 0.25)' }}>
          {busy ? 'Saving…' : 'Save'}
        </button>
      )}
      {tester.thanks && (
        <span className="text-[10px]" style={{ color: 'var(--color-text-muted)' }}>
          then a thank-you year of Base to <span className="data-value">{tester.thanks.endsOn}</span>
        </span>
      )}
      {error && <span className="text-[10px]" style={{ color: 'var(--color-bad-text)' }}>{error}</span>}
    </div>
  )
}
