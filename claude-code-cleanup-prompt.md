# Cadence IQ — Bug Fix & Code Health Cleanup

Before starting: `git status` currently shows several modified-but-uncommitted files plus one untracked file (`src/sections/athlete/trainingRec.js`). Review what's already in progress before touching those files so you don't clobber work in flight — build on top of it, don't discard it.

Work through the sections below in order. After each section, run `npm run lint` and fix anything it flags before moving to the next one. Do not attempt any items listed under "Out of scope" — flag them to me instead of doing them.

---

## 1. Remove Strava entirely

I don't want to rely on Strava as a data source at all — not even as a mock/demo.

- Delete `src/services/stravaData.js`.
- Grep the whole repo for anything importing from it (`STRAVA_BY_DATE`, `STRAVA_ACTIVITIES`, `stravaData`, or similar) and remove those code paths from every consuming component.
- Remove any Strava-branded UI — nav items, "Connect Strava" buttons/settings entries, logos — anywhere it currently implies a live or plannable integration.
- Where a component loses its default/fallback data source because of this removal, do NOT replace it with another fake dataset. Show a genuine empty/placeholder state instead (e.g. "No activity data yet" / "Connect Garmin or Whoop to see this").
- Check `CLAUDE.md` and any other docs in the repo for references to Strava as a data source and update them to reflect that it's not part of the stack.
- Confirm `npm run build` still succeeds after removal.

## 2. Fix the orphaned Analytics section

`AnalyticsSection.jsx` is fully built (PMC/CTL-ATL-TSB chart, weekly TSS/hours, Whoop history) but unreachable — likely left over from the nav restructure.

- In `App.jsx`, replace the `<Route path="analytics" element={<Navigate to="/athlete" replace />} />` redirect with the real `<AnalyticsSection />` route.
- Add an "Analytics" entry back into `TopNav.jsx`'s `NAV_ITEMS`.
- Confirm it renders correctly end-to-end from a nav click, with no console errors.

## 3. Stop silently faking Whoop data

In `AthleteSection.jsx`, when Whoop isn't connected or hasn't loaded, the app currently falls back to a hardcoded `WHOOP_DATA` object (recovery %, HRV, sleep hours) with no indication to the user that it's not real (`live.recovery ?? WHOOP_DATA.recovery` and similar patterns). This misrepresents demo data as a live reading.

- Replace the silent fallback with a genuine "not connected" empty state (e.g. "Connect Whoop to see recovery data") wherever Whoop isn't actually connected.
- It's fine to keep `WHOOP_DATA` around as an explicitly-labeled demo/preview state (e.g. a small "Demo data" badge) if that's useful for development, but it must never render indistinguishably from real data.

## 4. Fix stale UI state and copy

- `WeeklyCalendar.jsx` currently defaults calendar state to a hardcoded `{ year: 2026, month: 5 }`. Change this to derive the default from `new Date()` so the calendar always opens on the actual current month.
- The Zwift widget in `WeeklyCalendar.jsx` still says "Zwift integration coming soon," but `api/zwift.cjs` already has a working implementation (local `.fit` file parsing with real normalized-power calculation). Update the copy to match reality, and wire the widget to the working backend if it isn't already.

## 5. Consolidate duplicate TSS / training-load math

There are currently three different implementations of TSS/intensity-factor calculation with different constants, meaning the same ride can score differently depending on which code path touches it: `api/utils.cjs` (server-side, physics-based `(movingSecs/3600) * IF² * 100` — treat this as canonical), and separate keyword-based estimators elsewhere (previously in `stravaData.js`, and in `trainingRec.js`/`WeeklyCalendar.jsx`).

- Extract the canonical formula from `api/utils.cjs` into a shared module usable both server- and client-side (e.g. `src/utils/trainingLoad.js` mirroring the same math, or a shared package both `api/` and `src/` import from if your build setup supports it).
- Route all TSS/IF/normalized-power calculations through that single implementation.
- If a keyword-based fallback is still needed for rides with no power data, keep it, but document clearly in a comment that it's a fallback-only estimate and keep it isolated from the primary calculation path.

## 6. Fix desynced localStorage state

`ciq_user_workouts` is currently read and written independently in both `AthleteSection.jsx` and `WeeklyCalendar.jsx` via separate `useState` copies, which can desync.

- Consolidate this into a single source of truth — either lift it into `ProfileContext` or introduce a small dedicated context/hook (e.g. `WorkoutsContext` or `useUserWorkouts()`) — and have both components read/write through that instead of maintaining their own copies.

## 7. Break the cross-file component coupling

`WeeklyCalendar.jsx` imports `SeasonArc` from `AthleteSection.jsx`. Extract `SeasonArc` (and any other components in these two files that the other file also depends on) into a shared location — e.g. `src/components/shared/` — and have both files import from there instead of from each other.

Do not do a broader decomposition of `WeeklyCalendar.jsx` or `AthleteSection.jsx` in this pass — see "Out of scope" below.

## 8. Strip debug logging of sensitive data

`api/server.cjs` and `api/whoop.cjs` currently log partial OAuth codes and full request URLs (including query params) to stdout during the Whoop auth flow.

- Remove these logs, or gate them behind an explicit `DEBUG=true` env flag that's off by default, so no token/code fragments print during normal `npm run dev:all` usage.

## 9. Fix design token drift

- `tokens.css`'s current accent color doesn't match what's documented in `CLAUDE.md` (`#00C896`). Decide which is the intended value and make the file and the docs agree.
- The header color (`#0A1628` or similar) is hardcoded as a literal hex string across many components (`TopNav.jsx`, `AthleteSection.jsx`, `WeeklyCalendar.jsx`, `EquipmentSection.jsx`, `SocialSection.jsx`, `SeasonSetupModal.jsx`, `Avatar.jsx`) instead of using `var(--color-header)`. Grep for the literal hex value across `src/` and replace every instance with the CSS variable, so that changing the token in `tokens.css` actually propagates through the whole app.

---

## Out of scope for this pass — do not do these

- Don't build a database or real backend persistence layer. That's a separate, larger project.
- Equipment and Social sections can stay UI-only with mock/local data — no need to wire up real persistence. Just make sure any mock data they display is clearly identifiable as placeholder (a small "Demo data" label is enough) rather than presented as live, the same way Whoop's fallback needs fixing in Section 3.
- Don't split `WeeklyCalendar.jsx` or `AthleteSection.jsx` into smaller files beyond the specific shared-component extraction in Section 7. Full decomposition of those files is a separate follow-up.
- Don't change the OAuth/session storage mechanism (flat JSON session files for Garmin/Whoop) — that's acceptable for now.
- Don't add automated tests as part of this pass unless a fix is risky enough that you think a quick test is warranted to avoid regressing it — use your judgment, but this isn't a "add test coverage" task.

---

## Verification before you're done

1. `npm run lint` — zero warnings/errors.
2. `npm run build` — succeeds.
3. `npm run dev:all` — manually click through Athlete, Analytics, Equipment, Social, and Garage/settings. Confirm no console errors, confirm the Whoop-disconnected state shows a placeholder (not fake numbers), confirm there's no remaining trace of Strava anywhere in the UI.
4. Give me a summary at the end: what changed, file by file, and flag anything that was ambiguous or that you made a judgment call on so I can review it.
