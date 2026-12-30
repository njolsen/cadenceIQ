import useFollowRequests from './useFollowRequests'
import useQuestionsWaiting from './useQuestionsWaiting'
import { requestsLabel } from '../sections/social/follows'
import { waitingLabel } from '../sections/social/deals/questions'

// What's waiting on Social, for its badge in the nav and the app's tab bar: follow requests
// (CIQ-317) and questions on the rider's deals (CIQ-295). → { count, label(name) }, where label
// is the item's accessible name, or undefined when nothing's waiting.
export default function useSocialWaiting(userId) {
  const { count: requests } = useFollowRequests(userId)
  const questions = useQuestionsWaiting(userId)
  const parts = [requests && requestsLabel(requests), questions && waitingLabel(questions)].filter(Boolean)
  return { count: requests + questions, label: name => (parts.length ? [name, ...parts].join(', ') : undefined) }
}
