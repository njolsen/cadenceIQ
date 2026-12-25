import { describe, expect, it } from 'vitest'
import { addPicked, canRenew, daysLeft, dealError, dealLine, dealRow, emptyDeal, filterDeals, ITEM_TYPES, onWishlist, ownState, percentOff, PHOTO_MAX, photoCount, photoPlan, photosChanged, postedAgo, reasonsLine, removedText, REPORT_NOTE_MAX, reportRow, safeLink, topReason, wishlistFromDeal } from './deals'

const NOW = Date.parse('2026-12-24T12:00:00Z')
const at = days => new Date(NOW + days * 86400000).toISOString()

describe('safeLink', () => {
  it('keeps https links and shows the host without www', () => {
    expect(safeLink(' https://www.shop.example/wheels?id=4 ')).toEqual({ href: 'https://www.shop.example/wheels?id=4', host: 'shop.example' })
  })
  it('refuses anything that is not a plain https link', () => {
    for (const bad of ['http://shop.example', 'javascript:alert(1)', 'data:text/html,x', 'https://me:pw@shop.example',
      'https://me@shop.example/x', 'shop.example', 'https://localhost/x', 'https://10.0.0.1/x', 'https://[::1]/x',
      'https://shop.example/a b', '', 'https://' + 'a'.repeat(500) + '.com']) {
      expect(safeLink(bad), bad).toBeNull()
    }
  })
})

describe('dealRow', () => {
  const link = { ...emptyDeal('link'), title: 'Carbon wheels 40% off', url: 'https://shop.example/w', price: '899', wasPrice: '1,499' }
  it('turns a link deal into its row', () => {
    expect(dealRow(link)).toEqual({ row: {
      kind: 'link', title: 'Carbon wheels 40% off', item_type: 'Wheels', brand: null, price: 899, note: null,
      audience: 'friends', url: 'https://shop.example/w', was_price: 1499, condition: null, area: null,
    } })
  })
  it('needs a safe link for a deal found online', () => {
    expect(dealRow({ ...link, url: 'http://shop.example' }).error).toMatch(/https/)
    expect(dealRow({ ...link, url: '' }).error).toMatch(/link/)
  })
  it('checks prices', () => {
    expect(dealRow({ ...link, price: 'cheap' }).error).toMatch(/dollars/)
    expect(dealRow({ ...link, wasPrice: '800' }).error).toMatch(/more than/)
    expect(dealRow({ ...link, price: '', wasPrice: '' }).row.price).toBeNull()
  })
  it('turns a listing into its row, with condition and area and no usual price', () => {
    const listing = { ...emptyDeal('listing'), title: 'My old Tarmac, 54 cm', price: '$1800', area: ' Boulder, CO ', audience: 'everyone', wasPrice: '3000' }
    expect(dealRow(listing).row).toMatchObject({ kind: 'listing', item_type: 'Bike', price: 1800, condition: 'good', area: 'Boulder, CO', was_price: null, url: null, audience: 'everyone' })
    expect(dealRow({ ...listing, condition: '' }).error).toMatch(/condition/)
    expect(dealRow({ ...listing, url: 'ftp://x' }).error).toMatch(/https/)
  })
  it('needs a title, a known type and audience', () => {
    expect(dealRow({ ...link, title: '  ' }).error).toMatch(/title/)
    expect(dealRow({ ...link, itemType: 'Car' }).error).toMatch(/what it is/)
    expect(dealRow({ ...link, audience: 'world' }).error).toMatch(/who sees/)
    expect(ITEM_TYPES[0]).toBe('Bike')
  })
})

describe('cards', () => {
  const deal = { id: 'a', userId: 'me', kind: 'link', title: 'x', itemType: 'Wheels', brand: 'Zipp', price: 900, wasPrice: 1500, status: 'active', createdAt: at(-1), expiresAt: at(29) }
  it('works out percent off and the detail line', () => {
    expect(percentOff(deal)).toBe(40)
    expect(percentOff({ ...deal, wasPrice: null })).toBeNull()
    expect(dealLine({ ...deal, kind: 'listing', condition: 'like_new', area: 'Boulder' })).toBe('Wheels · Zipp · Like new · Boulder')
  })
  it('counts the days left and offers Renew in the last week', () => {
    expect(daysLeft(deal, NOW)).toBe(29)
    expect(canRenew(deal, NOW)).toBe(false)
    expect(canRenew({ ...deal, expiresAt: at(5) }, NOW)).toBe(true)
    expect(canRenew({ ...deal, expiresAt: at(5), status: 'sold' }, NOW)).toBe(false)
    expect(ownState({ ...deal, expiresAt: at(-1) }, NOW)).toMatch(/Ended/)
    expect(ownState({ ...deal, status: 'sold' }, NOW)).toMatch(/Sold/)
    expect(ownState({ ...deal, expiresAt: at(0.5) }, NOW)).toBe('Leaves the list today')
  })
  it('filters by kind, type and mine, newest first, own ended deals only under Mine', () => {
    const deals = [
      deal,
      { ...deal, id: 'b', userId: 'them', kind: 'listing', itemType: 'Bike', createdAt: at(0) },
      { ...deal, id: 'c', userId: 'me', status: 'sold', createdAt: at(-2) },
    ]
    expect(filterDeals(deals, {}, 'me').map(d => d.id)).toEqual(['b', 'a'])
    expect(filterDeals(deals, { filter: 'listing' }, 'me').map(d => d.id)).toEqual(['b'])
    expect(filterDeals(deals, { itemType: 'Wheels' }, 'me').map(d => d.id)).toEqual(['a'])
    expect(filterDeals(deals, { filter: 'mine' }, 'me').map(d => d.id)).toEqual(['a', 'c'])
  })
  it('says how long ago it was posted', () => {
    expect(postedAgo(at(-0.5 / 24), NOW)).toBe('30m ago')
    expect(postedAgo(at(-25), NOW)).toBe('25d ago')
  })
  it('says the posting limit in words', () => {
    expect(dealError({ message: 'deal_limit', hint: 'At most 10 deals a day' }, 'x')).toBe('At most 10 deals a day. Try again later.')
    expect(dealError({ message: 'other' }, 'Couldn’t post')).toBe('Couldn’t post')
  })
})

describe('wishlistFromDeal (CIQ-276)', () => {
  const found = { id: 'd1', userId: 'u2', kind: 'link', title: 'Zipp 303 Firecrest', itemType: 'Wheels', brand: 'Zipp', price: 999, wasPrice: 1500, url: 'https://shop.example/zipp', condition: null }
  const selling = { id: 'd2', userId: 'u3', kind: 'listing', title: 'Tarmac SL7, 56', itemType: 'Bike', brand: 'Specialized', price: 3200, url: null, condition: 'like_new' }

  it('copies what it is, the price and the link, never the deal or its poster', () => {
    const part = wishlistFromDeal(found)
    expect(part).toEqual({ name: 'Zipp 303 Firecrest', type: 'Wheels', brand: 'Zipp', status: 'wishlist', price: 999, condition: '', note: '', url: 'https://shop.example/zipp', fromDeal: 'link' })
    expect(JSON.stringify(part)).not.toMatch(/d1|u2/)
  })

  it('makes a wishlist bike from a bike, with a listing\'s condition', () => {
    expect(wishlistFromDeal(selling)).toMatchObject({ type: 'Bike', status: 'wishlist', condition: 'Like new', url: null, fromDeal: 'listing' })
  })

  it('drops a link that is not plain https', () => {
    expect(wishlistFromDeal({ ...found, url: 'http://shop.example/zipp' }).url).toBeNull()
  })

  it('knows when it is on the wishlist already', () => {
    const saved = { ...wishlistFromDeal(found), id: 'p1' }
    expect(onWishlist([saved], found)).toBe(true)
    expect(onWishlist([{ ...saved, status: 'owned' }], found)).toBe(false)
    expect(onWishlist([saved], selling)).toBe(false)
  })
})

describe('reports (CIQ-277)', () => {
  it('builds a report row with a known reason and a trimmed, capped note', () => {
    expect(reportRow('d1', 'scam', '  too cheap  ')).toEqual({ deal_id: 'd1', reason: 'scam', note: 'too cheap' })
    expect(reportRow('d1', 'spam', '   ')).toEqual({ deal_id: 'd1', reason: 'spam', note: null })
    expect(reportRow('d1', 'other', 'x'.repeat(400)).note).toHaveLength(REPORT_NOTE_MAX)
    expect(() => reportRow('d1', 'nope')).toThrow('Pick a reason')
  })
  it('counts reasons most first and picks the top one to remove for', () => {
    expect(reasonsLine({ spam: 1, scam: 2 })).toBe('Looks like a scam × 2 · Spam or not a real deal × 1')
    expect(reasonsLine({})).toBe('')
    expect(topReason({ spam: 1, scam: 2 })).toBe('scam')
    expect(topReason({ stolen: 1, spam: 1 })).toBe('stolen')
    expect(topReason({})).toBe('other')
  })
  it('tells the poster why a deal was removed, and keeps it out of All', () => {
    const removed = { id: 'r', userId: 'me', kind: 'link', itemType: 'Chain', status: 'active', createdAt: '2026-12-20T00:00:00Z',
      expiresAt: new Date(Date.now() + 86400e3).toISOString(), removedAt: '2026-12-24T00:00:00Z', removedReason: 'scam' }
    expect(removedText(removed)).toMatch(/because it looked like a scam/)
    expect(removedText({ ...removed, removedReason: null })).toMatch(/broke the terms/)
    expect(removedText({ ...removed, removedAt: null })).toBeNull()
    expect(ownState(removed)).toBe('Removed: only you see it')
    expect(filterDeals([removed], { filter: 'all' }, 'me')).toHaveLength(0)
    expect(filterDeals([removed], { filter: 'mine' }, 'me')).toHaveLength(1)
  })
  it('reads the database refusals', () => {
    expect(dealError({ message: 'report_limit' }, 'x')).toMatch(/a lot of reports/)
    expect(dealError({ code: '23505' }, 'x')).toBe('You’ve already reported this one.')
    expect(dealError({ message: 'deal_removed' }, 'x')).toMatch(/only be deleted/)
  })
})

describe('listing photos (CIQ-278)', () => {
  const file = n => ({ name: `${n}.jpg`, type: 'image/jpeg', size: 10 })
  const preview = f => `blob:${f.name}`

  it('adds picked files up to 4 and says how many did not fit', () => {
    const saved = [{ path: 'u/d/a.jpg' }, { path: 'u/d/b.jpg' }]
    const { photos, skipped } = addPicked(saved, [file(1), file(2), file(3)], preview)
    expect(photos).toHaveLength(PHOTO_MAX)
    expect(photos.slice(2).map(p => p.url)).toEqual(['blob:1.jpg', 'blob:2.jpg'])
    expect(skipped).toBe(1)
    expect(addPicked(photos, [file(9)], preview)).toEqual({ photos, skipped: 1 })
    expect(photoCount(photos)).toBe('4 of 4 photos')
  })

  it('plans what to keep, upload and delete, in the order shown', () => {
    const f = file(1)
    const plan = photoPlan(['u/d/a.jpg', 'u/d/b.jpg', 'u/d/c.jpg'], [{ path: 'u/d/c.jpg' }, { file: f, url: 'blob:1' }, { path: 'u/d/a.jpg' }])
    expect(plan).toEqual({ keep: ['u/d/c.jpg', 'u/d/a.jpg'], files: [f], drop: ['u/d/b.jpg'] })
    expect(photoPlan(undefined, [])).toEqual({ keep: [], files: [], drop: [] })
  })

  it('knows when nothing changed, including order', () => {
    const saved = ['u/d/a.jpg', 'u/d/b.jpg']
    expect(photosChanged(saved, saved.map(path => ({ path })))).toBe(false)
    expect(photosChanged(saved, [{ path: 'u/d/b.jpg' }, { path: 'u/d/a.jpg' }])).toBe(true)
    expect(photosChanged(saved, [{ path: 'u/d/a.jpg' }])).toBe(true)
    expect(photosChanged([], [{ file: file(1), url: 'blob:1' }])).toBe(true)
    expect(photosChanged([], [])).toBe(false)
  })

  it('words the database refusing the photos', () => {
    expect(dealError({ message: 'deal_photos' }, 'x')).toBe('Couldn’t save the photos on the listing. Try again.')
  })
})
