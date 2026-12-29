import { supabase } from './supabase'
import { FOLLOWS_CHANGED } from '../sections/social/follows'

// Following riders (CIQ-317): a follow is approved by the rider followed. Writes go through the
// database's functions (supabase/migrations/20261228100000_follows_events.sql), which decide who
// may; declining, unfollowing, removing a follower and unblocking are plain deletes that row-level
// security limits to my own. Another rider comes back as first name, last initial and photo only.

const MESSAGES = {
  'invalid code': 'That link didn’t match anyone. Ask for a new one.',
  'that is you': 'That’s your own link.',
  'unblock them first': 'You’ve blocked this rider. Unblock them first.',
  'too many follows': 'You’re following 500 riders. Unfollow one first.',
  'no request': 'That request was withdrawn.',
}

function fail(error, fallback) {
  const err = new Error(MESSAGES[error?.message] ?? fallback)
  err.cause = error
  return err
}

async function call(fn, args, fallback) {
  const { data, error } = await supabase.rpc(fn, args)
  if (error) throw fail(error, fallback)
  return data
}

const riderFromRow = r => ({
  firstName: r.first_name ?? '', lastInitial: r.last_initial ?? '', avatarUrl: r.avatar_url ?? null,
})

// → [{ userId, firstName, lastInitial, avatarUrl, following, follower, blocked, since }]
export async function loadFollows() {
  const rows = await call('follows_list', undefined, 'Couldn’t load who you follow')
  return (rows ?? []).map(r => ({
    userId: r.user_id, ...riderFromRow(r), following: r.following, follower: r.follower, blocked: r.blocked, since: r.since,
  }))
}

// The other beta testers, for the caller if they're one (CIQ-315), else nobody.
export async function loadBetaRiders() {
  const rows = await call('beta_riders', undefined, 'Couldn’t load suggestions')
  return (rows ?? []).map(r => ({ userId: r.user_id, ...riderFromRow(r) }))
}

// After a change, so the badges don't wait for the next check.
async function changed(work) {
  const result = await work
  window.dispatchEvent(new Event(FOLLOWS_CHANGED))
  return result
}

export const followCode = (fresh = false) => call('friend_code', { fresh }, 'Couldn’t get your link')

// Whose link this is: { firstName, …, isMe }, or null.
export async function previewFollowCode(invite) {
  const rows = await call('friend_preview', { invite }, 'Couldn’t read that link')
  return rows?.[0] ? { ...riderFromRow(rows[0]), isMe: rows[0].is_me } : null
}

// { invite: code } or { target: rider id } → 'sent' | 'following'
export const followRider = ({ invite = null, target = null }) =>
  changed(call('follow_rider', { invite, target }, 'Couldn’t follow'))

export const approveFollow = requester => changed(call('accept_follow', { requester }, 'Couldn’t approve the request'))

export const blockRider = target => changed(call('block_rider', { target }, 'Couldn’t block this rider'))

async function drop(followerId, followeeId) {
  const { error } = await supabase.from('follows').delete().eq('follower_id', followerId).eq('followee_id', followeeId)
  if (error) throw fail(error, 'Couldn’t save that')
  window.dispatchEvent(new Event(FOLLOWS_CHANGED))
}

export const unfollow = (userId, otherId) => drop(userId, otherId)          // or cancel my request
export const removeFollower = (userId, otherId) => drop(otherId, userId)    // or decline theirs

export async function unblockRider(userId, otherId) {
  const { error } = await supabase.from('rider_blocks').delete().eq('user_id', userId).eq('blocked_id', otherId)
  if (error) throw fail(error, 'Couldn’t unblock this rider')
}
