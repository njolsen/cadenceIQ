// Wahoo's API Agreement (CIQ-149, CIQ-255; summarised in docs/security.md): rides from Wahoo are
// labelled Wahoo, anything worked out partly from them says so with a link to Wahoo, and riders get
// a clear link to their Wahoo account. Pure, shared by every screen. Wahoo's own logos come from its
// Media Kit once the owner downloads them (docs/images.md); until then the attribution is text.

export const WAHOO_URL = 'https://www.wahoofitness.com'
export const WAHOO_ACCOUNT_URL = 'https://www.wahoofitness.com/customer/account/login'
export const WAHOO_ATTRIBUTION = 'Ride data from Wahoo.'
export const WAHOO_NAME = 'Wahoo'

// Did Wahoo record this ride (it alone, or as one copy of a merged ride)?
export const fromWahoo = act => Boolean(act) && (act.source === 'wahoo' || (act.sources ?? []).includes('wahoo'))

// 'Wahoo', or null for a ride Wahoo didn't record. Wahoo sends no device model.
export const wahooLabel = act => (fromWahoo(act) ? WAHOO_NAME : null)

// Any ride in a list (or a { date: [rides] } map) partly from Wahoo.
export function usesWahoo(rides) {
  const list = Array.isArray(rides) ? rides : Object.values(rides ?? {}).flat()
  return list.some(fromWahoo)
}
