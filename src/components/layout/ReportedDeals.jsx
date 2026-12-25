import { useCallback, useEffect, useState } from 'react'
import SafeLink from '../SafeLink'
import { loadReportedDeals, moderateDeal } from '../../services/dealsApi'
import { dealPhotoUrls } from '../../services/dealPhotosApi'
import DealPhotos from '../../sections/social/deals/DealPhotos'
import { REPORT_REASONS, reasonsLine, topReason } from '../../sections/social/deals/deals'
import { memberName } from '../../sections/social/groups'

const when = iso => new Date(iso).toLocaleDateString('en-US', { month: 'short', day: 'numeric' })

// Settings → Admin → Reported deals (CIQ-277): deals riders reported since the owner last
// looked, most reports first, with the reasons counted and their notes, never who reported.
// Remove hides it from everyone but its poster, who is told the reason picked here; Keep
// clears the reports so far (a deal held at 3 shows again). A listing's photos show too (CIQ-278):
// Storage lets the owner read them only while the listing is reported.
export default function ReportedDeals() {
  const [state, setState] = useState({ status: 'loading', items: [], error: null })
  const [reasons, setReasons] = useState({})
  const [busy, setBusy] = useState(null)
  const [photoUrls, setPhotoUrls] = useState({})

  const reload = useCallback(async () => {
    try {
      const items = await loadReportedDeals()
      setState({ status: 'ready', items, error: null })
      dealPhotoUrls(items.flatMap(d => d.photos)).then(setPhotoUrls).catch(() => {})
    } catch (err) {
      setState(s => ({ ...s, status: 'error', error: err.message }))
    }
  }, [])
  useEffect(() => { reload() }, [reload])

  async function act(item, action) {
    setBusy(item.id)
    try {
      await moderateDeal(item.id, action, action === 'remove' ? (reasons[item.id] ?? topReason(item.reasons)) : null)
      setState(s => ({ ...s, items: s.items.filter(d => d.id !== item.id), error: null }))
    } catch (err) {
      setState(s => ({ ...s, error: err.message }))
    } finally { setBusy(null) }
  }

  return (
    <div className="rounded-2xl p-4" style={{ border: 'var(--border)', backgroundColor: 'rgb(var(--rgb-blue) / 0.03)' }} data-testid="reported-deals">
      <div className="flex items-baseline justify-between gap-3">
        <p className="text-sm font-semibold">Reported deals</p>
        <p className="text-[11px] data-value" style={{ color: 'var(--color-text-muted)' }}>{state.items.length} to look at</p>
      </div>
      {state.status === 'loading' && <p className="text-[11px] mt-2" style={{ color: 'var(--color-text-muted)' }}>Loading reports…</p>}
      {state.error && (
        <p className="text-[11px] mt-2" style={{ color: 'var(--color-bad-text)' }}>
          {state.error}{' '}<button onClick={reload} className="font-semibold underline" style={{ color: 'var(--color-blue-text)' }}>Retry</button>
        </p>
      )}
      {state.status === 'ready' && state.items.length === 0 && (
        <p className="text-[11px] mt-2" style={{ color: 'var(--color-text-muted)' }}>No reported deals.</p>
      )}
      <div className="mt-2 flex flex-col gap-2">
        {state.items.map(d => (
          <div key={d.id} className="rounded-xl p-2.5 space-y-1.5" style={{ border: 'var(--border)', backgroundColor: 'var(--color-white)' }}
            data-testid="reported-deal" aria-label={d.title}>
            <div className="flex items-baseline gap-2 flex-wrap">
              <p className="text-xs font-semibold break-words" style={{ color: 'var(--color-text)' }}>{d.title}</p>
              {d.held && (
                <span className="text-[10px] font-medium px-1.5 py-px rounded-full" style={{ color: 'var(--color-bad-text)', backgroundColor: 'rgb(var(--rgb-bad) / 0.08)' }}>
                  Hidden until you look
                </span>
              )}
            </div>
            <p className="text-[11px]" style={{ color: 'var(--color-text-muted)' }}>
              {memberName(d)} · {d.kind === 'link' ? 'a deal' : 'a listing'} · {d.itemType} · posted {when(d.createdAt)}{d.status === 'sold' ? ' · sold' : ''}
            </p>
            <p className="text-[11px] data-value" style={{ color: 'var(--color-text)' }}>
              {d.reports} {d.reports === 1 ? 'report' : 'reports'}: {reasonsLine(d.reasons)}
            </p>
            <DealPhotos title={d.title} paths={d.photos} urls={photoUrls} />
            {d.note && <p className="text-[11px] whitespace-pre-line break-words" style={{ color: 'var(--color-text-muted)' }}>Their note: {d.note}</p>}
            {d.notes.map((n, i) => (
              <p key={i} className="text-[11px] break-words pl-2" style={{ color: 'var(--color-text)', borderLeft: 'var(--border)' }}>{n}</p>
            ))}
            <div className="flex flex-wrap items-center gap-2 pt-0.5">
              <SafeLink url={d.url} className="btn-ghost text-[11px] inline-flex" short />
              <span className="flex-1" />
              <select aria-label="Remove because" className="rounded px-1.5 py-0.5 text-[11px]" style={{ border: 'var(--border)', backgroundColor: 'var(--color-surface)' }}
                value={reasons[d.id] ?? topReason(d.reasons)} onChange={e => setReasons(r => ({ ...r, [d.id]: e.target.value }))}>
                {REPORT_REASONS.map(r => <option key={r.key} value={r.key}>{r.label}</option>)}
              </select>
              <button type="button" className="btn-ghost text-[11px]" disabled={busy === d.id} onClick={() => act(d, 'remove')}>Remove</button>
              <button type="button" className="btn-ghost text-[11px]" disabled={busy === d.id} onClick={() => act(d, 'keep')}>Keep</button>
            </div>
          </div>
        ))}
      </div>
    </div>
  )
}
