// Installing CadenceIQ on a phone or computer (CIQ-32): the manifest and icons make it installable;
// this works out how to tell the rider to do it, and keeps the browser's install prompt for later.

// Running from the home screen / as an installed app already?
export function isInstalled(win = globalThis.window) {
  if (!win) return false
  return win.navigator?.standalone === true || Boolean(win.matchMedia?.('(display-mode: standalone)').matches)
}

// 'ios' (iPhone, iPad, also an iPad that says it's a Mac), 'android' or 'desktop'.
export function installPlatform({ userAgent = '', maxTouchPoints = 0 } = {}) {
  if (/iPhone|iPad|iPod/.test(userAgent) || (/Macintosh/.test(userAgent) && maxTouchPoints > 1)) return 'ios'
  if (/Android/.test(userAgent)) return 'android'
  return 'desktop'
}

// What to tell the rider. canPrompt: the browser gave us its install prompt (Chrome, Edge, Android).
export function installSteps(platform, canPrompt) {
  if (canPrompt) return 'Adds CadenceIQ to your home screen or apps, with its own icon and window.'
  if (platform === 'ios') return 'In Safari, tap Share, then Add to Home Screen.'
  if (platform === 'android') return "In Chrome's ⋮ menu, tap Add to Home screen (or Install app)."
  return "In Chrome or Edge, use the install icon in the address bar, or the menu's Install CadenceIQ. Safari: File › Add to Dock."
}

// The browser offers its prompt once, early (beforeinstallprompt); main.jsx starts listening at load.
let deferred = null
const listeners = new Set()

export function captureInstallPrompt(win = globalThis.window) {
  if (!win) return
  win.addEventListener('beforeinstallprompt', e => {
    e.preventDefault() // no mini-infobar: the Settings card offers it instead
    deferred = e
    listeners.forEach(fn => fn(true))
  })
  win.addEventListener('appinstalled', () => {
    deferred = null
    listeners.forEach(fn => fn(false))
  })
}

export const canPromptInstall = () => deferred !== null

export function onInstallPromptChange(fn) {
  listeners.add(fn)
  return () => listeners.delete(fn)
}

// Shows the browser's own install dialog; resolves true when the rider accepted.
export async function promptInstall() {
  const e = deferred
  if (!e) return false
  deferred = null // a prompt can be used once
  listeners.forEach(fn => fn(false))
  await e.prompt()
  const choice = await e.userChoice
  return choice?.outcome === 'accepted'
}
