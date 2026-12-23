#!/usr/bin/env node
'use strict'

// npm run restore -- <backup.tar.age> [--skip-migrations] (CIQ-108): restores a backup into a
// SCRATCH Supabase project, never the live one, and checks it:
//   1. decrypts it with the owner's age key into a private temporary folder,
//   2. applies the repo's migrations (the schema) unless --skip-migrations,
//   3. loads the data in one transaction (triggers off: session_replication_role = replica),
//   4. uploads the files to the same buckets (decrypting each one first in backups made since
//      CIQ-263, whose files are encrypted one by one; older backups hold them plain),
//   5. compares every table's rows and every bucket's files with the manifest.
// Settings in ~/.cadenceiq/restore.env (chmod 600): SCRATCH_DB_URL, SCRATCH_SUPABASE_URL,
// SCRATCH_SECRET_KEY, BACKUP_AGE_KEY (the path to the age identity file). See docs/backups.md.

const fs = require('fs')
const os = require('os')
const path = require('path')
const { spawn, spawnSync } = require('child_process')
const { checkSettingsFile, readSettings, pgEnv, projectRef, countsQuery, parseCounts, compareCounts,
  restoreTargetError, safeFilePath } = require('./backupLib.cjs')
const { listFiles } = require('./storageFiles.cjs')
const { decryptFile } = require('./fileCache.cjs')

const REPO = path.resolve(__dirname, '../..')
const SETTINGS = process.env.CIQ_RESTORE_SETTINGS || path.join(os.homedir(), '.cadenceiq', 'restore.env')
const expandHome = p => p.replace(/^~(?=$|\/)/, os.homedir())

function run(cmd, args, env) {
  const r = spawnSync(cmd, args, { env: { ...process.env, ...env }, encoding: 'utf8', maxBuffer: 64 * 1024 * 1024 })
  if (r.status !== 0) {
    const msg = (r.stderr || '').split('\n').filter(Boolean).slice(-3).join(' ')
    throw new Error(`${cmd} failed: ${msg.replace(/postgres(ql)?:\/\/\S+/g, '<database>')}`)
  }
  return r.stdout
}

// age -d -i <key> <file> | tar -x -C <dir>
function decrypt(file, keyFile, dir) {
  return new Promise((resolve, reject) => {
    const age = spawn('age', ['-d', '-i', keyFile, file])
    const tar = spawn('tar', ['-x', '-C', dir, '-f', '-'])
    age.stdout.pipe(tar.stdin)
    let failed = null
    age.stderr.on('data', d => { failed ??= new Error(`age couldn’t decrypt it: ${String(d).trim()}`) })
    age.on('close', code => { if (code !== 0) failed ??= new Error('age couldn’t decrypt it') })
    tar.on('close', code => (code === 0 && !failed ? resolve() : reject(failed ?? new Error('tar failed'))))
  })
}

const isLocal = url => { try { return /^(localhost|127\.0\.0\.1)$/.test(new URL(url).hostname) } catch { return false } }

// The backup's files into the scratch project's buckets, each decrypted first when the backup
// encrypts them one by one (CIQ-263). → [{ bucket, want, there, ok }]
async function restoreFiles({ db, dir, manifest, keyFile }) {
  const perFile = manifest.fileEncryption === 'age-per-file'
  const out = []
  for (const [bucket, info] of Object.entries(manifest.files)) {
    const { data: existing } = await db.storage.getBucket(bucket)
    if (!existing) {
      const { error } = await db.storage.createBucket(bucket, { public: !!info.public })
      if (error) throw new Error(`Couldn’t make the bucket ${bucket} (${error.message})`)
    }
    const root = path.join(dir, 'files', bucket)
    const local = fs.existsSync(root) ? fs.readdirSync(root, { recursive: true }).filter(p => fs.statSync(path.join(root, p)).isFile()) : []
    for (const p of local) {
      let key = p.split(path.sep).join('/')
      if (perFile) {
        if (!key.endsWith('.age')) throw new Error(`An unencrypted file in ${bucket}`)
        key = key.slice(0, -'.age'.length)
      }
      if (!safeFilePath(key)) throw new Error(`An unexpected file name in ${bucket}`)
      const body = perFile ? decryptFile(path.join(root, p), keyFile) : fs.readFileSync(path.join(root, p))
      const { error } = await db.storage.from(bucket).upload(key, body, { upsert: true })
      if (error) throw new Error(`Couldn’t upload a file to ${bucket} (${error.message})`)
    }
    const there = (await listFiles(db.storage.from(bucket))).length
    out.push({ bucket, want: info.files, there, ok: there >= info.files })
  }
  return out
}

async function main(argv = process.argv.slice(2)) {
  const file = argv.find(a => !a.startsWith('--'))
  if (!file) throw new Error('Which backup? npm run restore -- "<path to cadenceiq-….tar.age>"')
  if (!fs.existsSync(SETTINGS)) throw new Error(`No settings file at ${SETTINGS}: see docs/backups.md, "Test a restore"`)
  const problem = checkSettingsFile(SETTINGS, fs.statSync(SETTINGS), REPO)
  if (problem) throw new Error(problem)
  const s = readSettings(fs.readFileSync(SETTINGS, 'utf8'), ['SCRATCH_DB_URL', 'BACKUP_AGE_KEY'])

  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'ciq-restore-'))
  fs.chmodSync(tmp, 0o700)
  try {
    await decrypt(expandHome(file), expandHome(s.BACKUP_AGE_KEY), tmp)
    const manifest = JSON.parse(fs.readFileSync(path.join(tmp, 'manifest.json'), 'utf8'))
    if (manifest.app !== 'cadenceiq') throw new Error('That isn’t a CadenceIQ backup')

    const dbRef = projectRef(s.SCRATCH_DB_URL)
    const apiRef = projectRef(s.SCRATCH_SUPABASE_URL)
    if (dbRef && apiRef && dbRef !== apiRef) throw new Error('SCRATCH_DB_URL and SCRATCH_SUPABASE_URL are different projects')
    const refuse = isLocal(s.SCRATCH_DB_URL) && !apiRef ? null : restoreTargetError(dbRef ?? apiRef, manifest.project)
    if (refuse) throw new Error(refuse)
    console.log(`Backup from ${manifest.at} (migrations up to ${manifest.migrationsHead})`)

    const env = pgEnv(s.SCRATCH_DB_URL)
    if (!argv.includes('--skip-migrations')) {
      const dir = path.join(REPO, 'supabase', 'migrations')
      const migrations = fs.readdirSync(dir).filter(f => f.endsWith('.sql')).sort()
      for (const m of migrations) run('psql', ['-q', '-v', 'ON_ERROR_STOP=1', '--single-transaction', '-f', path.join(dir, m)], env)
      console.log(`Schema: ${migrations.length} migrations applied`)
      if (manifest.migrationsHead && migrations.at(-1) !== manifest.migrationsHead) {
        console.log(`Note: the repo's migrations end at ${migrations.at(-1)}, the backup at ${manifest.migrationsHead}`)
      }
    }

    // Rows a migration seeded (app_settings…) make way for the backup's; the auth tables of a new
    // project are empty. All in one transaction with triggers off.
    const seeded = Object.keys(manifest.rows).filter(t => !t.startsWith('auth.'))
      .map(t => t.split('.').map(p => `"${p}"`).join('.'))
    const before = path.join(tmp, 'before.sql')
    fs.writeFileSync(before, `set session_replication_role = replica;\n${seeded.length ? `truncate table ${seeded.join(', ')} cascade;\n` : ''}`)
    run('psql', ['-q', '-v', 'ON_ERROR_STOP=1', '--single-transaction', '-f', before, '-f', path.join(tmp, 'data.sql')], env)
    console.log('Database: data loaded')

    let filesOk = true
    if (manifest.files) {
      if (!s.SCRATCH_SUPABASE_URL || !s.SCRATCH_SECRET_KEY) throw new Error('The backup has files: add SCRATCH_SUPABASE_URL and SCRATCH_SECRET_KEY to the settings file')
      const { createClient } = require('@supabase/supabase-js')
      const db = createClient(s.SCRATCH_SUPABASE_URL, s.SCRATCH_SECRET_KEY, { auth: { persistSession: false } })
      for (const r of await restoreFiles({ db, dir: tmp, manifest, keyFile: expandHome(s.BACKUP_AGE_KEY) })) {
        filesOk &&= r.ok
        console.log(`Files: ${r.bucket} ${r.there} of ${r.want}${r.ok ? '' : '  MISSING'}`)
      }
    }

    const check = compareCounts(manifest.rows, parseCounts(run('psql', ['-At', '-v', 'ON_ERROR_STOP=1', '-c', countsQuery()], env)))
    for (const r of check.rows.filter(x => x.got !== x.want)) console.log(`  ${r.table}: ${r.got ?? 'missing'} rows, backup had ${r.want}`)
    const total = check.rows.reduce((n, r) => n + r.want, 0)
    console.log(check.ok && filesOk
      ? `Restore checked: ${check.rows.length} tables and ${total} rows match the backup`
      : 'Restore finished with differences (above)')
    if (!check.ok || !filesOk) process.exitCode = 1
  } finally {
    fs.rmSync(tmp, { recursive: true, force: true })
  }
}

if (require.main === module) {
  main().catch(err => { console.error(`Restore failed: ${err.message}`); process.exit(1) })
}

module.exports = { main, decrypt, restoreFiles }
