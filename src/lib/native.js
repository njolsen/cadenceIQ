import { Capacitor } from '@capacitor/core'

// The iPhone / iPad app (CIQ-204): the same web app inside a Capacitor shell. NATIVE is true there.
// The app is served from capacitor://localhost, so anything that needs the real site (the API,
// links people open from an email or a share) goes to WEB_ORIGIN instead of the page's own origin.
export const NATIVE = Capacitor.isNativePlatform()
export const WEB_ORIGIN = 'https://cadenceiqcycling.com'

// The iPhone app's layout (CIQ-306): a bottom tab bar, a slim top bar, Feedback in the avatar menu
// and tighter screens. On in the app only; the website never changes. A development build (never
// production) can preview it with localStorage ciq_app_layout = '1', which the e2e tests use.
function previewing() {
  try { return import.meta.env.DEV && window.localStorage.getItem('ciq_app_layout') === '1' } catch { return false }
}
export const APP_LAYOUT = NATIVE || previewing()

// The iPhone's status bar and home indicator (CIQ-307). In the app the page fills the whole screen
// (viewport-fit=cover, with Capacitor's contentInset 'never'), and global.css keeps the top bar,
// full-screen overlays and full-height screens clear of them, scoped to html.ciq-app so the website
// never changes. Called once from main.jsx.
// No zooming in the app (CIQ-309): pinching, double-tapping or tapping into a field zoomed the web
// view and broke the layout. The viewport is locked at 1 (which also stops iOS zooming into a
// field whose text is under 16px), Safari's pinch gestures are cancelled, and touch-action in
// global.css stops double-tap zoom. The website keeps zooming.
export function setUpAppScreen(doc = document) {
  if (!APP_LAYOUT) return
  doc.documentElement.classList.add('ciq-app')
  const meta = doc.querySelector('meta[name=viewport]')
  if (meta) meta.content = appViewport(meta.content, NATIVE)
  for (const g of ['gesturestart', 'gesturechange']) doc.addEventListener(g, e => e.preventDefault(), { passive: false })
}

// The viewport for the app: zoom locked; viewport-fit=cover only in the real app (CIQ-307).
export function appViewport(content, native) {
  const parts = content.split(',').map(p => p.trim()).filter(p => p && !/^(maximum-scale|minimum-scale|user-scalable|viewport-fit)=/.test(p))
  parts.push('maximum-scale=1', 'user-scalable=no')
  if (native) parts.push('viewport-fit=cover')
  return parts.join(', ')
}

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
