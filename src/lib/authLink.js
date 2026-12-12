// Whether this page load came from a Supabase email link (sign-in, invite, sign-up): the
// session (or the link's error) arrives in the address, as #access_token=… / #error=… or
// ?code=… / ?token_hash=…. The landing page (CIQ-96) sends those visits straight into the app,
// so a sign-in link never stops at the portal. Read it before Supabase tidies the address.
export function cameFromEmailLink({ hash = '', search = '' } = {}) {
  return /(^|[#&?])(access_token|refresh_token|code|token_hash|error_description)=/.test(`${hash}&${search}`)
}
