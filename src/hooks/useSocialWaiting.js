import useFriendRequests from './useFriendRequests'
import useQuestionsWaiting from './useQuestionsWaiting'
import { invitesLabel, requestsLabel } from '../sections/social/friends'
import { waitingLabel } from '../sections/social/deals/questions'

// What's waiting on Social, for its badge in the nav and the app's tab bar: friend requests
// (CIQ-315), group invitations (CIQ-316) and questions on the rider's deals (CIQ-295). → { count, label(name) }, where
// label is the item's accessible name, or undefined when nothing's waiting.
export default function useSocialWaiting(userId) {
  const { count: requests, invites: { length: invites } } = useFriendRequests(userId)
  const questions = useQuestionsWaiting(userId)
  const parts = [requests && requestsLabel(requests), invites && invitesLabel(invites), questions && waitingLabel(questions)].filter(Boolean)
  return { count: requests + invites + questions, label: name => (parts.length ? [name, ...parts].join(', ') : undefined) }
}
