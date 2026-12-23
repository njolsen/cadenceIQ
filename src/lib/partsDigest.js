import { reminderDetail } from '../sections/equipment/serviceReminders.js'

// The weekly parts email (CIQ-91): the same list as the in-app service reminders (CIQ-23), sent
// by the nightly job (server/partsDigest.cjs) to riders who turned it on in Settings, and only
// when something is at 80%+ of its limit. Pure: when it's due, and the email's words.

export const DIGEST = {
  EVERY_DAYS: 7,          // at most one email a week
  MAX_ITEMS: 12,          // the rest is "and N more" with the link
  SETTINGS_PATH: '/athlete?settings=email', // where it's turned off (TopNav opens that section)
  GARAGE_PATH: '/equipment',
  UNSUBSCRIBE_PAGE: '/unsubscribe',            // the page with the one-click button (CIQ-254); the token goes after '#'
  UNSUBSCRIBE_API: '/api/email/unsubscribe',   // where mail apps' own Unsubscribe button posts (RFC 8058)
}

const DAY_MS = 86400000

// Is a digest due? on: the rider's setting; sentAt: the last one (ISO) or null.
export function digestDue({ on, sentAt }, now = Date.now()) {
  if (!on) return false
  if (!sentAt) return true
  const last = Date.parse(sentAt)
  return !Number.isFinite(last) || now - last >= DIGEST.EVERY_DAYS * DAY_MS - DAY_MS / 2 // half a day of slack for the job's start time
}

// Email clients don't read CSS variables, so the email uses the tokens' values (tokens.css):
// --color-text, --color-blue-text, --color-text-muted.
const escapeHtml = s => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]))

// One reminder as a line: "Chain on Road bike: 2,710 of 2,500 mi (replace now)".
export function digestLine(r, units) {
  const state = r.level === 'due' ? 'replace now' : 'replace soon'
  return `${r.name} on ${r.bikeName}: ${reminderDetail(r, units)} (${state})`
}

// The email for a rider's reminders (serviceReminders()), or null when there's nothing to say.
// No name or other personal details: the address it goes to is all it needs. appUrl: the site's
// origin, e.g. https://cadenceiqcycling.com. unsubToken: the rider's one-click unsubscribe token
// (server/unsubscribe.cjs), or null: then the email links to Settings only and has no headers.
export function digestEmail({ reminders, units, appUrl, unsubToken = null }) {
  if (!reminders?.length) return null
  const due = reminders.filter(r => r.level === 'due').length
  const shown = reminders.slice(0, DIGEST.MAX_ITEMS)
  const more = reminders.length - shown.length
  const subject = due
    ? `${due} part${due === 1 ? '' : 's'} to replace now`
    : `${reminders.length} part${reminders.length === 1 ? '' : 's'} to replace soon`
  const garage = `${appUrl}${DIGEST.GARAGE_PATH}`
  const settings = `${appUrl}${DIGEST.SETTINGS_PATH}`
  const lines = shown.map(r => digestLine(r, units))
  const intro = 'These parts are at 80% or more of their limit in My Garage:'
  const off = 'You get this because the weekly parts email is on. Turn it off in Settings:'
  const stop = unsubToken ? `${appUrl}${DIGEST.UNSUBSCRIBE_PAGE}#${encodeURIComponent(unsubToken)}` : null
  const text = [intro, '', ...lines.map(l => `- ${l}`), ...(more ? [`- and ${more} more`] : []), '',
    `Open My Garage: ${garage}`, '', `${off} ${settings}`, ...(stop ? [`Or stop it with one click: ${stop}`] : [])].join('\n')
  const li = lines.map(l => `<li style="margin:0 0 6px">${escapeHtml(l)}</li>`).join('')
  const html = `<div style="font-family:Inter,Arial,sans-serif;font-size:14px;line-height:1.5;color:#18212C">` +
    `<p>${intro}</p><ul style="padding-left:18px">${li}${more ? `<li>and ${more} more</li>` : ''}</ul>` +
    `<p><a href="${escapeHtml(garage)}" style="color:#1F63D6;font-weight:600">Open My Garage</a></p>` +
    `<p style="font-size:12px;color:#5A6573">${off} <a href="${escapeHtml(settings)}" style="color:#1F63D6">Settings</a>` +
    `${stop ? `, or <a href="${escapeHtml(stop)}" style="color:#1F63D6">unsubscribe with one click</a>` : ''}.</p></div>`
  const headers = unsubToken ? {
    'List-Unsubscribe': `<${appUrl}${DIGEST.UNSUBSCRIBE_API}?t=${encodeURIComponent(unsubToken)}>`,
    'List-Unsubscribe-Post': 'List-Unsubscribe=One-Click',
  } : null
  return { subject, text, html, ...(headers ? { headers } : {}) }
}
