import { apiFetch } from './apiFetch'

// Delete my account (CIQ-35): the server disconnects the rider's apps, deletes their files and
// their account, and every row goes with it. The sign-in screen says it's done (DELETED_KEY).
export const DELETED_KEY = 'ciq_account_deleted'

export async function deleteAccount(userId) {
  let res
  try {
    res = await apiFetch('/api/account', { method: 'DELETE' })
  } catch {
    throw new Error("Can't reach the CadenceIQ server")
  }
  const body = await res.json().catch(() => ({}))
  if (!res.ok || !body.deleted) throw new Error(body.error || "Couldn't delete your account")
  // This browser's leftovers for that account (sync markers and the like).
  for (const key of Object.keys(localStorage)) if (key.includes(userId)) localStorage.removeItem(key)
  sessionStorage.setItem(DELETED_KEY, '1')
}
