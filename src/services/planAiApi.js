import { apiFetch } from './apiFetch'

// AI for training plans (CIQ-88, CIQ-93), through the server (server/planAi.cjs), which calls
// Claude only while the owner has the coach switched on (CIQ-70, CIQ-75). Both answer with a
// plan as CSV in the CadenceIQ format, read by the upload's own reader (planRead.js).

const OFF = { on: false, reason: 'off', message: 'Coming when the coach is on', tier: null, allowance: null }

// → { on, reason, message, tier, allowance }: allowance = the rider's AI plans this season
// (CIQ-160, lib/aiAllowance.js), reason 'allowance' once they're used up. Unreachable or
// local-only → off.
export async function loadPlanAiStatus() {
  try {
    const res = await apiFetch('/api/plan-ai/status')
    if (!res.ok) return OFF
    const json = await res.json()
    return { on: json.on === true, reason: json.reason ?? null, message: json.message ?? null, tier: json.tier ?? null, allowance: json.allowance ?? null }
  } catch {
    return OFF
  }
}

async function post(path, body) {
  let res
  try {
    res = await apiFetch(path, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) })
  } catch {
    throw new Error("Can't reach CadenceIQ just now. Try again in a minute.")
  }
  const json = await res.json().catch(() => ({}))
  if (!res.ok || typeof json.csv !== 'string') throw new Error(json.error || "The AI couldn't write the plan just now. Try again in a minute.")
  return json.csv
}

// CIQ-88: a plan file's text (planText.js) → CSV.
export const aiReadPlan = (text, fileName) => post('/api/plan-ai/read', { text, fileName })

// CIQ-93: the rider's saved Build my plan answers → CSV. Save the answers first: the server
// sends only what's saved.
export const aiBuildPlan = () => post('/api/plan-ai/build', {})
