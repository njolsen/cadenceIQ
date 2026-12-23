// The first-sign-in tour (CIQ-191): a few coach marks over the real Overview, after Connect your
// apps and the plan step. Each step points at an element marked data-tour="<target>"; a step whose
// element isn't on the page (still loading, not signed in) is left out. Seen once per rider
// (profiles.onboarding.tourSeenAt); Take the tour in the avatar menu replays it (START_TOUR).
export const START_TOUR = 'ciq:start-tour'

export const TOUR_STEPS = [
  { target: 'glance', title: 'Your week at a glance',
    body: 'Three cards answer three questions each morning: are you getting fitter, what is this week for, and how is your body taking it. Details opens the numbers.' },
  { target: 'week', title: "This week's stage",
    body: 'Your week drawn like a race stage: peaks are the work, valleys are where it sinks in. Solid days are done, lighter ones planned.' },
  { target: 'tab-calendar', title: 'Training & racing calendar',
    body: 'Plan workouts, add races, and build or upload a training plan.' },
  { target: 'tab-analytics', title: 'Analytics',
    body: 'Fitness and fatigue, power, health, and the journal of advice against what you did.' },
  { target: 'coach', title: 'Ask the coach',
    body: 'Questions about your training, answered from your own numbers.' },
  { target: 'today', title: 'Today',
    body: "Today's session, with Ride it to ride it on your trainer. When you're clearly more tired or fresher than usual, it offers an easier or harder version." },
  { target: 'feedback', title: 'Tell us',
    body: 'Something wrong or missing? Feedback sends a note with a picture of the screen.' },
]

export function startTour() {
  window.dispatchEvent(new Event(START_TOUR))
}

// Should the tour open by itself? Once, for a rider who hasn't seen it, on the Athlete page.
export function tourDue(onboarding, pathname) {
  return !onboarding?.tourSeenAt && pathname === '/athlete'
}

export const TIP = { gap: 12, margin: 12, phone: 640 }

// Where the tip goes for a target's rect, the tip's size and the viewport. On a phone it's a
// sheet along the bottom (the top when the target sits in the lower half); otherwise below the
// target, above when there's no room below, kept inside the screen.
export function placeTip(rect, tip, view) {
  const { gap, margin, phone } = TIP
  if (view.width < phone) {
    const low = rect.top + rect.height / 2 > view.height / 2
    return { side: low ? 'top' : 'bottom', left: margin, width: view.width - 2 * margin,
      top: low ? margin : view.height - tip.height - margin }
  }
  const width = Math.min(tip.width, view.width - 2 * margin)
  const left = Math.min(Math.max(rect.left + rect.width / 2 - width / 2, margin), view.width - width - margin)
  const below = rect.bottom + gap
  const above = rect.top - gap - tip.height
  if (below + tip.height <= view.height - margin || above < margin) {
    return { side: 'below', left, width, top: Math.min(below, Math.max(view.height - tip.height - margin, margin)) }
  }
  return { side: 'above', left, width, top: above }
}

// The rect of the first visible element marked for a target, or null.
export function targetRect(target, doc = document) {
  for (const el of doc.querySelectorAll(`[data-tour="${target}"]`)) {
    const r = el.getBoundingClientRect()
    if (r.width > 0 && r.height > 0) return { el, rect: r }
  }
  return null
}
