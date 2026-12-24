import { ExternalLink, Tag } from 'lucide-react'
import Avatar from '../../../components/Avatar'
import { memberName } from '../groups'
import { AUDIENCES, canRenew, dealLine, isExpired, ownState, percentOff, postedAgo, safeLink } from './deals'

const money = n => `$${n.toLocaleString(undefined, { minimumFractionDigits: n % 1 ? 2 : 0, maximumFractionDigits: 2 })}`

// One deal or listing (CIQ-275). The link opens at the shop, never through CadenceIQ, and
// carries no referrer; the poster gets Edit, Mark sold, Renew and Delete.
export default function DealCard({ deal, rider, mine, now, onEdit, onSold, onRenew, onDelete, busy }) {
  const link = deal.url ? safeLink(deal.url) : null
  const off = percentOff(deal)
  const expired = isExpired(deal, now)
  const ended = deal.status === 'sold' || expired
  return (
    <article className="card px-5 py-3 space-y-2" aria-label={deal.title} data-testid="deal-card"
      style={ended ? { opacity: 0.75 } : undefined}>
      <div className="flex gap-3">
        <Avatar firstName={rider?.firstName} lastName={rider?.lastInitial} avatarUrl={rider?.avatarUrl} size={32} />
        <div className="min-w-0 flex-1">
          <p className="text-xs" style={{ color: 'var(--color-text-muted)' }}>
            {mine ? 'You' : memberName(rider)} · {deal.kind === 'link' ? 'found a deal' : 'selling'} · {postedAgo(deal.createdAt, now)}
            {mine && ` · ${AUDIENCES.find(a => a.key === deal.audience)?.label}`}
          </p>
          <h3 className="text-[15px] font-semibold leading-snug break-words" style={{ color: 'var(--color-text)' }}>{deal.title}</h3>
          <p className="text-xs mt-0.5" style={{ color: 'var(--color-text-muted)' }}>{dealLine(deal)}</p>
        </div>
        <div className="text-right shrink-0">
          {deal.price != null && <p className="text-[15px] font-semibold tabular-nums" style={{ color: 'var(--color-text)' }}>{money(deal.price)}</p>}
          {deal.wasPrice != null && <p className="text-xs line-through tabular-nums" style={{ color: 'var(--color-text-muted)' }}>{money(deal.wasPrice)}</p>}
          {off != null && (
            <span className="inline-flex items-center gap-1 text-xs font-medium rounded px-1.5 py-0.5 mt-0.5"
              style={{ color: 'var(--color-good-text)', backgroundColor: 'rgb(var(--rgb-good) / 0.1)' }}>
              <Tag size={11} strokeWidth={1.75} aria-hidden="true" /> {off}% off
            </span>
          )}
          {deal.status === 'sold' && <p className="text-xs font-medium" style={{ color: 'var(--color-text-muted)' }}>Sold</p>}
        </div>
      </div>
      {deal.note && <p className="text-sm whitespace-pre-line break-words" style={{ color: 'var(--color-text)' }}>{deal.note}</p>}
      <div className="flex flex-wrap items-center gap-2">
        {link && (
          <a href={link.href} target="_blank" rel="noopener noreferrer nofollow ugc" referrerPolicy="no-referrer"
            className="btn-ghost text-xs inline-flex items-center gap-1" data-testid="deal-link">
            View at {link.host} <ExternalLink size={12} strokeWidth={1.75} aria-hidden="true" />
          </a>
        )}
        {mine && (
          <>
            <span className="text-xs" style={{ color: 'var(--color-text-muted)' }}>{ownState(deal, now)}</span>
            <span className="flex-1" />
            {deal.status === 'active' && !expired && <button type="button" className="btn-ghost text-xs" onClick={onEdit} disabled={busy}>Edit</button>}
            {deal.kind === 'listing' && <button type="button" className="btn-ghost text-xs" onClick={onSold} disabled={busy}>{deal.status === 'sold' ? 'Not sold' : 'Mark sold'}</button>}
            {(canRenew(deal, now) || (deal.status === 'active' && expired)) && <button type="button" className="btn-ghost text-xs" onClick={onRenew} disabled={busy}>Renew</button>}
            <button type="button" className="btn-ghost text-xs" onClick={onDelete} disabled={busy}>Delete</button>
          </>
        )}
      </div>
    </article>
  )
}
