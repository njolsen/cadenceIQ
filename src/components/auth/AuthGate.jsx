import { useAuth } from '../../context/AuthContext'
import { needsPassword } from '../../lib/passwords'
import SignInScreen from './SignInScreen'
import SetPasswordScreen from './SetPasswordScreen'

// Shows the app only to a signed-in user with a password (CIQ-286). Local-only mode (no Supabase
// keys) skips sign-in.
export default function AuthGate({ children }) {
  const { enabled, loading, session, user, resetting } = useAuth()
  if (!enabled) return children
  if (loading) return <div className="h-screen" style={{ backgroundColor: 'var(--color-navy)' }} />
  if (!session) return <SignInScreen />
  if (resetting || needsPassword(user)) return <SetPasswordScreen />
  return children
}
