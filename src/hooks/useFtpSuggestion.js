import { useEffect, useState } from 'react'
import { useAuth } from '../context/AuthContext'
import { loadPowerRides } from '../services/ridesApi'
import { suggestFtp } from '../lib/ftpEstimate'
import { todayIso } from '../lib/dates'

// The FTP suggestion from the rider's saved rides (CIQ-143), while `active` (FTP is empty).
// → null while loading, in local-only mode or when the rides can't be read; else suggestFtp()'s
// answer ({ ftp, ride, … } or { ftp: null, reason }). The banner, profile setup and the Profile
// drawer share one read per rider and day.
const cache = new Map()

function suggestionFor(userId) {
  const today = todayIso()
  const key = `${userId}:${today}`
  if (!cache.has(key)) {
    cache.set(key, loadPowerRides(userId, today)
      .then(rows => (rows ? suggestFtp(rows, today) : null))
      .catch(() => { cache.delete(key); return null }))
  }
  return cache.get(key)
}

export function useFtpSuggestion(active) {
  const { user } = useAuth()
  const userId = user?.id ?? null
  const [result, setResult] = useState({ key: null, value: null })
  useEffect(() => {
    if (!active || !userId) return
    let live = true
    suggestionFor(userId).then(value => { if (live) setResult({ key: userId, value }) })
    return () => { live = false }
  }, [active, userId])
  return active && result.key === userId ? result.value : null
}
