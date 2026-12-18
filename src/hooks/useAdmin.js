import { useLoad } from './useLoad'
import { useAuth } from '../context/AuthContext'
import { isAdmin } from '../services/testersApi'

// Is the signed-in rider the owner (a row in app_admins, CIQ-190)? Only decides what the
// Settings drawer shows: the admin routes answer riders 403 and RLS hides the rows anyway.
// → true only once the check says so; loading, failed or signed out = false.
export function useAdmin() {
  const { user } = useAuth()
  const userId = user?.id
  const loaded = useLoad(userId ? String(userId) : null, () => isAdmin(userId))
  return loaded.status === 'ready' && loaded.value === true
}
