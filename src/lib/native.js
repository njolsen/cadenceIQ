import { Capacitor } from '@capacitor/core'

// The iPhone / iPad app (CIQ-204): the same web app inside a Capacitor shell. NATIVE is true there.
// The app is served from capacitor://localhost, so anything that needs the real site (the API,
// links people open from an email or a share) goes to WEB_ORIGIN instead of the page's own origin.
export const NATIVE = Capacitor.isNativePlatform()
export const WEB_ORIGIN = 'https://cadenceiqcycling.com'

// The address links and email redirects should point at: the site itself, never capacitor://.
export const webOrigin = () => (NATIVE ? WEB_ORIGIN : window.location.origin)

// Where an /api or /auth path is fetched from: the same origin on the web, the site in the app.
export const apiUrl = path => (NATIVE && path.startsWith('/') ? WEB_ORIGIN + path : path)

// Keep the screen on during a ride in the app (iOS has no reliable wake lock in a web view).
// Returns a function that lets it sleep again.
export function keepScreenOn() {
  let live = true
  const plugin = import('@capacitor-community/keep-awake').then(m => m.KeepAwake)
  plugin.then(k => live && k.keepAwake()).catch(() => {})
  return () => { live = false; plugin.then(k => k.allowSleep()).catch(() => {}) }
}
