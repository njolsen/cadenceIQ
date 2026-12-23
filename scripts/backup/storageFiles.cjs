'use strict'

// Storage for the backup scripts (CIQ-108): every file in every bucket, downloaded and uploaded
// with a project's service key. bucketApi: supabase.storage.from(name) (tests pass a fake).

const PAGE = 100

// Every file path in a bucket under prefix ('' = the whole bucket), however deep. Storage lists
// one level at a time; an entry without an id is a folder.
async function listFiles(bucketApi, prefix = '') {
  const paths = []
  for (let offset = 0; ; offset += PAGE) {
    const { data, error } = await bucketApi.list(prefix, { limit: PAGE, offset, sortBy: { column: 'name', order: 'asc' } })
    if (error) throw new Error(`Couldn’t list files (${error.message})`)
    for (const item of data) {
      const p = prefix ? `${prefix}/${item.name}` : item.name
      if (item.id) paths.push(p)
      else paths.push(...await listFiles(bucketApi, p))
    }
    if (data.length < PAGE) return paths
  }
}

module.exports = { listFiles }
