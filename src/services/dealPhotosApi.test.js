import { beforeEach, describe, expect, it, vi } from 'vitest'

// A fake Supabase: Storage uploads / removes / lists, and deals.update(photos).
const calls = vi.hoisted(() => ({ uploads: [], removed: [], updates: [], failUpload: null, failUpdate: false, listed: [] }))
vi.mock('./supabase', () => ({
  supabase: {
    storage: {
      from: () => ({
        upload: async path => {
          if (calls.failUpload === calls.uploads.length) return { error: { message: 'nope' } }
          calls.uploads.push(path)
          return { data: { path }, error: null }
        },
        remove: async paths => { calls.removed.push(...paths); return { error: null } },
        list: async () => ({ data: calls.listed, error: null }),
        createSignedUrls: async paths => ({ data: paths.map(p => ({ path: p, signedUrl: p === 'bad' ? null : `https://signed/${p}` })), error: null }),
      }),
    },
    from: () => ({
      update: patch => ({
        eq: async () => {
          if (calls.failUpdate) return { error: { message: 'deal_photos' } }
          calls.updates.push(patch.photos)
          return { error: null }
        },
      }),
    }),
  },
}))
vi.mock('../lib/images', () => ({ shrinkPhoto: async f => ({ shrunk: f.name }) }))

const { dealPhotoFileError, dealPhotoUrls, deleteDealPhotos, saveDealPhotos } = await import('./dealPhotosApi')

const file = n => ({ name: `${n}.jpg`, type: 'image/jpeg', size: 1000 })
const deal = { id: 'd1', photos: ['u1/d1/a.jpg', 'u1/d1/b.jpg'] }

beforeEach(() => {
  Object.assign(calls, { uploads: [], removed: [], updates: [], failUpload: null, failUpdate: false, listed: [] })
})

describe('listing photos (CIQ-278)', () => {
  it('refuses files that are not images, empty or over 30 MB', () => {
    expect(dealPhotoFileError(file(1))).toBeNull()
    expect(dealPhotoFileError({ type: 'application/pdf', size: 10 })).toMatch(/must be images/)
    expect(dealPhotoFileError({ type: 'image/png', size: 0 })).toMatch(/empty/)
    expect(dealPhotoFileError({ type: 'image/png', size: 31 * 1024 * 1024 })).toMatch(/30 MB/)
  })

  it('uploads new photos into the listing’s folder, saves the order, then deletes the dropped one', async () => {
    const paths = await saveDealPhotos('u1', deal, [{ path: 'u1/d1/b.jpg' }, { file: file(1), url: 'blob:1' }])
    expect(calls.uploads).toHaveLength(1)
    expect(calls.uploads[0]).toMatch(/^u1\/d1\/[0-9a-f-]{36}\.jpg$/)
    expect(paths).toEqual(['u1/d1/b.jpg', calls.uploads[0]])
    expect(calls.updates).toEqual([paths])
    expect(calls.removed).toEqual(['u1/d1/a.jpg'])
  })

  it('leaves the listing as it was when an upload fails, removing what was uploaded', async () => {
    calls.failUpload = 1
    await expect(saveDealPhotos('u1', { id: 'd1', photos: [] }, [{ file: file(1) }, { file: file(2) }])).rejects.toThrow(/upload/)
    expect(calls.updates).toEqual([])
    expect(calls.removed).toEqual(calls.uploads)
  })

  it('removes the new uploads and keeps the old photos when the listing refuses them', async () => {
    calls.failUpdate = true
    await expect(saveDealPhotos('u1', deal, [{ path: 'u1/d1/a.jpg' }, { file: file(1) }])).rejects.toThrow(/photos on the listing/)
    expect(calls.removed).toEqual(calls.uploads)
    expect(calls.removed).not.toContain('u1/d1/b.jpg')
  })

  it('never saves more than 4', async () => {
    await expect(saveDealPhotos('u1', deal, [...deal.photos.map(path => ({ path })), ...[1, 2, 3].map(n => ({ file: file(n) }))])).rejects.toThrow(/4 photos/)
    expect(calls.uploads).toEqual([])
  })

  it('deletes every file in the listing’s folder', async () => {
    calls.listed = [{ id: '1', name: 'a.jpg' }, { id: '2', name: 'left-behind.jpg' }, { id: null, name: 'folder' }]
    await deleteDealPhotos('u1', 'd1')
    expect(calls.removed).toEqual(['u1/d1/a.jpg', 'u1/d1/left-behind.jpg'])
  })

  it('signs links and leaves out the ones that could not be signed', async () => {
    expect(await dealPhotoUrls(['u1/d1/a.jpg', 'bad'])).toEqual({ 'u1/d1/a.jpg': 'https://signed/u1/d1/a.jpg' })
    expect(await dealPhotoUrls([])).toEqual({})
  })
})
