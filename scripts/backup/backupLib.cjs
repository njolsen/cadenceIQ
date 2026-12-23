'use strict'

// Backups (CIQ-108): the pure parts of scripts/backup/backup.cjs and restore.cjs. The owner runs
// them on their own Mac; nothing here runs in GitHub Actions or on Vercel (the repo is public, so
// a backup must never be an Actions artifact or appear in a log).
//
// A backup = the database's data (public, private and the auth accounts; the schema is the repo's
// migrations) + every file in the private Storage buckets + a manifest with row and file counts,
// as one tar archive encrypted with age to the owner's key, kept BACKUP.KEEP_DAYS.

const path = require('path')
const dotenv = require('dotenv')

const BACKUP = {
  PROD_REF: 'bmjccelvqgzfkkudlyxq',
  KEEP_DAYS: 56,              // 8 weeks: the privacy policy promises a deleted account leaves the backups by then
  PG_MAJOR: 17,               // the project's Postgres; pg_dump must be at least this
  SCHEMAS: ['public', 'private', 'auth'],
  // Not data worth restoring, or secrets that must not outlive their use: sign-in sessions and
  // codes, Supabase's own bookkeeping, and the rate-limit counts (rebuilt in a minute).
  EXCLUDE: [
    'auth.schema_migrations', 'auth.sessions', 'auth.refresh_tokens', 'auth.flow_state',
    'auth.one_time_tokens', 'auth.audit_log_entries', 'auth.mfa_challenges', 'auth.mfa_amr_claims',
    'auth.saml_relay_states', 'auth.oauth_authorizations', 'auth.oauth_consents',
    'private.rate_counts',
  ],
  NAME: /^cadenceiq-(\d{4}-\d{2}-\d{2}T\d{4}Z)\.tar\.age$/,
}

// The settings file: KEY=value lines (dotenv). It holds the database password and the service
// key, so it must live outside the repo and be readable by its owner only.
function checkSettingsFile(file, stat, repoRoot) {
  const rel = path.relative(repoRoot, file)
  if (!rel.startsWith('..') && !path.isAbsolute(rel)) return `${file} is inside the repository: keep it in ~/.cadenceiq/ instead`
  if (stat.mode & 0o077) return `${file} can be read by other users: run chmod 600 ${file}`
  return null
}

function readSettings(text, required) {
  const s = dotenv.parse(text)
  const missing = required.filter(k => !s[k])
  if (missing.length) throw new Error(`Missing in the settings file: ${missing.join(', ')}`)
  return s
}

// A Postgres URL → libpq's environment variables, so the password is never on a command line
// (where `ps` shows it) or in an error message.
function pgEnv(dbUrl) {
  let u
  try { u = new URL(dbUrl) } catch { throw new Error('The database URL in the settings file isn’t a URL') }
  if (!/^postgres(ql)?:$/.test(u.protocol)) throw new Error('The database URL must start with postgresql://')
  return {
    PGHOST: u.hostname,
    PGPORT: u.port || '5432',
    PGUSER: decodeURIComponent(u.username),
    PGPASSWORD: decodeURIComponent(u.password),
    PGDATABASE: decodeURIComponent(u.pathname.replace(/^\//, '')) || 'postgres',
    PGSSLMODE: u.searchParams.get('sslmode') || (/^(localhost|127\.0\.0\.1)$/.test(u.hostname) ? 'disable' : 'require'),
    PGCONNECT_TIMEOUT: '15',
  }
}

// The Supabase project a URL points at: https://<ref>.supabase.co, db.<ref>.supabase.co, or the
// pooler's user postgres.<ref>. null when it can't tell (a local database).
function projectRef(url) {
  if (!url) return null
  let u
  try { u = new URL(url) } catch { return null }
  const user = decodeURIComponent(u.username || '')
  return user.match(/^postgres\.([a-z0-9]{20})$/)?.[1]
    ?? u.hostname.match(/^(?:db\.)?([a-z0-9]{20})\.supabase\.(?:co|in)$/)?.[1]
    ?? null
}

// pg_dump's arguments: data only (the schema comes from the migrations), plain SQL.
function dumpArgs(file) {
  return ['--data-only', '--no-owner', '--no-privileges', '--quote-all-identifiers',
    ...BACKUP.SCHEMAS.flatMap(s => ['--schema', s]),
    ...BACKUP.EXCLUDE.flatMap(t => ['--exclude-table', t]),
    '--file', file]
}

// Every table's row count in the backed-up schemas, as one query (for the manifest and the
// restore's check).
function countsQuery() {
  const schemas = BACKUP.SCHEMAS.map(s => `'${s}'`).join(', ')
  return `select table_schema || '.' || table_name, (xpath('/row/c/text()', query_to_xml(format('select count(*) as c from %I.%I', table_schema, table_name), false, true, '')))[1]::text
from information_schema.tables where table_schema in (${schemas}) and table_type = 'BASE TABLE' order by 1`
}

// psql -At output → { 'public.activities': 120, … }, without the excluded tables.
function parseCounts(text) {
  const out = {}
  for (const line of text.split('\n')) {
    const [table, n] = line.split('|')
    if (!table || BACKUP.EXCLUDE.includes(table)) continue
    out[table] = Number(n)
  }
  return out
}

// The restore's check: each table's rows against the manifest. → { ok, rows: [{ table, want, got }] }
function compareCounts(want, got) {
  const rows = Object.keys(want).sort().map(table => ({ table, want: want[table], got: got[table] ?? null }))
  return { ok: rows.every(r => r.got === r.want), rows }
}

const stamp = date => date.toISOString().replace(/:\d{2}\.\d{3}Z$/, 'Z').replace(/:/g, '')
const backupName = (date = new Date()) => `cadenceiq-${stamp(date)}.tar.age`

function stampDate(name) {
  const m = name.match(BACKUP.NAME)
  if (!m) return null
  const [d, hm] = m[1].split('T')
  return Date.parse(`${d}T${hm.slice(0, 2)}:${hm.slice(2, 4)}:00Z`)
}

// Backups older than KEEP_DAYS, to delete. Only files named like ours are ever touched.
function toPrune(names, now = Date.now(), keepDays = BACKUP.KEEP_DAYS) {
  return names.filter(n => {
    const at = stampDate(n)
    return at != null && now - at > keepDays * 86400000
  })
}

// A Storage path that is safe to write under a folder (no '..', no absolute paths).
const safeFilePath = p => typeof p === 'string' && p.length > 0 && !p.startsWith('/') &&
  !p.split('/').some(part => part === '' || part === '.' || part === '..')

// Never restore into the live project.
function restoreTargetError(targetRef, sourceRef) {
  if (!targetRef) return 'Can’t tell which Supabase project the scratch settings point at'
  if (targetRef === BACKUP.PROD_REF || targetRef === sourceRef) return 'The scratch settings point at the live CadenceIQ project: use a scratch project'
  return null
}

module.exports = {
  BACKUP, checkSettingsFile, readSettings, pgEnv, projectRef, dumpArgs, countsQuery, parseCounts,
  compareCounts, backupName, stampDate, toPrune, safeFilePath, restoreTargetError,
}
