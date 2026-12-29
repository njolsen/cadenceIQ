import { useState } from 'react'
import { useLoad } from '../../hooks/useLoad'
import { loadScoreboard } from '../../services/scoreboardApi'
import { socialAvailable } from '../../services/socialApi'

// The scoreboard's data, for its page and My profile. → { data, status, error, reload, now }
export default function useScoreboard(userId) {
  const { value, status, error, reload } = useLoad(socialAvailable(userId) ? `board:${userId}` : null, loadScoreboard, { keep: true })
  const [now] = useState(() => Date.now())
  return { data: value, status, error, reload, now }
}
