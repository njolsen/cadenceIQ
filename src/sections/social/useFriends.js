import { useLoad } from '../../hooks/useLoad'
import { loadBetaRiders, loadFriends } from '../../services/friendsApi'
import { socialAvailable } from '../../services/socialApi'

// The rider's friends, requests and blocks, shared by the Friends tab and group member lists,
// and the beta testers to suggest (CIQ-315; none if they can't be read).
// → { list, testers, status, error, reload }. A reload keeps the list on screen.
export default function useFriends(userId) {
  const key = socialAvailable(userId) ? userId : null
  const { value, status, error, reload } = useLoad(key, loadFriends, { keep: true })
  const testers = useLoad(key, () => loadBetaRiders().catch(() => []), { keep: true })
  return { list: value ?? [], testers: testers.value ?? [], status: status === 'loading' && value ? 'ready' : status, error, reload }
}
