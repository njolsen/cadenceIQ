#!/usr/bin/env node
'use strict'

// npm run backup (CIQ-108): an encrypted backup of CadenceIQ, made on the owner's Mac.
//
//   1. the database's data (pg_dump, data only: public, private and the auth accounts),
//   2. every file in the private Storage buckets (with the service key),
//   3. a manifest: when, which project, the migrations it matches, row and file counts,
// packed with tar and encrypted with age to the owner's public key, then the plain copy is
// deleted. Backups older than 8 weeks are deleted (the privacy policy's promise). Settings
// (database URL with its password, the service key, the age recipient) live in
// ~/.cadenceiq/backup.env, outside the repo, chmod 600. See docs/backups.md.
//
// Prints counts and the file name only: never a password, key, address or any rider's data.

const fs = require('fs')
const os = require('os')
const path = require('path')
const { spawn, spawnSync } = require('child_process')
const { BACKUP, checkSettingsFile, readSettings, pgEnv, projectRef, dumpArgs, countsQuery, parseCounts,
  backupName, toPrune, safeFilePath } = require('./backupLib.cjs')
const { listFiles } = require('./storageFiles.cjs')

const REPO = path.resolve(__dirname, '../..')
const SETTINGS = process.env.CIQ_BACKUP_SETTINGS || path.join(os.homedir(), '.cadenceiq', 'backup.env')
const expandHome = p => p.replace(/^~(?=$|\/)/, os.homedir())

function loadSettings() {
  if (!fs.existsSync(SETTINGS)) throw new Error(`No settings file at ${SETTINGS}: see docs/backups.md, step 2`)
  const problem = checkSettingsFile(SETTINGS, fs.statSync(SETTINGS), REPO)
  if (problem) throw new Error(problem)
  return readSettings(fs.readFileSync(SETTINGS, 'utf8'), ['SUPABASE_DB_URL', 'BACKUP_AGE_RECIPIENT'])
}

function need(tool, hint) {
  const r = spawnSync(tool, ['--version'], { encoding: 'utf8' })
  if (r.error) throw new Error(`${tool} isn’t installed: ${hint}`)
  return r.stdout.trim()
}

function run(cmd, args, env) {
  const r = spawnSync(cmd, args, { env: { ...process.env, ...env }, encoding: 'utf8', maxBuffer: 64 * 1024 * 1024 })
  if (r.status !== 0) {
    const msg = (r.stderr || '').split('\n').filter(Boolean).slice(-2).join(' ')
    throw new Error(`${cmd} failed: ${msg.replace(/postgres(ql)?:\/\/\S+/g, '<database>')}`)
  }
  return r.stdout
}

async function backupFiles(settings, dir) {
  if (!settings.SUPABASE_URL || !settings.SUPABASE_SECRET_KEY) {
    console.log('Files: skipped (no SUPABASE_URL / SUPABASE_SECRET_KEY in the settings file)')
    return null
  }
  const { createClient } = require('@supabase/supabase-js')
  const db = createClient(settings.SUPABASE_URL, settings.SUPABASE_SECRET_KEY, { auth: { persistSession: false } })
  const { data: buckets, error } = await db.storage.listBuckets()
  if (error) throw new Error(`Couldn’t list the storage buckets (${error.message})`)
  const counts = {}
  for (const b of buckets) {
    const api = db.storage.from(b.id)
    const paths = await listFiles(api)
    for (const p of paths) {
      if (!safeFilePath(p)) throw new Error(`An unexpected file name in ${b.id}`)
      const { data, error: dlError } = await api.download(p)
      if (dlError) throw new Error(`Couldn’t download a file from ${b.id} (${dlError.message})`)
      const out = path.join(dir, 'files', b.id, p)
      fs.mkdirSync(path.dirname(out), { recursive: true, mode: 0o700 })
      fs.writeFileSync(out, Buffer.from(await data.arrayBuffer()), { mode: 0o600 })
    }
    counts[b.id] = { files: paths.length, public: !!b.public }
  }
  return counts
}

// tar the folder | age -r <recipient> > out
function encrypt(dir, recipient, out) {
  return new Promise((resolve, reject) => {
    const tar = spawn('tar', ['-C', dir, '-cf', '-', '.'])
    const age = spawn('age', ['-r', recipient, '-o', out])
    tar.stdout.pipe(age.stdin)
    let failed = null
    tar.on('close', code => { if (code !== 0) failed ??= new Error('tar failed') })
    age.stderr.on('data', d => { failed ??= new Error(`age failed: ${String(d).trim()}`) })
    age.on('close', code => (code === 0 && !failed ? resolve() : reject(failed ?? new Error('age failed'))))
  })
}

function migrationsHead() {
  const files = fs.readdirSync(path.join(REPO, 'supabase', 'migrations')).filter(f => f.endsWith('.sql')).sort()
  return files.at(-1) ?? null
}

async function main() {
  const settings = loadSettings()
  const dumpVersion = need('pg_dump', 'brew install postgresql@17 (docs/backups.md, step 1)')
  need('age', 'brew install age')
  const major = Number(dumpVersion.match(/(\d+)\.\d+/)?.[1])
  if (major < BACKUP.PG_MAJOR && !settings.ALLOW_OLD_PG_DUMP) throw new Error(`pg_dump ${major} is older than the database (${BACKUP.PG_MAJOR}): brew install postgresql@${BACKUP.PG_MAJOR} and put it first in PATH`)

  const outDir = expandHome(settings.BACKUP_DIR || '~/CadenceIQ backups')
  fs.mkdirSync(outDir, { recursive: true, mode: 0o700 })
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'ciq-backup-'))
  fs.chmodSync(tmp, 0o700)
  const name = backupName()
  const out = path.join(outDir, name)
  try {
    const env = pgEnv(settings.SUPABASE_DB_URL)
    console.log('Database: dumping…')
    run('pg_dump', dumpArgs(path.join(tmp, 'data.sql')), env)
    fs.chmodSync(path.join(tmp, 'data.sql'), 0o600)
    const rows = parseCounts(run('psql', ['-At', '-v', 'ON_ERROR_STOP=1', '-c', countsQuery()], env))
    const totalRows = Object.values(rows).reduce((s, n) => s + n, 0)
    console.log(`Database: ${Object.keys(rows).length} tables, ${totalRows} rows`)

    const files = await backupFiles(settings, tmp)
    if (files) console.log(`Files: ${Object.values(files).reduce((s, b) => s + b.files, 0)} in ${Object.keys(files).length} buckets`)

    const manifest = {
      app: 'cadenceiq', version: 1, at: new Date().toISOString(),
      project: projectRef(settings.SUPABASE_DB_URL) ?? projectRef(settings.SUPABASE_URL),
      migrationsHead: migrationsHead(), pgDump: dumpVersion, schemas: BACKUP.SCHEMAS, excluded: BACKUP.EXCLUDE,
      rows, files,
    }
    fs.writeFileSync(path.join(tmp, 'manifest.json'), JSON.stringify(manifest, null, 2), { mode: 0o600 })

    await encrypt(tmp, settings.BACKUP_AGE_RECIPIENT, `${out}.partial`)
    fs.renameSync(`${out}.partial`, out)
    fs.chmodSync(out, 0o600)
    console.log(`Saved ${name} (${(fs.statSync(out).size / 1048576).toFixed(1)} MB, encrypted) in ${outDir}`)
  } finally {
    fs.rmSync(tmp, { recursive: true, force: true })
    fs.rmSync(`${out}.partial`, { force: true })
  }

  const old = toPrune(fs.readdirSync(outDir))
  for (const n of old) fs.rmSync(path.join(outDir, n))
  if (old.length) console.log(`Deleted ${old.length} backup${old.length === 1 ? '' : 's'} older than ${BACKUP.KEEP_DAYS / 7} weeks`)
}

if (require.main === module) {
  main().catch(err => { console.error(`Backup failed: ${err.message}`); process.exit(1) })
}

module.exports = { main, encrypt }
