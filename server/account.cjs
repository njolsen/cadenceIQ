'use strict'

// Delete my account (CIQ-35). A rider deletes everything CadenceIQ holds about them:
//   1. connected apps are disconnected (Strava, Google and Oura access revoked at the source too),
//   2. their files are removed from every Storage bucket (Storage doesn't cascade),
//   3. the auth account is deleted, which cascades to every table (each user_id references
//      auth.users on delete cascade; supabase/tests/rls_own_rows.sql lists the tables).
// Files go before the account, so a failure leaves the account in place to try again.
// An admin can't delete themselves here: that would leave the beta with no one to manage it.
// Export needs no server: the browser reads the rider's own rows and files (services/exportApi.js).

const express = require('express')
const { getAdmin, forgetUser } = require('./supabaseAdmin.cjs')

// Every bucket that keeps files under '<user id>/'.
const BUCKETS = ['bike-photos', 'fit-reports', 'feedback', 'ride-samples', 'lab-reports', 'deal-photos']
const PAGE = 100

const fail = (res, status, error) => res.status(status).json({ error })

// Every file path under a folder, however deep (Storage lists one level at a time; an entry
// without an id is a folder).
async function listAll(bucket, prefix) {
  const paths = []
  for (let offset = 0; ; offset += PAGE) {
    const { data, error } = await bucket.list(prefix, { limit: PAGE, offset })
    if (error) throw new Error(`Couldn't list files (${error.message})`)
    for (const item of data) {
      const path = `${prefix}/${item.name}`
      if (item.id) paths.push(path)
      else paths.push(...await listAll(bucket, path))
    }
    if (data.length < PAGE) return paths
  }
}

async function removeFiles(db, userId) {
  let removed = 0
  for (const name of BUCKETS) {
    const bucket = db.storage.from(name)
    const paths = await listAll(bucket, userId)
    for (let i = 0; i < paths.length; i += PAGE) {
      const { error } = await bucket.remove(paths.slice(i, i + PAGE))
      if (error) throw new Error(`Couldn't delete files (${error.message})`)
    }
    removed += paths.length
  }
  return removed
}

// getDb: the service-key client; disconnects: the providers' disconnect functions, run as this
// rider (the /api middleware already runs the route with asRider). Tests pass fakes.
function accountRouter({ getDb = getAdmin, disconnects = [] } = {}) {
  const router = express.Router()

  router.delete('/', async (req, res) => {
    const db = getDb()
    if (!db) return fail(res, 503, "Deleting an account needs the server's Supabase service key (SUPABASE_SECRET_KEY)")
    if (!req.userId) return fail(res, 401, 'Sign in to CadenceIQ first')
    const userId = req.userId
    try {
      const { data: admin, error } = await db.from('app_admins').select('user_id').eq('user_id', userId).maybeSingle()
      if (error) throw new Error(`Couldn't check admin rights (${error.message})`)
      if (admin) return fail(res, 409, "You're the owner of this beta: an owner's account can't be deleted from the app")

      for (const disconnect of disconnects) {
        try { await disconnect() } catch { /* a dead connection is still deleted with the account */ }
      }
      const files = await removeFiles(db, userId)
      const { error: deleteError } = await db.auth.admin.deleteUser(userId)
      if (deleteError) throw new Error(`Couldn't delete the account (${deleteError.message})`)
      forgetUser(userId)
      console.log(`account deleted (${files} file${files === 1 ? '' : 's'})`)
      res.json({ deleted: true })
    } catch (err) {
      console.error('Account deletion failed:', err.message)
      fail(res, 500, `${err.message}. Nothing more was deleted; try again`)
    }
  })

  return router
}

module.exports = { accountRouter, listAll, BUCKETS }
