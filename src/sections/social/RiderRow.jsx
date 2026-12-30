import Avatar from '../../components/Avatar'
import { memberName } from './events'

// A rider in a list: photo, first name and last initial, then what can be done.
export default function RiderRow({ rider, note, children }) {
  return (
    <li className="px-5 py-2.5 flex items-center gap-3 text-sm flex-wrap" style={{ borderTop: 'var(--border)' }}>
      <Avatar firstName={rider.firstName} lastName={rider.lastInitial} avatarUrl={rider.avatarUrl} size={32} />
      <span className="flex-1 min-w-[7rem]">
        <span className="block truncate">{memberName(rider)}</span>
        {note && <span className="block text-xs" style={{ color: 'var(--color-text-muted)' }}>{note}</span>}
      </span>
      <span className="flex items-center gap-1.5 ml-auto">{children}</span>
    </li>
  )
}
