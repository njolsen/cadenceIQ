import { supabase } from './supabase'
import { FRIENDS_CHANGED } from '../sections/social/friends'

// Inviting friends into a group (CIQ-316). The friend joins or declines; only the database
// functions write (migration 20261227120000_group_invites.sql).

function fail(message, error) {
  const err = new Error(message)
  err.cause = error
  return err
}

async function run(query, message) {
  const { data, error } = await query
  if (error) throw fail(message, error)
  return data
}

// The badge and the invitation cards look again at once.
const changed = () => window.dispatchEvent(new Event(FRIENDS_CHANGED))

// Invitations waiting for the rider's answer.
export async function loadMyInvites() {
  const rows = await run(supabase.rpc('my_group_invites'), 'Couldn’t load your invitations')
  return (rows ?? []).map(r => ({ groupId: r.group_id, groupName: r.group_name, firstName: r.first_name, lastInitial: r.last_initial, avatarUrl: r.avatar_url }))
}

// Who the rider has invited to a group and hasn't heard from.
export async function loadSentInvites(groupId, userId) {
  const rows = await run(supabase.from('group_invites').select('user_id').eq('group_id', groupId).eq('invited_by', userId), 'Couldn’t load the invitations')
  return rows.map(r => r.user_id)
}

export const inviteToGroup = (groupId, userId) =>
  run(supabase.rpc('invite_to_group', { gid: groupId, target: userId }), 'Couldn’t send the invitation')

export async function acceptInvite(groupId) {
  await run(supabase.rpc('accept_group_invite', { gid: groupId }), 'Couldn’t join that group')
  changed()
}

// Declined by the invited rider, or taken back by the one who asked.
export async function removeInvite(groupId, userId) {
  await run(supabase.from('group_invites').delete().eq('group_id', groupId).eq('user_id', userId), 'Couldn’t remove the invitation')
  changed()
}
