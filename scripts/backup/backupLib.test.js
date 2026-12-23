import { describe, it, expect } from 'vitest'
import { createRequire } from 'module'

const require = createRequire(import.meta.url)
const { BACKUP, checkSettingsFile, readSettings, pgEnv, projectRef, dumpArgs, parseCounts, compareCounts,
  backupName, stampDate, toPrune, safeFilePath, restoreTargetError } = require('./backupLib.cjs')
const { listFiles } = require('./storageFiles.cjs')

const REF = 'bmjccelvqgzfkkudlyxq'

describe('settings', () => {
  it('must be outside the repo and private', () => {
    expect(checkSettingsFile('/repo/.cadenceiq/backup.env', { mode: 0o100600 }, '/repo')).toMatch(/inside the repository/)
    expect(checkSettingsFile('/home/me/.cadenceiq/backup.env', { mode: 0o100644 }, '/repo')).toMatch(/chmod 600/)
    expect(checkSettingsFile('/home/me/.cadenceiq/backup.env', { mode: 0o100600 }, '/repo')).toBeNull()
  })
  it('names what is missing, never the values', () => {
    expect(() => readSettings('SUPABASE_DB_URL=postgresql://u:secret@h/db\n', ['SUPABASE_DB_URL', 'BACKUP_AGE_RECIPIENT']))
      .toThrow('Missing in the settings file: BACKUP_AGE_RECIPIENT')
  })
})

describe('the database connection', () => {
  it('goes to libpq variables, so the password is never on a command line', () => {
    const env = pgEnv(`postgresql://postgres.${REF}:p%40ss@aws-0-us-east-1.pooler.supabase.com:5432/postgres`)
    expect(env).toMatchObject({ PGHOST: 'aws-0-us-east-1.pooler.supabase.com', PGPORT: '5432', PGUSER: `postgres.${REF}`, PGPASSWORD: 'p@ss', PGDATABASE: 'postgres', PGSSLMODE: 'require' })
    expect(pgEnv('postgresql://postgres:x@localhost/ciq').PGSSLMODE).toBe('disable')
    expect(() => pgEnv('https://example.com')).toThrow('postgresql://')
    expect(() => pgEnv('not a url')).toThrow('isn’t a URL')
  })
  it('knows which project a URL points at', () => {
    expect(projectRef(`postgresql://postgres.${REF}:x@aws-0-us-east-1.pooler.supabase.com:5432/postgres`)).toBe(REF)
    expect(projectRef(`postgresql://postgres:x@db.${REF}.supabase.co:5432/postgres`)).toBe(REF)
    expect(projectRef(`https://${REF}.supabase.co`)).toBe(REF)
    expect(projectRef('postgresql://postgres:x@localhost/ciq')).toBeNull()
    expect(projectRef(undefined)).toBeNull()
  })
  it('dumps data only, from the rider schemas, without sessions or rate counts', () => {
    const args = dumpArgs('/tmp/x/data.sql')
    expect(args).toContain('--data-only')
    for (const s of ['public', 'private', 'auth']) expect(args.join(' ')).toContain(`--schema ${s}`)
    for (const t of ['auth.sessions', 'auth.refresh_tokens', 'auth.one_time_tokens', 'private.rate_counts']) expect(args.join(' ')).toContain(`--exclude-table ${t}`)
    expect(args.join(' ')).not.toMatch(/storage/)
  })
})

describe('counts', () => {
  it('reads psql output, leaves out excluded tables and compares', () => {
    const want = parseCounts('public.activities|25\npublic.profiles|2\nauth.sessions|9\n\n')
    expect(want).toEqual({ 'public.activities': 25, 'public.profiles': 2 })
    expect(compareCounts(want, { 'public.activities': 25, 'public.profiles': 2, 'public.extra': 1 }).ok).toBe(true)
    const off = compareCounts(want, { 'public.activities': 24 })
    expect(off.ok).toBe(false)
    expect(off.rows).toEqual([{ table: 'public.activities', want: 25, got: 24 }, { table: 'public.profiles', want: 2, got: null }])
  })
})

describe('keeping backups', () => {
  const NOW = Date.parse('2026-12-23T13:00:00Z')
  it('names a backup by its UTC minute and reads it back', () => {
    const name = backupName(new Date('2026-12-23T12:59:41.123Z'))
    expect(name).toBe('cadenceiq-2026-12-23T1259Z.tar.age')
    expect(stampDate(name)).toBe(Date.parse('2026-12-23T12:59:00Z'))
    expect(stampDate('notes.txt')).toBeNull()
  })
  it(`deletes backups older than ${BACKUP.KEEP_DAYS} days and nothing that isn't one`, () => {
    const names = ['cadenceiq-2026-12-20T1000Z.tar.age', 'cadenceiq-2026-10-28T1300Z.tar.age', 'cadenceiq-2026-10-27T1000Z.tar.age',
      'cadenceiq-2026-01-01T0000Z.tar.age.partial', 'notes.txt', 'other-2020-01-01T0000Z.tar.age']
    expect(toPrune(names, NOW)).toEqual(['cadenceiq-2026-10-27T1000Z.tar.age'])
  })
})

describe('safety', () => {
  it('only writes Storage paths that stay inside the folder', () => {
    expect(safeFilePath('uid/bike/photo.jpg')).toBe(true)
    for (const bad of ['../x', 'a/../../x', '/etc/passwd', 'a//b', '', './a', null]) expect(safeFilePath(bad)).toBe(false)
  })
  it('never restores into the live project', () => {
    expect(restoreTargetError(REF, REF)).toMatch(/live CadenceIQ project/)
    expect(restoreTargetError(REF, 'abcdefghijabcdefghij')).toMatch(/live CadenceIQ project/)
    expect(restoreTargetError('abcdefghijabcdefghij', 'abcdefghijabcdefghij')).toMatch(/live/)
    expect(restoreTargetError(null, REF)).toMatch(/Can’t tell/)
    expect(restoreTargetError('zyxwvutsrqzyxwvutsrq', REF)).toBeNull()
  })
})

describe('listFiles', () => {
  it('walks every folder of a bucket from the top, page by page', async () => {
    const tree = { '': ['u1', 'u2'], u1: ['b1', 'a.jpg'], 'u1/b1': ['x.pdf'], u2: Array.from({ length: 101 }, (_, i) => `f${i}.gz`) }
    const api = {
      list: async (prefix, { limit, offset }) => ({
        data: (tree[prefix] ?? []).slice(offset, offset + limit).map(name => ({ name, id: tree[prefix ? `${prefix}/${name}` : name] ? null : 'id' })),
        error: null,
      }),
    }
    const paths = await listFiles(api)
    expect(paths).toContain('u1/a.jpg')
    expect(paths).toContain('u1/b1/x.pdf')
    expect(paths).toContain('u2/f100.gz')
    expect(paths).toHaveLength(103)
  })
})
