import { createContext, useContext, useEffect, useState } from 'react'
import { supabase } from '../services/supabase'

const AuthContext = createContext(null)

// Supabase session for the whole app. When Supabase keys are missing, `enabled` is false and
// the app runs in local-only mode (no sign-in, nothing saved to the database).
export function AuthProvider({ children }) {
  const [session, setSession] = useState(supabase ? undefined : null) // undefined = still checking

  useEffect(() => {
    if (!supabase) return
    supabase.auth.getSession().then(({ data }) => setSession(data.session))
    const { data: { subscription } } = supabase.auth.onAuthStateChange((_event, next) => setSession(next))
    return () => subscription.unsubscribe()
  }, [])

  const value = {
    enabled: !!supabase,
    loading: session === undefined,
    session,
    user: session?.user ?? null,
    signOut: () => supabase?.auth.signOut(),
  }
  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>
}

export function useAuth() {
  return useContext(AuthContext)
}
