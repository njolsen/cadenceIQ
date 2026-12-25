// Email + password sign-in (CIQ-286). Supabase keeps only a hash of the password; these are the
// app's rules and words around it. MIN matches the project's setting (docs/deploy.md).

export const PASSWORD = { MIN: 10, MAX: 72 } // bcrypt reads 72 characters

// sessionStorage: shown once on the sign-in screen after a change signed every device out (CIQ-287).
export const PASSWORD_CHANGED_KEY = 'ciq_password_changed'

// Supabase can't be asked whether an account has a password, so setting one marks the user.
export const PASSWORD_MARK = { password_set: true }
export const needsPassword = user => Boolean(user) && user.user_metadata?.password_set !== true

// → why this can't be saved as a new password, or null.
export function passwordError(password, repeat) {
  if (password.length < PASSWORD.MIN) return `Use at least ${PASSWORD.MIN} characters.`
  if (password.length > PASSWORD.MAX) return `Use at most ${PASSWORD.MAX} characters.`
  if (password !== repeat) return "The two passwords don't match."
  return null
}

const tooMany = msg => /rate limit|too many|security purposes/i.test(msg)

export function signInError(error) {
  const msg = error?.message ?? ''
  if (/invalid login credentials/i.test(msg)) return "That email and password don't match. Try again, or use Forgot password."
  if (tooMany(msg)) return 'Too many attempts. Wait a minute and try again.'
  return "Couldn't sign you in. Check your connection and try again."
}

export function linkError(error) {
  const msg = error?.message ?? ''
  if (/signups not allowed|user not found/i.test(msg)) return 'There is no CadenceIQ account for that email.'
  if (tooMany(msg)) return 'Too many attempts. Wait a minute and try again.'
  return 'Could not send the link. Check your connection and try again.'
}

export function saveError(error) {
  const msg = error?.message ?? ''
  if (error?.code === 'reauthentication_needed' || /reauthentication/i.test(msg)) return 'For your security, sign out, sign in with an email link, then set the password.'
  if (error?.code === 'same_password' || /different from the old/i.test(msg)) return 'That is your current password. Choose a new one.'
  if (error?.code === 'weak_password' || /weak|at least|characters/i.test(msg)) return 'That password is too easy to guess. Try a longer one.'
  if (tooMany(msg)) return 'Too many attempts. Wait a minute and try again.'
  return "Couldn't save the password. Check your connection and try again."
}
