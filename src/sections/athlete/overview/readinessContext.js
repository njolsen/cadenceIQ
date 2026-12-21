import { dayOutlook, usualRecovery } from './readiness'
import { loadContext } from './todayOptions'

// What readiness needs beyond the day itself (CIQ-123), from the page's data, so the Overview
// and the calendar's Today strip score a day the same way:
//   load    loadContext(): fitness / fatigue going into the day, a week's climb, hard days in a row
//   outlook dayOutlook(): the phase (training plan, else season plan) and the next A / B race
//   usual   usualRecovery(): the rider's own average recovery over the last 30 days | null
// rides: every loaded ride; trainingPlan: the active plan | null | undefined (loading);
// seasonWeeks: seasonPlan().weeks; races: the season's races; recoveries: saved wearable
// days keyed by date (loadRecoveryDays()) | null.
export function readinessContext({ day, rides = [], trainingPlan = null, seasonWeeks = [], races = [], recoveries = null }) {
  return {
    load: loadContext(rides, day),
    outlook: dayOutlook({ day, trainingPlan: trainingPlan ?? null, seasonWeeks, races }),
    usual: usualRecovery(recoveries, day),
  }
}
