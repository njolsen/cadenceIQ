import { apiFetch } from './apiFetch'

// Sign up from the landing page (CIQ-95), through the server (server/signup.cjs), which makes
// the account with the service key while the owner's switch allows it.

// Turnstile's public site key (Cloudflare); without it the page can't show the captcha, so
// sign-up stays closed here whatever the server says.
export const CAPTCHA_SITE_KEY = import.meta.env.VITE_TURNSTILE_SITE_KEY || ''

// → { open, reason }: reason is 'waitlist' or 'full' when closed. Unreachable → closed.
export async function loadSignupState() {
  if (!CAPTCHA_SITE_KEY) return { open: false, reason: 'waitlist' }
  try {
    const res = await apiFetch('/api/signup')
    if (!res.ok) return { open: false, reason: 'waitlist' }
    const json = await res.json()
    return { open: json.open === true, reason: json.reason ?? null }
  } catch {
    return { open: false, reason: 'waitlist' }
  }
}

// Sends the sign-in link (a new rider gets an invite). Throws with a message to show; the
// error has .waitlist when sign-up closed in the meantime.
export async function signUp(email, captchaToken) {
  let res
  try {
    res = await apiFetch('/api/signup', {
      method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email: email.trim(), agree: true, captchaToken }),
    })
  } catch {
    throw new Error("Can't reach CadenceIQ just now. Try again in a minute.")
  }
  const json = await res.json().catch(() => ({}))
  if (!res.ok) {
    const err = new Error(json.error || "Couldn't create your account just now. Try again in a minute.")
    err.waitlist = Boolean(json.waitlist)
    throw err
  }
}
