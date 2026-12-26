import { NavLink } from 'react-router-dom'
import { Activity, Bike, Users } from 'lucide-react'
import { useAuth } from '../../context/AuthContext'
import CountBadge from '../CountBadge'
import useQuestionsWaiting from '../../hooks/useQuestionsWaiting'
import { waitingLabel } from '../../sections/social/deals/questions'
import { NAV_ITEMS } from './navItems'

const ICONS = { '/athlete': Activity, '/social': Users, '/equipment': Bike }

// The iPhone app's tab bar (CIQ-306): Athlete, Social and Garage at the bottom of the screen, an
// icon over a short label, the active one in blue. Social carries the questions-waiting badge
// (CIQ-295). It sits above the iPhone's home indicator (safe-area inset). App only (APP_LAYOUT).
export default function BottomTabBar() {
  const { user } = useAuth()
  const waiting = useQuestionsWaiting(user?.id ?? null)
  return (
    <nav aria-label="Main" data-testid="bottom-tabs" className="shrink-0 grid grid-cols-3 px-3 pt-1.5"
      style={{ backgroundColor: 'var(--color-surface)', borderTop: '1px solid var(--color-line)', paddingBottom: 'max(6px, env(safe-area-inset-bottom))' }}>
      {NAV_ITEMS.map(({ to, short }) => {
        const Icon = ICONS[to]
        return (
          <NavLink key={to} to={to}
            aria-label={to === '/social' && waiting ? `${short}, ${waitingLabel(waiting)}` : short}
            className="relative h-12 flex flex-col items-center justify-center gap-0.5 text-[11px]"
            style={({ isActive }) => ({ color: isActive ? 'var(--color-blue-text)' : 'var(--color-text-muted)', fontWeight: isActive ? 600 : 500 })}>
            <Icon size={24} strokeWidth={1.9} aria-hidden="true" />
            <span aria-hidden="true">{short}</span>
            {to === '/social' && (
              <span className="absolute top-0 left-1/2 ml-1.5"><CountBadge count={waiting} testId="tab-questions-waiting" /></span>
            )}
          </NavLink>
        )
      })}
    </nav>
  )
}
