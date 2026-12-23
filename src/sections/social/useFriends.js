import { useLoad } from '../../hooks/useLoad'
import { loadFriends } from '../../services/friendsApi'
import { socialAvailable } from '../../services/socialApi'

// The rider's friends, requests and blocks, shared by the Friends tab and group member lists.
// → { list, status, error, reload }
export default function useFriends(userId) {
  const { value, status, error, reload } = useLoad(socialAvailable(userId) ? userId : null, loadFriends, { keep: true })
  return { list: value ?? [], status, error, reload }
}
