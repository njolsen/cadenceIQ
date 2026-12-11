import { supabase } from './supabase'

// The landing page's waitlist (CIQ-41), until sign-up opens (CIQ-95). The table takes new rows
// from anyone and gives none back: only the owner reads it, with the service key.

// What the visitor typed → a trimmed email, or null when it can't be one.
export function waitlistEmail(raw) {
  const email = String(raw ?? '').trim()
  return email.length <= 254 && /^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email) ? email : null
}

// Adds the email. Already on the list counts as joined. Throws with a message to show.
export async function joinWaitlist(raw) {
  const email = waitlistEmail(raw)
  if (!email) throw new Error('That doesn\'t look like an email address.')
  if (!supabase) throw new Error('The waitlist isn\'t open on this copy of CadenceIQ.')
  const { error } = await supabase.from('waitlist').insert({ email })
  if (error && error.code !== '23505') throw new Error('Couldn\'t add you just now. Try again in a minute.')
}
