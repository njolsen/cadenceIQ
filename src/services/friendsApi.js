import { supabase } from './supabase'
import { FRIENDS_CHANGED } from '../sections/social/friends'

// Friends (CIQ-253): requests, invite links and blocks. Writes go through the database's
// functions (supabase/migrations/20261223100000_friends.sql), which decide who may; declining,
// unfriending and unblocking are plain deletes that row-level security limits to my own.
// Another rider comes back as first name, last initial and photo only.

const MESSAGES = {
  'invalid code': 'That friend link didn’t match anyone. Ask for a new one.',
  'that is you': 'That’s your own friend link.',
  'unblock them first': 'You’ve blocked this rider. Unblock them first.',
  'too many friends': 'You’ve reached 200 friends and requests. Remove one first.',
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

// → [{ userId, firstName, lastInitial, avatarUrl, state, since }]
export async function loadFriends() {
  const rows = await call('friends_list', undefined, 'Couldn’t load your friends')
  return (rows ?? []).map(r => ({ userId: r.user_id, ...riderFromRow(r), state: r.state, since: r.since }))
}

// The other beta testers, for the caller if they're one (CIQ-315), else nobody.
export async function loadBetaRiders() {
  const rows = await call('beta_riders', undefined, 'Couldn’t load suggestions')
  return (rows ?? []).map(r => ({ userId: r.user_id, ...riderFromRow(r) }))
}

// After a change to who's a friend or who's asking, so the badges don't wait for the next check.
async function changed(work) {
  const result = await work
  window.dispatchEvent(new Event(FRIENDS_CHANGED))
  return result
}

export const friendCode = (fresh = false) => call('friend_code', { fresh }, 'Couldn’t get your friend link')

// Whose link this is: { firstName, …, isMe }, or null.
export async function previewFriendCode(invite) {
  const rows = await call('friend_preview', { invite }, 'Couldn’t read that friend link')
  return rows?.[0] ? { ...riderFromRow(rows[0]), isMe: rows[0].is_me } : null
}

// { invite: code } or { target: a group-mate's id } → 'sent' | 'friends'
export const requestFriend = ({ invite = null, target = null }) =>
  changed(call('request_friend', { invite, target }, 'Couldn’t send the request'))

export const acceptFriend = requester => changed(call('accept_friend', { requester }, 'Couldn’t accept the request'))

export const blockRider = target => changed(call('block_rider', { target }, 'Couldn’t block this rider'))

// Decline, cancel or unfriend: the one row between the two riders.
export async function removeFriend(userId, otherId) {
  const { error } = await supabase.from('friendships').delete()
    .or(`and(user_id.eq.${userId},friend_id.eq.${otherId}),and(user_id.eq.${otherId},friend_id.eq.${userId})`)
  if (error) throw fail(error, 'Couldn’t update your friends')
  window.dispatchEvent(new Event(FRIENDS_CHANGED))
}

export async function unblockRider(userId, otherId) {
  const { error } = await supabase.from('rider_blocks').delete().eq('user_id', userId).eq('blocked_id', otherId)
  if (error) throw fail(error, 'Couldn’t unblock this rider')
}
