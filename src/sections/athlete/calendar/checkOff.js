// Ticking off the sessions a rider does without a recording (CIQ-214): gym / strength and PT /
// mobility. Rides are judged from the ride itself (planCompletion.js); these are just done or not.
// The tick lives on the item (`done: true`, saved in the workout's structure with its details).

export const CHECKABLE = ['gym', 'mobility']

export const isCheckable = item => CHECKABLE.includes(item?.type)

// The item with its tick flipped (a tick taken back removes the field).
export function toggleDone(item) {
  if (!isCheckable(item)) return item
  if (item.done) {
    const { done: _done, ...rest } = item
    return rest
  }
  return { ...item, done: true }
}

// 'Done' / 'Not done' for a past day, 'To do' for today or later.
export function checkLabel(item, date, today) {
  if (!isCheckable(item)) return null
  if (item.done) return 'Done'
  return date < today ? 'Not done' : 'To do'
}

// PT and mobility suggestions for the form's quick-add chips: the exercise and a usual amount.
// Common stretches and mobility drills for cyclists; the rider edits the amount.
export const MOBILITY_SUGGESTIONS = [
  { name: 'Hip flexor stretch', amount: '2 × 45 s each side' },
  { name: 'Pigeon pose', amount: '2 × 60 s each side' },
  { name: 'Hamstring stretch', amount: '2 × 45 s each side' },
  { name: 'Quad stretch', amount: '2 × 45 s each side' },
  { name: 'Calf stretch', amount: '2 × 45 s each side' },
  { name: 'Cat-cow', amount: '10 slow reps' },
  { name: 'Thoracic rotation', amount: '10 each side' },
  { name: "Child's pose", amount: '60 s' },
  { name: 'Glute bridge', amount: '2 × 12' },
  { name: 'Dead bug', amount: '2 × 10 each side' },
  { name: 'Foam roll quads and IT band', amount: '2 min each leg' },
  { name: 'Foam roll upper back', amount: '2 min' },
]

export const MOBILITY_NAME = 'PT and mobility'

// A key session (CIQ-246): the week's ride that matters, starred by a plan or by the rider.
export function toggleKey({ keySession, ...item }) {
  return keySession ? item : { ...item, keySession: true }
}
