import { useLoad } from '../../hooks/useLoad'
import { loadBetaRiders, loadFollows } from '../../services/followsApi'
import { socialAvailable } from '../../services/socialApi'

// Who the rider follows and is followed by (CIQ-317), and the beta testers to suggest (CIQ-315;
// none if they can't be read). → { list, testers, status, error, reload }. A reload keeps the list.
export default function useFollows(userId) {
  const key = socialAvailable(userId) ? userId : null
  const { value, status, error, reload } = useLoad(key, loadFollows, { keep: true })
  const testers = useLoad(key, () => loadBetaRiders().catch(() => []), { keep: true })
  return { list: value ?? [], testers: testers.value ?? [], status: status === 'loading' && value ? 'ready' : status, error, reload }
}
