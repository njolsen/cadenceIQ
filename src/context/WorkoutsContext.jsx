import { createContext, useContext, useEffect, useRef, useState, useCallback } from 'react'

// Single source of truth for user-created calendar items (`ciq_user_workouts`).
// Shape: { 'YYYY-MM-DD': [{ id, type, name, ... }] }
// localStorage is the fast local copy; the API server (data/user-workouts.json) is authoritative.

const STORAGE_KEY = 'ciq_user_workouts'
const WorkoutsContext = createContext(null)

function readLocal() {
  try { return JSON.parse(localStorage.getItem(STORAGE_KEY) ?? '{}') }
  catch { return {} }
}

export function WorkoutsProvider({ children }) {
  const [userWorkouts, setState] = useState(readLocal)
  // Set by local mutations so the change is pushed to the server; server-originated loads aren't echoed back.
  const dirtyRef = useRef(false)

  // On mount: merge the server copy over localStorage (server is authoritative)
  useEffect(() => {
    fetch('/api/user-workouts')
      .then(r => (r.ok ? r.json() : null))
      .then(serverData => {
        if (!serverData || !Object.keys(serverData).length) return
        setState(prev => ({ ...prev, ...serverData }))
      })
      .catch(() => {}) // server unavailable — localStorage copy is fine
  }, [])

  // Persist every change locally; push local mutations to the server
  useEffect(() => {
    try { localStorage.setItem(STORAGE_KEY, JSON.stringify(userWorkouts)) } catch { /* storage full/blocked */ }
    if (!dirtyRef.current) return
    dirtyRef.current = false
    fetch('/api/user-workouts', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(userWorkouts),
    }).catch(() => {}) // fire-and-forget; localStorage already has the save
  }, [userWorkouts])

  // Functional updater: fn(prev) => next. Return prev unchanged to skip a write.
  const updateWorkouts = useCallback(fn => {
    setState(prev => {
      const next = fn(prev)
      if (next !== prev) dirtyRef.current = true
      return next
    })
  }, [])

  const addWorkout = useCallback((dateStr, workout) => {
    updateWorkouts(prev => ({ ...prev, [dateStr]: [...(prev[dateStr] ?? []), workout] }))
  }, [updateWorkouts])

  const removeWorkout = useCallback((dateStr, workoutId) => {
    updateWorkouts(prev => ({ ...prev, [dateStr]: (prev[dateStr] ?? []).filter(w => w.id !== workoutId) }))
  }, [updateWorkouts])

  const replaceWorkout = useCallback((dateStr, updated) => {
    updateWorkouts(prev => ({ ...prev, [dateStr]: (prev[dateStr] ?? []).map(w => (w.id === updated.id ? updated : w)) }))
  }, [updateWorkouts])

  return (
    <WorkoutsContext.Provider value={{ userWorkouts, updateWorkouts, addWorkout, removeWorkout, replaceWorkout }}>
      {children}
    </WorkoutsContext.Provider>
  )
}

// eslint-disable-next-line react-refresh/only-export-components
export function useUserWorkouts() {
  const ctx = useContext(WorkoutsContext)
  if (!ctx) throw new Error('useUserWorkouts must be used inside <WorkoutsProvider>')
  return ctx
}
