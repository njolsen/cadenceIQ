import { useAuth } from '../../context/AuthContext'
import SignInScreen from './SignInScreen'

// Shows the app only to a signed-in user. Local-only mode (no Supabase keys) skips sign-in.
export default function AuthGate({ children }) {
  const { enabled, loading, session } = useAuth()
  if (!enabled) return children
  if (loading) return <div className="h-screen" style={{ backgroundColor: 'var(--color-navy, #0A1628)' }} />
  if (!session) return <SignInScreen />
  return children
}
