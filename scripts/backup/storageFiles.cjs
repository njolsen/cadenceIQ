'use strict'

// Storage for the backup scripts (CIQ-108): every file in every bucket, downloaded and uploaded
// with a project's service key. bucketApi: supabase.storage.from(name) (tests pass a fake).

const PAGE = 100

// What says a stored file is still the same one (CIQ-263): its eTag, size and last update, as
// Storage lists them. null when Storage gives neither an eTag nor a time: such a file is never
// reused from the backup cache.
function fileTag(item) {
  const m = item.metadata ?? {}
  if (!m.eTag && !item.updated_at) return null
  return [m.eTag ?? '', m.size ?? '', item.updated_at ?? ''].join('|')
}

// Every file in a bucket under prefix ('' = the whole bucket), however deep, as { path, tag }.
// Storage lists one level at a time; an entry without an id is a folder.
async function listEntries(bucketApi, prefix = '') {
  const entries = []
  for (let offset = 0; ; offset += PAGE) {
    const { data, error } = await bucketApi.list(prefix, { limit: PAGE, offset, sortBy: { column: 'name', order: 'asc' } })
    if (error) throw new Error(`Couldn’t list files (${error.message})`)
    for (const item of data) {
      const p = prefix ? `${prefix}/${item.name}` : item.name
      if (item.id) entries.push({ path: p, tag: fileTag(item) })
      else entries.push(...await listEntries(bucketApi, p))
    }
    if (data.length < PAGE) return entries
  }
}

const listFiles = async (bucketApi, prefix = '') => (await listEntries(bucketApi, prefix)).map(e => e.path)

module.exports = { listFiles, listEntries, fileTag }
