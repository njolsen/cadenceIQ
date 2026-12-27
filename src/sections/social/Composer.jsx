import { useState } from 'react'
import { Settings2 } from 'lucide-react'
import Avatar from '../../components/Avatar'
import { useProfile } from '../../context/ProfileContext'
import DealForm from './deals/DealForm'
import EventForm from './EventForm'
import { KINDS } from './socialCreate'


// The top of the feed: post an event, a deal found online or something of the rider's own, and
// Ride sharing, which decides who sees the rider's rides here.
// In the app (CIQ-308) the kinds are picked from the + menu: kind / onKind come from there and
// there's no bar (bar false).
export default function Composer({ groups, onEvent, onDeal, onSharing, kind: picked, onKind, bar = true }) {
  const { profile } = useProfile()
  const [own, setOwn] = useState(null)
  const open = onKind ? picked : own
  const setOpen = onKind ?? setOwn
  const kind = KINDS.find(k => k.key === open)
  const done = () => setOpen(null)

  if (kind) {
    return (
      <section className="card p-0 overflow-hidden" aria-label={kind.title}>
        <p className="section-title px-5 py-3">{kind.title}</p>
        {open === 'event'
          ? <EventForm groups={groups} onSave={async (row, groupId) => { await onEvent(row, groupId); done() }} onCancel={done} />
          : <DealForm kind={open} onSave={async (row, photos) => { await onDeal(row, photos); done() }} onCancel={done} />}
      </section>
    )
  }
  if (!bar) return null
  return (
    <section className="card px-3 py-2 sm:px-4 sm:py-3 flex items-center gap-3" aria-label="Post to the feed">
      <span className="hidden sm:block"><Avatar firstName={profile.firstName} lastName={profile.lastName} avatarUrl={profile.avatarUrl} size={32} /></span>
      <div className="flex flex-wrap gap-x-2 gap-y-1 flex-1">
        {KINDS.map(k => (
          <button key={k.key} type="button" className="btn-ghost text-xs inline-flex items-center gap-1.5 min-h-[36px]" onClick={() => setOpen(k.key)}>
            <k.Icon size={14} strokeWidth={1.75} aria-hidden="true" /> {k.label}
          </button>
        ))}
        <button type="button" className="btn-ghost text-xs inline-flex items-center gap-1.5 min-h-[36px] sm:ml-auto" onClick={onSharing}>
          <Settings2 size={14} strokeWidth={1.75} aria-hidden="true" /> Ride sharing
        </button>
      </div>
    </section>
  )
}
