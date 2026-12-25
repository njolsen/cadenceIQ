import { createContext, useContext, useEffect, useState } from 'react'
import { supabase } from '../services/supabase'
import { cameFromResetLink } from '../lib/authLink'
import { PASSWORD_CHANGED_KEY } from '../lib/passwords'

const AuthContext = createContext(null)

// Read at load, before Supabase takes the session out of the address.
const FROM_RESET_LINK = cameFromResetLink(window.location)

// Supabase session for the whole app. When Supabase keys are missing, `enabled` is false and
// the app runs in local-only mode (no sign-in, nothing saved to the database). The session is
// kept in this browser until the rider signs out or changes their password (CIQ-287).
export function AuthProvider({ children }) {
  const [session, setSession] = useState(supabase ? undefined : null) // undefined = still checking
  const [resetting, setResetting] = useState(FROM_RESET_LINK)

  useEffect(() => {
    if (!supabase) return
    supabase.auth.getSession().then(({ data }) => setSession(data.session))
    const { data: { subscription } } = supabase.auth.onAuthStateChange((event, next) => {
      if (event === 'PASSWORD_RECOVERY') setResetting(true)
      if (event === 'SIGNED_OUT') setResetting(false)
      setSession(next)
    })
    return () => subscription.unsubscribe()
  }, [])

  const value = {
    enabled: !!supabase,
    loading: session === undefined,
    session,
    user: session?.user ?? null,
    resetting,
    // This device only: other devices stay signed in.
    signOut: () => supabase?.auth.signOut({ scope: 'local' }),
    // After a password change: every device, this one too. Throws when it couldn't.
    signOutAfterPasswordChange: async () => {
      sessionStorage.setItem(PASSWORD_CHANGED_KEY, '1')
      const { error } = await supabase.auth.signOut({ scope: 'global' })
      if (error) { sessionStorage.removeItem(PASSWORD_CHANGED_KEY); throw error }
    },
  }
  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>
}

export function useAuth() {
  return useContext(AuthContext)
}
