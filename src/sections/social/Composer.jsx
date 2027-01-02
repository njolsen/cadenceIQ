import { useState } from 'react'
import Avatar from '../../components/Avatar'
import { useProfile } from '../../context/ProfileContext'
import DealForm from './deals/DealForm'
import EventForm from './EventForm'
import CardHeader from '../../components/CardHeader'
import { KINDS } from './socialCreate'

// The top of the feed: post an event, a deal found online or something of the rider's own. Ride
// sharing, a setting, sits in the rail (CIQ-311).
// In the app (CIQ-308) the kinds are picked from the + menu: kind / onKind come from there and
// there's no bar (bar false).
export default function Composer({ onEvent, onDeal, kind: picked, onKind, bar = true }) {
  const { profile } = useProfile()
  const [own, setOwn] = useState(null)
  const open = onKind ? picked : own
  const setOpen = onKind ?? setOwn
  const kind = KINDS.find(k => k.key === open)
  const done = () => setOpen(null)

  if (kind) {
    return (
      <section className="card p-0 overflow-hidden" aria-label={kind.title}>
        <CardHeader icon={kind.Icon} title={kind.title} className="px-5 py-3" />
        {open === 'event'
          ? <EventForm onSave={async row => { await onEvent(row); done() }} onCancel={done} />
          : <DealForm kind={open} onSave={async (row, photos) => { await onDeal(row, photos); done() }} onCancel={done} />}
      </section>
    )
  }
  if (!bar) return null
  return (
    <section className="card px-3 py-2 sm:px-4 sm:py-3 flex items-center gap-3" aria-label="Post to the feed">
      <span className="hidden sm:block"><Avatar firstName={profile.firstName} lastName={profile.lastName} avatarUrl={profile.avatarUrl} size={32} /></span>
      {/* Three even buttons on a phone, 44 px tall; a plain row from sm up */}
      <div className="grid grid-cols-3 gap-2 flex-1 sm:flex sm:flex-wrap sm:gap-x-2 sm:gap-y-1">
        {KINDS.map(k => (
          <button key={k.key} type="button" className="btn-ghost text-[13px] sm:text-xs inline-flex items-center justify-center gap-1.5 min-h-[44px] sm:min-h-[36px] border-thin px-3" onClick={() => setOpen(k.key)}>
            <k.Icon size={14} strokeWidth={1.75} aria-hidden="true" className="shrink-0" /> {k.label}
          </button>
        ))}
      </div>
    </section>
  )
}
