# Backups and restore (CIQ-108)

Supabase's free tier keeps no backups you can download and has no point-in-time restore, so the
owner makes them: `npm run backup` on the owner's Mac, weekly, and before any risky migration.
Revisit Supabase Pro (daily backups) and its point-in-time add-on before the beta (April 2027).

**What a backup holds:** the database's data (the `public` and `private` schemas and the riders'
accounts in `auth`; the schema itself is `supabase/migrations/`), every file in every Storage bucket
(bike photos, fit and lab reports, feedback screenshots, ride samples), and `manifest.json` (when,
which project, the last migration, each table's rows and each bucket's files). Left out on purpose:
sign-in sessions, refresh tokens and one-time codes (`auth.sessions`, `auth.refresh_tokens`, …;
riders just sign in again) and the rate-limit counts. OAuth tokens are in it, encrypted at rest
with `TOKEN_ENCRYPTION_KEY`, so they're useless without that key.

**Only new files are downloaded (CIQ-263):** each file is encrypted on its own to your key the
first time it's downloaded and kept, still encrypted, in `<BACKUP_DIR>/.file-cache`. The next
backup reuses a file Storage lists unchanged (same eTag, size and last update) and downloads only
new or changed ones, so weekly backups stay quick and inside Supabase's download allowance as ride
recordings pile up. Every backup still holds every file, so any one restores on its own. A file
deleted from Storage leaves the cache on the next run. The cache is ciphertext only (blob names
are hashes; `index.json` lists the Storage paths, so it stays on this Mac like the backups);
delete the folder any time and the next backup downloads everything again. A new key
(`BACKUP_AGE_RECIPIENT`) starts it afresh.

**How it's protected:** one tar archive encrypted with [age](https://age-encryption.org) to the
owner's public key (`cadenceiq-<UTC time>.tar.age`, chmod 600). The plain copy exists only in a
private temporary folder while it's made and is deleted at once. Backups never go through GitHub
(no Actions, artifacts or commits: the repo is public; `*.tar.age` is in `.gitignore`).

**How long:** each run deletes backups older than 8 weeks (`BACKUP.KEEP_DAYS`), so a deleted
account or ride is gone from every backup within 8 weeks: the privacy policy says so. Don't keep
copies anywhere else.

## Set up once

1. **Tools** (Homebrew): `brew install postgresql@17 age`, then put Postgres 17's tools first in
   `PATH` (`echo 'export PATH="/opt/homebrew/opt/postgresql@17/bin:$PATH"' >> ~/.zshrc`, new
   terminal). `pg_dump --version` must say 17 or later (the project runs Postgres 17).
2. **Your key:** `mkdir -p ~/.cadenceiq && chmod 700 ~/.cadenceiq && age-keygen -o ~/.cadenceiq/backup-key.txt && chmod 600 ~/.cadenceiq/backup-key.txt`.
   It prints the public key (`age1…`). **Save the whole key file in Apple Passwords too**: without it
   no backup can be read, and anyone with it can read them all.
3. **Settings:** create `~/.cadenceiq/backup.env` (never in the repo; the script refuses one that's
   inside it or readable by others) and `chmod 600` it:

   ```
   SUPABASE_DB_URL=<Supabase → Project → Connect → Session pooler: the URI, with the database password>
   SUPABASE_URL=https://bmjccelvqgzfkkudlyxq.supabase.co
   SUPABASE_SECRET_KEY=<the same secret key as the server's; or a new one just for backups>
   BACKUP_AGE_RECIPIENT=<the age1… public key from step 2>
   BACKUP_DIR=~/CadenceIQ backups
   ```

   Paste the values straight into the file, never into a chat. Use the **session pooler** address
   (IPv4); the direct `db.<ref>.supabase.co` address needs IPv6. Forgot the database password?
   Supabase → Project Settings → Database → Reset database password (nothing else uses it).
   Keep `BACKUP_DIR` out of shared folders; if it's in iCloud Drive the files are still encrypted.

## Make a backup

```bash
npm run backup
```

It prints the tables and rows, the files (how many downloaded and how many reused from the
cache), the backup's name and size, and how many old ones it
deleted: never a password, key, address or rider's data. Run it weekly (a calendar reminder is
enough) and before applying a migration that drops or rewrites data. To run it every Sunday by
itself instead, a `launchd` job can call `npm run backup` in the repo folder.

## Test a restore (once, then after big schema changes)

1. **A scratch project:** Supabase → New project (free tier allows two), any name, e.g.
   `cadenceiq-restore-test`. Never the live project: the script refuses `bmjccelvqgzfkkudlyxq`.
2. **Settings:** `~/.cadenceiq/restore.env`, `chmod 600`:

   ```
   SCRATCH_DB_URL=<the scratch project's session pooler URI>
   SCRATCH_SUPABASE_URL=https://<scratch ref>.supabase.co
   SCRATCH_SECRET_KEY=<the scratch project's secret key>
   BACKUP_AGE_KEY=~/.cadenceiq/backup-key.txt
   ```

3. **Restore:** `npm run restore -- "$HOME/CadenceIQ backups/cadenceiq-<time>.tar.age"`. It decrypts
   into a private temporary folder, applies every migration in `supabase/migrations/`, loads the
   data in one transaction with triggers off (rows a migration seeded make way for the backup's),
   uploads the files, then compares every table's rows and every bucket's files with the manifest:
   **"Restore checked: N tables and M rows match the backup"**. Anything else is listed, and the
   command exits non-zero.
4. **Look:** in the scratch project's Table editor and Storage, spot-check your profile, a ride and
   a bike photo.
5. **Delete the scratch project** (Project Settings → General → Delete project) and
   `~/.cadenceiq/restore.env`: it now holds a copy of riders' data.
6. **Log it** in `docs/security.md` section 8: the date, the backup used and the result.

## Restore for real

- **One rider's lost data** (a bug deleted their rides): restore into a scratch project as above,
  then copy just their rows back to the live project (SQL in the dashboard, or ask Claude for a
  script that reads the scratch project and writes those rows), and delete the scratch project.
- **The whole database** (the project is lost or ruined): make a new project, restore into it as
  above, then point Vercel's and GitHub Actions' `SUPABASE_URL` / keys and the browser's
  `VITE_SUPABASE_*` at it (`docs/deploy.md`), and set up Auth (email templates, SMTP, redirect
  URLs) again. Restored riders keep their accounts and sign in with an email link.
- **Afterwards:** riders who deleted their account, or data, after that backup was made come back
  with it. Check the testers list and delete them again; that's why backups are kept only 8 weeks.

## If the key is lost or leaked

- **Lost:** the backups can't be read. Make a new key (step 2), update `BACKUP_AGE_RECIPIENT`, run a
  backup now (it downloads every file again for the new key), and delete the old ones.
- **Leaked:** treat every backup and the file cache as exposed (an incident: `docs/security.md`
  section 7). New key, new backup, delete the old backups, and rotate `TOKEN_ENCRYPTION_KEY` if the backups could reach
  someone who might also have it.
