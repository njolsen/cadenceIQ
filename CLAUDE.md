# CadenceIQ

Cycling training platform for self-coached athletes: daily readiness, a training & racing calendar, load/performance/health analytics, equipment ("My Garage") tracking, and a social feed. Design philosophy: **data-dense but calm** — numbers everywhere, visual noise nowhere.

Single-rider prototype that runs locally or hosted on Vercel (CIQ-17, `docs/deploy.md`). Some screens still use sample data from component modules; real data comes from an Express server (locally, or as a Vercel function) that reads Zwift `.fit` files, Strava (which also brings in Garmin rides), Whoop, and BikeReg. A Supabase (Postgres) database with schema v1 holds the profile (CIQ-7), season + races (CIQ-8), planned workouts (CIQ-9), each day's schedule (CIQ-10), the garage (CIQ-11), completed rides from every source (Strava since CIQ-12, Zwift / Garmin / Whoop / uploads since CIQ-66; the calendar, Today strip and Analytics read them from there) Whoop recovery per day (CIQ-13) and daily fitness / fatigue / form (CIQ-15).

## Commands

```bash
npm run dev       # Vite frontend on :5173 (proxies /api and /auth to :3001)
npm run api       # Express API on :3001 (server/server.cjs); needs .env for Whoop and Strava (+ SUPABASE_URL / SUPABASE_SECRET_KEY to keep tokens in the database)
node server/jobs/sync.cjs  # the nightly sync, by hand (GitHub Actions runs it daily: .github/workflows/nightly-sync.yml)
# Supabase keys: copy .env.example → .env.local and fill VITE_SUPABASE_URL / VITE_SUPABASE_PUBLISHABLE_KEY
npm run dev:all   # both
npm run lint      # ESLint, zero warnings allowed — must pass
npm test          # Vitest, the core math (TSS, zones, PMC, merging, readiness, free time, wear) — must pass
npm run build     # production build — must pass
```

**Before calling a change done:** `npm run lint && npm test && npm run build` (GitHub Actions runs the same three on every pull request: `.github/workflows/ci.yml`). Tests live next to the module they cover (`tss.js` → `tss.test.js`); a change to any number the app computes needs a test. For UI changes, also run the app and look at the affected screen. Without the API running, the app still renders (fetches fail quietly; Analytics shows empty charts).

## Backlog & how we work

The backlog (epics + user stories, ranked) lives in the **CadenceIQ Backlog** artifact: https://claude.ai/artifact/EDq2dYK3Dus3fKTrJaRD5u. Its database has `epics/E*` and `stories/CIQ-*` documents (fields: `key, title, story, ac[], status, phase, epic, size, rank, blocker, notes, updated, by`). Statuses: `idea → backlog → next → doing → done`, or `blocked`. Lower `rank` = higher priority.

- Work **one story at a time**, top of the queue first, unless the owner picks another.
- Before starting: set the story to `doing`. When its acceptance criteria are met and lint/build pass: set it to `done`, add a note (branch/PR), and stamp `updated` / `by: "Claude"`.
- New work discovered along the way becomes a new story (next free `CIQ-` number) rather than scope creep.
- Phases: **poc** (owner only, ~$0/month, Dec 2026–Mar 2027) → **beta** (5–10 invited riders, Apr–Aug 2027) → **public** (target Dec 2027).
- Known external limits: no public Zwift API (use Strava + .zwo export); official Garmin access needs Garmin Connect Developer Program approval (CIQ-27). Until then Garmin rides come through Strava; the unofficial password login was removed in CIQ-16 and must not come back.

## Architecture

```
Browser (React 18 + Vite 4 + Tailwind 3 + Recharts + React Router 7)
  │  apiFetch('/api/...')  — relative URLs + the Supabase session; locally the Vite proxy forwards to :3001
  ▼
Express (server/server.cjs, CommonJS) — `npm run api` locally; on Vercel api/index.js serves the same app (vercel.json routes /api/* and /auth/* to it)
  ├─ server/fit.cjs     .fit → activity (any device); shared by the Zwift scan and uploads
  ├─ server/zwift.cjs   reads ~/Documents/Zwift/Activities/*.fit (server must run on the athlete's machine)
  ├─ server/uploads.cjs .fit files uploaded by hand, kept in data/uploads/<start ms>.fit (gitignored)
  ├─ server/whoop.cjs   OAuth 2.0; tokens via server/tokenStore.cjs
  ├─ server/strava.cjs  OAuth 2.0 (needs activity:read_all); tokens via server/tokenStore.cjs
  ├─ server/google.cjs  Google Calendar, read-only OAuth 2.0 (calendar.readonly); one day's busy events (CIQ-20)
  ├─ server/tokenStore.cjs  where OAuth tokens live: integration_tokens row (with the service key) or .whoop/.strava-session.json
  ├─ server/riderState.cjs  which rider a request runs as (AsyncLocalStorage): per-rider Whoop / Strava session, refresh, cache
  ├─ server/oauthState.cjs  signed OAuth state (rider, provider, 10-min expiry) + a nonce cookie that ties the callback to the browser
  ├─ server/supabaseAdmin.cjs  service-key client + userFromRequest(req) (verifies the app's Bearer session; a removed tester gets null)
  ├─ server/admin.cjs   /api/admin: the owner's testers (CIQ-28): list, invite (email or link), remove / restore
  └─ /api/bikereg/search  proxies BikeReg's public search

GitHub Actions (daily 12:23 UTC + Run workflow) → server/jobs/sync.cjs → Supabase with the service key:
  every integration_tokens row: Strava → activities, Whoop → recovery_days, from 3 days before the last ok run; one sync_runs row per provider
  then every profile: saved activities → daily_metrics (CTL / ATL / TSB via src/lib/pmc.js, at the profile's FTP)

Browser ──supabase-js (src/services/supabase.js)──▶ Supabase project "cadenceiq" (us-east-1, free tier)
  Postgres 17 + Auth + row-level security. Screens use it via src/services/*Api.js (profile, season + races, workouts, schedule days, garage, rides, Whoop days).
```

API routes: `GET /api/activities` (local-only mode: Zwift+Whoop+uploads+Strava, 30-min in-memory cache keyed by rider + range + FTP; each ride has `est_tss`, `tss_estimated`, `intensity_factor`, and `sources` — every source that recorded it. `mergeActivities()` in `src/lib/mergeActivities.js` (shared with the browser) folds activities from different sources that start within 15 min and overlap for 60%+ of the longer one into one: the one with power wins, then heart rate, then Zwift > upload > Garmin > Whoop; it keeps its own id and TSS and borrows missing HR, distance, elevation, cadence, calories and Whoop strain from the others. Same-source activities and ones without a start time are never merged; `meta.merged` counts folded activities; Strava ranks after Garmin (saved `garmin` rows from before CIQ-16), and a Strava failure leaves the other sources showing), `GET /api/activities/local?start=&end=&ftp=` (the rides only this machine can read — Zwift, Whoop workouts, uploads — unmerged, each with `external_id`, for saving to `activities`), `POST /api/whoop/connect` (→ `{ url }` of Whoop's login page; send the app's Supabase session as `Authorization: Bearer`, required when tokens go to the database), `GET /auth/whoop/callback`, `GET /api/whoop/{status,recovery,history}` (status is `{ connected, configured, name, connectedAt }`; recovery also carries last night's sleep and wake time; trends are `up`/`down`/`flat`, or `null` with nothing to compare), `GET /api/whoop/days?since=YYYY-MM-DD` (one row per day for `recovery_days`: the morning's scored recovery, the sleep it came from and its cycle's strain, dated by the local wake date; when two cycles end on one date the morning one is kept), `POST /api/whoop/disconnect`, `POST /api/strava/connect` (same as Whoop's), `GET /auth/strava/callback` (back to `/athlete?strava=connected` or `?strava_error=`; both callbacks refuse a state they didn't issue), `GET /api/strava/status` (`{ connected, configured, name }`), `POST /api/strava/disconnect` (also revokes access at Strava), `GET /api/strava/history?since=YYYY-MM-DD&ftp=` (every activity since a date, scored, with `external_id`, `elapsed_time_s`, `distance_m`, `elevation_m`, `gear_id`), `POST /api/activities/upload?ftp=` (raw .fit body → `{ activity, duplicate }`), `POST /api/google/connect`, `GET /auth/google/callback` (back to `/athlete?google=connected` or `?google_error=`), `GET /api/google/status`, `POST /api/google/disconnect` (also revokes at Google), `GET /api/google/events?timeMin=&timeMax=` (ISO instants for the browser's local day, max 2 days: timed events across the calendars shown in Google Calendar, not declined, not marked free, deduplicated; `id` is a hash of calendar + event id, since calendar ids are often email addresses; titles are personal, never logged), `GET /api/zwift/status`, `GET /api/admin/testers` + `POST /api/admin/invite` (`{ email, send }` → `{ sent }` or `{ link }`) + `POST /api/admin/testers/:id/remove|restore` (admins only: a row in `app_admins`; needs the service key; CIQ-28), `GET /api/bikereg/search?region=`, `GET /api/legacy/user-workouts` + `POST /api/legacy/user-workouts/imported` (one-time import of the old Mac workouts file).

**Riders and hosting (CIQ-17):** every `/api` request goes through one middleware: it reads the rider from `Authorization: Bearer` (`userFromRequest()`, sent by `services/apiFetch.js`) into `req.userId` and runs the route with `asRider(userId)`, so `whoop.cjs` / `strava.cjs` use that rider's `integration_tokens` row (`riderStates()` in `riderState.cjs`; no rider = the local fallback: the session file or the single row). The nightly job wraps each rider's calls in `asRider()`. **Hosted** (`VERCEL` or `HOSTED` set): requests without a valid session get 401 (BikeReg too); no Zwift scan or uploads folder (`/api/zwift/status` returns `hosted: true` and the Settings card says Zwift rides come via Strava); uploads are parsed, not kept (4.5 MB body limit); the legacy workouts import returns nothing; `OAUTH_STATE_SECRET` is required. Locally a missing session still works (fallback rider). OAuth callbacks need the state's nonce cookie (`ciq_oauth_<provider>`, HttpOnly, SameSite=Lax, path `/auth/<provider>`); cookies ignore ports, so it works across :5173 and :3001.

**Logging (server/):** never log tokens, auth codes, request URLs with query strings, raw upstream bodies or personal details. Use `debugLog()` from `server/utils.cjs` (prints only with `DEBUG=true`) for diagnostics, and `upstreamError()` for failed upstream calls; error messages reach logs, HTTP responses and redirect URLs. `data/` holds local personal data and is gitignored.

**State:** `ProfileContext` (`src/context/ProfileContext.jsx`) loads the athlete profile (`firstName, lastName, location, ftp, weight (kg), zones, avatarUrl, units, timezone, setupDone, raceCategories, usacLicense`) from the `profiles` row before rendering the app (localStorage `ciq_profile` in local-only mode) — read it with `useProfile()`. **Profile setup (CIQ-61):** a profile that was never set up (no `setup_done_at` and no name / FTP / weight) shows `components/profile/ProfileSetup.jsx` instead of the app: name, FTP or "I don't know", weight, units, timezone (pre-filled from the browser); Skip for now saves only the timezone and `setup_done_at`. Weight is typed and shown in the profile's units and stored in kg (`lib/units.js`). While FTP is empty, `layout/FtpBanner.jsx` under the nav asks for it; any screen opens the Profile drawer (`layout/ProfileModal.jsx`) with `window.dispatchEvent(new Event(OPEN_PROFILE))`. Only the profile's weight follows `units` so far; the garage still shows miles. **Racing categories (CIQ-63):** entered by hand in the Profile drawer's Racing section (`layout/RacingFields.jsx`; USA Cycling has no public lookup): license number + a category per discipline (`lib/raceCategories.js`: road / gravel / cx / mtb / track), shown as badges under the name on the Athlete page (`components/RaceCategoryBadges.jsx`). `updateProfile(patch)` saves first and throws if the save fails. `ftp`, `weight` and `zones` are `null` until the athlete enters them: code that needs FTP must handle that (no made-up fallback FTP; the API scores rides without FTP as duration estimates). **Season and races** (`services/seasonApi.js`, `seasons` + `races` tables, or localStorage `ciq_season` when local-only) are loaded by `AthleteSection` into `seasonData = { season: { id, start, end } | null, races }`; its `handleAddRace / handleUpdateRace(id, patch) / handleRemoveRace / handleSaveSeasonDates` save first, then update state, and show a banner if a save fails. **Races are the calendar's event items**: `WeeklyCalendar` merges them into each day's items as `type: 'event'` and routes edits back to the race handlers, so the season panel and the calendar show one list. Race priority is `'A Race' | 'B Race' | 'C Race'` in the app, `A/B/C` in the database. **Planned workouts** (bike / gym / plan; `services/workoutsApi.js`, `workouts` table, or localStorage `ciq_user_workouts` when local-only) are loaded by `AthleteSection` too, as `{ date: [items] }`, with `handleAddWorkout / handleUpdateWorkout / handleRemoveWorkout(date, …)`; an item's details live in the row's `structure` jsonb unchanged. **Training plans (CIQ-85):** `services/plansApi.js` (`training_plans`, or localStorage `ciq_training_plan` when local-only): one active plan (`{ id, name, startDate, weeksCount, goalRaceId, sourceFile, phases: [{ name, startWeek, endWeek, focus }], weeks: [{ week, tssTarget, note }] }`), loaded by `AthleteSection` as `trainingPlan`. Its sessions are ordinary workouts with `planId` (+ `keySession`), so every screen shows them like any workout; `createPlan()` saves the plan and its sessions in one step (`create_training_plan` RPC, refused while a plan is active), `removePlan()` deletes its sessions from today on and retires it (`remove_training_plan`; past sessions stay). The calendar shows a plan bar (`calendar/PlanBar.jsx`: phase, week n of N, TSS this plan week vs its target, next key session, Remove plan with a confirm) from `planProgress()` (`calendar/planProgress.js`; plan weeks run in 7-day steps from the start date; with no week target, the week's sessions add up to one), and tags plan sessions "Plan" / "★ Plan" (desktop). A pasted copy of a plan session is the rider's own workout. The Overview's week strip outlines the plan's key sessions. With no plan, the calendar shows a one-line banner that opens **How to make a plan file** (CIQ-86, `calendar/PlanFileGuide.jsx`): the steps, a copyable prompt for any AI chat, the columns, the structure syntax, an example and the template (`public/cadenceiq-plan-template.csv`). The format is defined once in `lib/planFormat.js` (columns, zones, structure rules, example rows, the AI prompt) and written up in `docs/plan-format.md`; `docs/plan-examples/` holds the same plan as .csv / .xlsx / .docx / .pdf plus a dated CSV, and `planFormat.test.js` checks that the template and examples follow the format (each structure adds up to its duration). **Upload my plan (CIQ-87):** from the calendar's no-plan banner or the Overview's week strip, `calendar/upload/PlanUpload.jsx` (full screen, wireframe PlanUpload): 1 choose the file, start date (week 1 = the Monday-to-Sunday week of it; a file of dates uses its own) and goal race; 2 check what was read (`PlanCheck.jsx`: weeks, phases with session counts, sessions that need a look in amber with the guess and Edit session (`SessionEdit.jsx`), every session by week); 3 add (`PlanAdd.jsx`: the first week, past days skipped, clashes with races / workouts with "Keep my existing workouts on clash days", Add N sessions → `createPlan()` via `handleCreatePlan` in `AthleteSection`). The file is read in the browser and never uploaded or kept: `upload/planFiles.js` (CSV / semicolon / TSV, .xlsx and .docx by unzipping with fflate, PDF via `planPdf.js`, which lazy-loads PDF.js and rebuilds the table from the header row's word positions) → rows → `upload/planRead.js` (`readPlan()`: finds the header, phases, week targets, sessions; `parseStructure()`: the structure syntax → builder blocks (2-step repeats → hard_easy, 3-step → hard_harder_easy, ramps → ramp_up/down, others repeated flat), scored through `asWorkout()`; a ride without structure gets a steady guess from its title (amber), never an invented session; `placePlan()`: dates, past, clashes). A file not in the format gets the reason and the guide; no AI (CIQ-88, off). The first load moves this browser's old `ciq_user_workouts` and the old Mac `data/user-workouts.json` (read via `GET /api/legacy/user-workouts`, then renamed to `user-workouts.imported.json`) into the database, skipping duplicates. **Each day's readiness inputs** (`services/scheduleApi.js`, one `schedule_days` row per date, or localStorage `ciq_schedule` when local-only): `{ date, wake, bed, blocks, stress, injury, loggedAt, readiness, choice }`. All scoring is `dayScores()` (via `scoreDay(day, whoop)` for the Overview and the calendar strip) in `overview/readiness.js` (free time, external load, readiness, recommendation with a `kind`), shared by the Overview and the journal. Once today is logged, the Overview saves what it shows as `readiness` (`readinessSnapshot()`: score, partial, recovery, external, best window, `rec: { kind, label }`), again if it changes that day, but not while Whoop is still loading; un-logging clears it. **Readiness journal (CIQ-19):** Analytics → Journal (`analytics/ReadinessJournal.jsx`, logic in `analytics/journal.js`): the last 90 days from `loadDays()` + `loadRecoveryDays()` + the loaded rides. Each day pairs the saved snapshot (or, for days logged before snapshots, a recompute from the saved inputs, shown with ~) with what was done (`actualDay()`: rest < 20 min, hard = a measured ride at IF ≥ 0.84, long ≥ 2.5 h, easy = IF < 0.65 or under an hour without power, else endurance), `adherence()` followed / easier / harder by level (rest 0, easy 1, endurance 2, hard = long 3), and the next morning's Whoop recovery. `journalStats()` leaves today out; next-morning averages show from 5 days with a reading. `AthleteSection` loads today's day and saves it with `handleSaveToday(patch)`, which queues saves so quick edits can't overwrite each other; the calendar's today strip reads the same blocks. Whoop's wake time is saved with the day so the timeline can be redrawn later. The Overview's ‹ › arrows show earlier days as saved, read-only: only today is ever written. **The Overview (CIQ-76)** opens on the story, not the form: the navy story header (CIQ-82, `StoryHeader.jsx`, text from `story.js`: rules-written, no AI): day arrows, readiness ring, today's call as a headline (the pick, else the advice; 'Ride your plan' / 'Ease off … instead of' against today's planned workout) with Why? opening CIQ-21's reasons in place, then Yesterday (`yesterdayStory()`: the ride from our own numbers, TSS / IF / NP / avg HR, and Followed / Easier / Harder) and So today (`todayStory()`: the strongest reasons, form, the planned workout, the free window, a race within 2 weeks), then the thin day line (CIQ-84: commitments, free time and the picked ride in blue at the start of the best window, with Edit day / Plan my day →); `useRecap()` loads yesterday's data once (`recap.js`, the day before the day shown; today's live Whoop recovery fills in until it's saved) for the header and the coach's take. Then Today's choices (CIQ-79, reworked in CIQ-83, `todayOptions.js`): **Easier / Plan says / Push yourself**. Plan says is today's planned bike workout (not one a pick added), or **Coach's pick** (the advice, `trainingRec()`) when nothing is planned; Easier is a step down (no longer than the plan), Push yourself a step up: the plan made bigger (`planVariants.js` `biggerPlan()`: +1 set on the main intervals, or 30 min more steady) or a template one step harder. Each is a real builder workout scored by `plannedWorkout()`, drawn as a zone-coloured shape (`WorkoutShape.jsx`), with tomorrow's form (`stepLoad()` in `lib/pmc.js`; amber / red when it drops a lot) and where it takes the week (`weekStrip()`: Monday-to-today TSS against the week's planned TSS). Push yourself is blocked, with the reason and no button, when readiness is red (beyond an easy spin), a race is ≤ 2 days away, form is ≤ −30, the last 7 days are well above the usual week, or the window is too short. Beside the tiles (below on a phone) the navy **Coach's take** (`CoachTakePanel.jsx`, words from `coachTake.js`): one sentence, up to three reasons (yesterday's ride, the strongest input, tomorrow's form or the week), and **Use coach's version** when the coach's day is its own session (`todayOptions().coach`: the plan trimmed by `trimmedPlan()` when the advice is below it or it doesn't fit the window, else the advice's workout), otherwise which choice it agrees with; `coachCall()` is the coach's day, used by the story headline ('Trim your plan: …') and the calendar strip. Picks are saved as `easier / plan / pick / push / coach`; picks saved before CIQ-83 (`conservative / balanced / ambitious`) still read through `ROLE_LABEL`. **Do this** adds the workout to today's calendar (swapping out an earlier pick's) and saves the pick as `schedule_days.choice`; the journal and recap judge the day against the pick, or the advice when none (`dayTarget()`). The calendar's Today strip shows the same pick, else the coach's call, via `scoreDay()`. Last, **Where this leaves the plan** (CIQ-84, `WeekStrip.jsx`, `weekStrip.js`): Monday to Sunday around the day shown, each day's planned session (today: the pick), else what was ridden (`actualDay()`), done days ticked and tinted by kind, missed planned days marked, today in navy, the week's biggest planned session outlined in blue, done / planned TSS (also each choice's week line), one line on next week, and the next race as the screen's one pink chip (`nextRace()`); with no plan it reads This week. Below it, links to Analytics › Journal / Health / Load (`AnalyticsSection initialTab`), which took over the Recap card, Today's plan and the Internal Health / External Load detail (retired in CIQ-84). CIQ-21's Why this advice / What would change it (`adviceWhy.js`, opened from the header's Why?): the top 3 inputs (readiness, a limiting window, HRV / resting HR / sleep against the rider's saved last 7 days, short sleep, stress, injury, a full day) and the nearest readiness or window change that would change `trainingRec()`); the day's inputs (bedtime, schedule blocks, modifiers, Log) live in the Plan my day panel, opened from the headline, which closes after Log. The journal snapshot is saved by `DayOverview`, so it works with the panel closed. **Whoop days** (`services/recoveryApi.js`, `recovery_days` with `source = 'whoop'`, or localStorage `ciq_recovery` when local-only): when Whoop is connected, each Athlete page load runs `syncWhoopDays()`, which saves the last 180 days the first time and then from 3 days before the newest saved day (upsert on `(user_id, date, source)`; concurrent calls share one sync). A past day on the Overview reads its saved recovery with `loadRecoveryDay()`, so its readiness includes Internal Health; days with nothing saved stay external load only. Today still shows live Whoop data. **OAuth tokens (CIQ-14):** with `SUPABASE_URL` + `SUPABASE_SECRET_KEY` in `.env`, the server keeps Whoop and Strava tokens in `integration_tokens` (locked to the service key), shared with the nightly job; otherwise in the session files. Whoop rotates its refresh token on every refresh, so `freshAccessToken()` saves only if the row still has the token it refreshed from, adopts the other holder's token when it lost, and each module runs one refresh at a time. Connect buttons go through `services/oauthConnect.js` (`startConnect(provider)`), which sends the session so the server knows whose tokens they are. Each rider's session and in-flight refresh are kept apart (`riderState.cjs`). **Google Calendar (CIQ-20):** tokens in `integration_tokens` (provider `google`) like the others, but the nightly job skips it (it only runs providers in its `SYNC` map). `sections/athlete/useGoogleCalendar.js` checks the connection, picks up the OAuth redirect, and once today has loaded folds today's events into its schedule blocks with `mergeCalendarBlocks()` (`overview/calendarBlocks.js`), saved through `handleSaveToday(fn)` (a patch can be a function of the latest saved day). A calendar block has `source: 'google'` + `eventId`; it follows its event until the rider edits it (`edited: true`), and one the rider removes goes into `schedule_days.calendar.ignored` so it never comes back (`applyBlockEdits()`, called by Plan my day). Plan my day shows how many blocks came from the calendar with Refresh; the Settings card is `layout/GoogleCalendarCard.jsx`. Setup (a free Google Cloud OAuth client, Testing mode) is in `docs/deploy.md`. **The garage** (`services/garageApi.js`, `bikes` + `components` + `bike_fits` tables, or localStorage `ciq_garage` when local-only) is loaded by `EquipmentSection` into `{ bikes, components: { bikeId: [...] }, fits: { bikeId: [newest first] } }`; its handlers save first and resolve `true`/`false` so edit panels stay open on failure. The screen works in miles, the database in metres. Bikes and components are retired (`retired_on`), not deleted; retired bikes are listed under each group with Restore. **Component wear** = miles already on it at install + miles ridden on the bike since its install date (`componentWear()` in `garageData.js`); the install date is the bike's purchase date when "Installed upon purchase" is ticked (`components.installed_with_bike`), so it follows later purchase-date edits. **Rides linked to bikes (CIQ-22):** a bike's "Rides from Strava" picker (`equipment/GearLink.jsx`) sets `bikes.strava_gear_id` (one bike per gear; options show each gear's rides, miles and last ride from `gearRides()`, since Strava sends only the id); a linked bike's "ridden since" is the real distance of its saved rides from the install date, and indoor rides (`trainer` or virtual) are left out for tyres, brakes and rims (`outdoorOnly()`). An unlinked bike's "ridden since" is estimated from its odometer spread evenly over the days owned, shown with "~", and the edit panel says what's missing (install date, purchase date or odometer) instead of guessing. New bikes' default parts start as installed upon purchase. "Mark as replaced today" sets 0 at install and today's date. Each fit is its own row, so "+ New fit" keeps earlier fits as history; "Edit" changes the latest. **Fit reports (CIQ-64):** the latest fit can carry the fitter's PDF (`equipment/FitReport.jsx`, `services/fitReportsApi.js`): uploaded to the private Storage bucket `fit-reports` at `<user id>/<fit id>/<uuid>.pdf` (PDF only, 10 MB; Storage policies let a rider reach only their own folder), linked by `bike_fits.report_path / report_name`, opened through a 60-second signed URL; Replace uploads first and deletes the old file after; Remove clears the link, then the file. Signed-in only (local-only mode has no file storage). A new garage starts empty and can opt into `EXAMPLE_GARAGE`. Odometers are what the athlete enters. Everything else is component state. **Service reminders (CIQ-23):** `serviceReminders(garage)` (`equipment/serviceReminders.js`) lists parts at 80% of their limit (`near`) or past it (`due`) on active bikes, helmets by age (5 / 7 years); `components/ServiceReminders.jsx` shows them at the top of My Garage (Open scrolls to the bike) and on today's Overview below the week strip (`overview/GarageReminders.jsx`, which loads the garage itself; Open garage → `/equipment?bike=<id>`, which opens and scrolls to that bike). No email digest yet (CIQ-91). **Bike diagram (CIQ-54):** an open bike's Component wear starts with a line drawing (`equipment/BikeDiagram.jsx`) with a dot per component, coloured by wear; `diagramSpots()` (`bikeDiagram.js`) places parts by name (tyres, chain, cassette, brakes, bar tape, …), others stay in the list only; a dot opens that component. **Parts & builds (CIQ-54):** below the garage, `equipment/PartsAndBuilds.jsx` loads `services/partsApi.js` (`parts` + `bike_builds`, or localStorage `ciq_parts` when local-only) into `{ parts, builds }`. A part is owned or on the wishlist, with type, brand, price (USD for now), condition and note (`PartsInventory.jsx`, `PartForm.jsx`); a build (`BuildCard.jsx`) has a name, budget and ordered slots that start from `BUILD_TEMPLATES[bikeType]` (`partsData.js`), and each slot holds at most one part (`parts.build_id` + `build_slot`, unique per build). `buildCost()` adds owned and wishlist prices plus `PRICE_RANGE` (rough new-price ranges, shown as estimates) for empty slots and unpriced parts, and says Within / Could go over / Over budget against the range. Removing a build keeps its parts. No product images (licensing: CIQ-58). **Bike photos (CIQ-65):** each bike can have one photo of the rider's own (`services/bikePhotosApi.js`): shrunk in the browser to a JPEG with its longest side at most 1600 px (`lib/images.js`), uploaded to the private Storage bucket `bike-photos` under `<user id>/<bike id>/` (own folder only), pointed at by `bikes.photo_path`; the old file is deleted after a change. `EquipmentSection` signs links for an hour (`photoUrls()`); the card header shows a thumbnail and the open card `BikePhotoPanel.jsx` (Add / Change / Remove); `BikeThumb.jsx` draws a plain bike when there's no photo. Local-only mode has no storage, so it shows the placeholder only. No stock or brand images (CIQ-58). **Strava** (`StravaProvider`, `context/StravaContext.jsx`, `useStrava()` → `{ status, sync, connect, disconnect, runSync, canSave }`, inside `ProfileProvider`): picks up the OAuth redirect, and on each app load, when connected and signed in, `importStravaHistory()` (`services/stravaApi.js`) saves every activity since 2 days before the newest saved one (the last 2 years the first time) to `activities`, upserted on `(user_id, source, external_id)`, so re-syncs are safe. The Settings card (`layout/StravaCard.jsx`) shows the saved count with Sync now and Disconnect. **Rides (CIQ-66):** signed in, the calendar, Today strip and Analytics get rides from `loadRides()` (`services/ridesApi.js`): it first runs `syncLocalRides()` (`GET /api/activities/local` since 3 days before this browser's last sync, `ciq_rides_synced_<userId>`, or the last 2 years; upsert on `(user_id, source, external_id)`; concurrent calls share one sync), then reads `activities` in pages of 1000, turns rows back into rides with `rowToActivity()` (`lib/activityRows.js`), which rescores them at the current FTP with `rideLoad()`, and merges duplicates with `mergeActivities()`. If the API can't be reached, saved rides still show with status `'saved'` (a notice + Retry in `RidesStatus`). An uploaded .fit is saved to `activities` as soon as it's uploaded. A finished Strava import reloads the rides. Local-only mode still reads `/api/activities`. Rides deleted at the source stay saved. **Fitness / fatigue / form (CIQ-15):** `pmcSeries()` in `lib/pmc.js` is the one PMC formula (CTL 42-day, ATL 7-day EWA of daily TSS, TSB = CTL − ATL); a series starts at 0 on the first ride in the 2-year window and has one row per day through today, so values don't depend on the chart's range. The nightly job stores every rider's series in `daily_metrics` (`pmcFromRows()`: rows → rides at the profile's FTP → merged → series, the same path as the app). Analytics' Load tab draws the stored series at once (`loadDailyMetrics()`, carried to today with `extendTo()`), then recomputes from the loaded rides and saves the days that changed (`saveDailyMetrics()`), so an FTP change or new ride updates the table before the next nightly run.

## Database (Supabase)

- Project `cadenceiq`, ref `bmjccelvqgzfkkudlyxq`, org "CadenceIQ", region us-east-1. Claude can reach it through the Supabase MCP tools (`apply_migration`, `execute_sql`, `list_tables`, `get_advisors`).
- **Schema lives in `supabase/migrations/*.sql`** — the repo is the source of truth. To change the schema: add a new timestamped migration file (never edit one that's been applied), apply the same SQL with `apply_migration`, then run `get_advisors` (security + performance) and fix anything it flags in a further migration.
- Tables (v1): `profiles` (1 per user, auto-created at sign-up; `setup_done_at` = when the first-sign-in setup was finished or skipped; `race_categories` jsonb `{ road: '1', cx: '2' }` and `usac_license` (digits), entered by hand), `seasons`, `races` (also the calendar's "event" items), `workouts` (planned calendar items: bike / gym / plan, structure in `jsonb`; `plan_id` + `key_session` for sessions from a training plan), `training_plans` (CIQ-85: name, start_date, weeks_count, goal_race_id → races, source_file, phases / weeks jsonb, active (one per rider, partial unique index), removed_on; RPCs `create_training_plan(plan, sessions)` and `remove_training_plan(target, from_date)`, security invoker so RLS applies), `schedule_days` (wake/bed, blocks, modifiers, logged_at per date; `readiness` jsonb = what the Overview showed once logged, for the journal; `choice` jsonb = the option picked on the Overview; `calendar` jsonb = Google Calendar sync state `{ ignored, syncedAt }`), `bikes` (`photo_path` = the bike's photo in the `bike-photos` bucket, CIQ-65), `components`, `bike_fits` (one row per fit: date, fitter, weight, measurements jsonb), `parts` (CIQ-54: owned / wishlist, price, `build_id` + `build_slot`, FK to `bike_builds` `on delete set null (build_id)`), `bike_builds` (name, bike_type, budget, slots text[]), date, fitter, weight, measurements jsonb; `report_path` / `report_name` = the fitter's PDF in the private Storage bucket `fit-reports`, CIQ-64), `activities` (completed rides from any source; `unique (user_id, source, external_id)` makes syncs idempotent; `gear_external_id` = the source's bike id (Strava gear), matched to `bikes.strava_gear_id` for wear (CIQ-22); `trainer` = an indoor ride; filled by the Strava import and, for Zwift / Whoop / uploads, by `syncLocalRides()`; older `garmin` rows from the retired direct login stay and merge with their Strava copies; `strain` = Whoop strain), `recovery_days` (per date per source; Whoop days filled by the app since CIQ-13 and the nightly job), `integration_tokens` (Whoop / Strava / Google OAuth tokens per user; RLS on with **no policies** and no grants to `anon` / `authenticated`, so only the service key reaches it; the advisor's "RLS enabled, no policy" note on it is intended), `app_admins` (CIQ-28: who can manage testers; riders read only their own row, only the service key writes), `sync_runs` (one row per provider per job run: status, since, saved, short error; riders can read their own), `daily_metrics` (one row per rider per day: tss, ctl, atl, tsb to 2 decimals, the FTP used; written by the nightly job and the app).
- Rules: every row has `user_id`; **RLS on every table**, policies are "own rows only" (`(select auth.uid()) = user_id`). Children reference parents by `(id, user_id)` so a row can't point at another user's data. Units are metric (m, kg, s) — convert for display per `profiles.units`. Derived values (wear status, bike mileage, zones) are computed, not stored; the exception is daily CTL/ATL/TSB (`daily_metrics`), stored so Analytics loads at once, always produced by `lib/pmc.js`.
- **Sign-in (CIQ-46):** Supabase Auth, passwordless email link (`signInWithOtp`, `shouldCreateUser: false`). **Testers (CIQ-28):** the owner invites riders from Settings → Beta testers (`layout/TestersCard.jsx`, `services/testersApi.js`, `server/admin.cjs`): an invite email from Supabase or a link to send yourself, up to `MAX_TESTERS` (10); Remove bans the account (reversible, data kept) and deletes its `integration_tokens`. `supabase/tests/rls_own_rows.sql` checks, as a stranger, that no table can be read, changed or written across riders; run it after schema changes (setup in `docs/deploy.md`). `AuthProvider` (`context/AuthContext.jsx`, `useAuth()` → `{ enabled, loading, session, user, signOut }`) wraps the app; `AuthGate` shows `SignInScreen` until there's a session. No Supabase keys → `enabled: false` and the app runs local-only with no sign-in. Accounts are created in the Supabase dashboard (public sign-up is off); the profile row is created by trigger. Data code should read `user.id` from `useAuth()`.
- Keys: the frontend uses only the **publishable** key, from `.env.local` (gitignored). The **secret** key (`SUPABASE_SECRET_KEY`) is server-only: the API's `.env` and the GitHub Actions secret, never a `VITE_` variable, the frontend or the repo.

## File map

```
src/
  App.jsx                     AuthProvider → AuthGate → ProfileProvider → routes: / → /athlete, /athlete, /equipment, /social; /analytics → /athlete
  main.jsx                    React root
  components/
    Avatar.jsx                initials or photo; photos are cropped and shrunk to 160px before saving
    RaceCategoryBadges.jsx    'Cat 1 Road' badges under the name on the Athlete page
    Logo.jsx                  CadenceIQ wordmark (nav + sign-in)
    ServiceReminders.jsx      parts near / past their wear limit with Open (My Garage and the Overview)
    RidesStatus.jsx           'Loading rides…' / 'Showing saved rides' / 'Couldn't load rides' + Retry, used by the calendar and Analytics
    auth/AuthGate.jsx         sign-in wall; auth/SignInScreen.jsx (email link form)
    layout/AppShell.jsx       TopNav + <Outlet>
    layout/TopNav.jsx         nav (Athlete / Social / My Garage), settings modal (Whoop and Strava cards; Garmin via Strava; Oura not available yet); opens ProfileModal
    layout/ProfileModal.jsx   Profile drawer: name, location, avatar, units, timezone, FTP, weight, zones; OPEN_PROFILE event
    layout/RacingFields.jsx   Profile drawer's Racing section: USA Cycling license # and categories (CIQ-63)
    layout/FtpBanner.jsx      'Add your FTP' strip under the nav while FTP is empty
    profile/ProfileSetup.jsx  first-sign-in setup (CIQ-61)
    layout/GoogleCalendarCard.jsx  Settings card: Google Calendar connect / disconnect (read only)
    layout/StravaCard.jsx     Settings card: connect, saved-ride count, Sync now, disconnect
    layout/TestersCard.jsx    Settings card for the owner only: beta testers, invite by email / link, remove / restore (CIQ-28)
    layout/WhoopCard.jsx      Settings card: real Whoop status (connected as / not connected / not set up / server unreachable), connect, disconnect
  context/AuthContext.jsx     Supabase session; useAuth()
  context/ProfileContext.jsx  profile; useProfile()
  context/StravaContext.jsx   Strava status + history import (auto on load); useStrava()
  hooks/useBikeRegEvents.js   fetch BikeReg events for a region while enabled
  lib/                        pure helpers, no React
    dates.js                  toIsoDate(d), todayIso() — local 'YYYY-MM-DD'
    images.js                 scaledSize(), shrinkPhoto(): photos shrunk to a JPEG in the browser before upload (bike photos)
    raceCategories.js         DISCIPLINES, cleanCategories(), categoryBadges(), cleanLicense()
    units.js                  weight in lb / kg for the profile's units, browserTimezone(), timezoneOptions()
    powerZones.js             computeZones(ftp) → 7 Coggan zones (colors = --zone-*)
    colors.js                 tint(color, percent) for see-through versions of any color
    races.js                  RACE_EVENT_TYPES, RACE_PRIORITIES, nextRace(races, day) (the Overview's week strip and story + the calendar's Today strip)
    tss.js                    the one TSS / IF formula: rideLoad(), plannedTss(), isHardRide(), formatTss(); also used by server/
    activityRows.js           activityRow() / stravaActivityRow(): API activity → activities row; rowToActivity(): row → ride scored at the current FTP
    mergeActivities.js        one ride recorded by several sources → one activity (TSS counted once); used by the app and the API
    planFormat.js             the plan file format (CIQ-86): PLAN_COLUMNS, PLAN_ZONES, STRUCTURE_RULES, EXAMPLE_ROWS, AI_PROMPT, csvRow()
    pmc.js                    the one CTL / ATL / TSB formula: stepLoad() (one day), pmcSeries(), pmcFromRows(), extendTo(), addDays(); used by Analytics, the nightly job and today's options
  services/                   all fetch() calls live here
    supabase.js               shared Supabase client (null when env keys are missing)
    profileApi.js             loadProfile / saveProfile (profiles row, or localStorage when local-only)
    seasonApi.js              season dates + races: load, save dates, add/update/remove race (moves pre-CIQ-8 calendar events into races once)
    workoutsApi.js            planned workouts: load (one-time import of old browser + Mac file workouts), add/update/remove; workoutRow() / fromRow() (planId, keySession)
    plansApi.js               training plans: loadActivePlan, createPlan (plan + sessions in one RPC), removePlan (future sessions + retire)
    garageApi.js              bikes, components, bike fits: load, add/update/retire, save fit (miles ↔ metres)
    partsApi.js               parts inventory + bike builds (CIQ-54): load, add / update / remove
    bikePhotosApi.js          bike photos (CIQ-65): attachPhoto (shrink + upload + point the bike at it), removePhoto, photoUrls (signed links)
    fitReportsApi.js          a fit's PDF report in Storage: attachReport, removeReport, reportUrl (signed), reportFileError
    scheduleApi.js            each day's wake/bed, schedule blocks, modifiers, logged time, readiness snapshot: loadDay / loadDays / saveDay (upsert by date)
    activitiesApi.js          /api/activities (local-only mode), .fit upload
    ridesApi.js               rides for the screens: syncLocalRides (API machine → activities), loadRides (read, rescore, merge), saveRides
    dailyMetricsApi.js        stored fitness / fatigue / form: loadDailyMetrics, saveDailyMetrics (changed days only)
    whoopApi.js               Whoop status/connect/recovery/disconnect; a disconnect fires WHOOP_DISCONNECTED so the Athlete page and Settings agree
    stravaApi.js              Strava status/connect/disconnect; importStravaHistory → activities table
    recoveryApi.js            Whoop days → recovery_days: syncWhoopDays (180-day backfill, then incremental), loadRecoveryDay, loadRecoveryDays
    apiFetch.js               fetch() for /api with the rider's Supabase session (Bearer); every API call goes through it
    googleCalendarApi.js      Google Calendar status/connect/disconnect, fetchDayEvents(date) (the browser's local day)
    oauthConnect.js           startConnect('whoop' | 'strava' | 'google'): asks the server for the login link with the session, then goes there
    bikeregApi.js             BikeReg search, regions, result filtering
    testersApi.js             isAdmin (app_admins), loadTesters / inviteTester / removeTester / restoreTester (/api/admin)
  styles/tokens.css           CSS custom properties (source of truth for design tokens)
  styles/global.css           Tailwind layers + .card .btn-primary .btn-ghost .tab-pill .data-value .section-title .border-thin
  sections/
    athlete/
      AthleteSection.jsx      page shell: header, sub-tabs (Overview / Training & Racing Calendar / Analytics), season + Whoop + activity state
      useGoogleCalendar.js    Google Calendar connection + today's events → schedule blocks (CIQ-20)
      ActivityDetailModal.jsx
      overview/               "Overview" tab — daily readiness
        OverviewTab.jsx       day arrows (past days view-only), loads past days, loading/error states
        DayOverview.jsx       one day as a story: scores (scoreDay), journal snapshot save, then StoryHeader, Today's choices (Do this / Undo), then its children (the week strip); opens PlanMyDay (portal on <body>)
        StoryHeader.jsx       navy story header (CIQ-82): day arrows, readiness ring, today's call, Why?, Yesterday / So today panels, then the thin day line (CIQ-84) with Plan my day / Edit day / View day
        story.js              yesterdayStory(), todayStory(): the header's rules-written sentences
        DayNav.jsx            ‹ day › arrows (in the header, or on the page while a day loads)
        useRecap.js           loads the saved days + Whoop days recap() needs; shared by the header and the coach's take
        recap.js              recap(): yesterday's rides, advice, adherence, morning recovery; weekStart(), formLabel()
        GarageReminders.jsx   today's service reminders from the garage (CIQ-23)
        WeekStrip.jsx         Where this leaves the plan (CIQ-84): 7 day cells, done / planned TSS, pink race chip, next week, Open calendar
        weekStrip.js          weekStrip(): the week's days (session, done, missed, key), TSS, next-week line, next race
        todayPlan.js          plannedWorkout() (minutes, TSS, zones, kind on the journal's scale), minutesText()
        TodayOptions.jsx      Today's choices card (CIQ-79/83): Easier / Plan says / Push yourself tiles (shape, time, TSS, zones, why, tomorrow's form, week, Do this) + the Coach's take (past day: advice + pick saved with it)
        CoachTakePanel.jsx    navy Coach's take: sentence, reasons, Use coach's version
        WorkoutShape.jsx      a workout's blocks as zone-coloured bars
        coachTake.js          coachTake(): the coach's sentence and reasons
        planVariants.js       biggerPlan() / trimmedPlan(): today's planned workout with a set more, or trimmed / cut to the window
        adviceWhy.js          adviceFactors() (top inputs behind the advice), adviceChanges() (what would change it), recoveryBaseline() (7-day HRV / RHR / sleep)
        todayOptions.js       todayOptions() (the three choices + the coach's version, caps, projected form, week), coachCall(), ROLE_LABEL, loadContext() (yesterday's CTL/ATL, last 7 days' TSS)
        PlanMyDay.jsx         the day's inputs: bedtime, schedule blocks, modifiers, Log (drawer on desktop, full screen on a phone); saves via save(patch)
        ScheduleBlocks.jsx    step 2: preset chips, calendar plan items, schedule blocks add/edit/remove
        MiniTimeline.jsx      day timeline bar (wake → bed, blocks, free gaps, the picked ride; thin below 30px)
        TimeInput.jsx, ModifierRow.jsx
        readiness.js          dayScores() (all readiness math), readinessSnapshot(), trainingRec(), colors, internalHealth() (live Whoop values or null)
        dayTime.js            decimal-hour time math, gapsFromBlocks()
        calendarBlocks.js     Google Calendar events → schedule blocks: eventBlock(), mergeCalendarBlocks(), applyBlockEdits(), localDayRange()
      calendar/               "Training & Racing Calendar" tab
        WeeklyCalendar.jsx    container: merges workouts + races into each day, month header, modals; saves go to AthleteSection's handlers
        MonthView.jsx         continuous-scroll month grid, context menu, copy/paste, Plan tags on plan sessions
        PlanBar.jsx           the active training plan above the calendar: phase, week n of N, TSS vs target, next key session, Remove plan
        PlanFileGuide.jsx     How to make a plan file (CIQ-86): steps, Copy prompt, columns, structure, example, template download
        upload/               Upload my plan (CIQ-87): PlanUpload.jsx (3 steps), PlanCheck.jsx, SessionEdit.jsx, PlanAdd.jsx; planFiles.js (file → rows, in the browser), planPdf.js (PDF.js, lazy), planRead.js (rows → plan, structure → blocks, guesses, placement)
        planProgress.js       planProgress() (week, phase, TSS done vs target, next key session), sessionTss()
        TodayRecommendation.jsx  yesterday/today strip (today = the Overview's pick or balanced option)
        FitUpload.jsx         "↑ Upload .fit" button on the month header
        DayAddModal.jsx       add/edit items on a day; routes to the forms below
        forms/GymForm.jsx, forms/PlanForm.jsx, forms/EventForm.jsx (manual or BikeReg)
        workout-builder/WorkoutBuilder.jsx  interval-block workout editor; DurInput.jsx; workoutMath.js (blockShape / blockMinutes / workoutSegments / zoneName, shared with todayPlan.js); WorkoutExport.jsx + zwo.js / fitWorkout.js: Ride it in Zwift (.zwo download, CIQ-24) or on a Garmin (.fit workout, CIQ-25: % FTP ±5, repeats as FIT repeat steps; copied to the Edge's Garmin/NewFiles until the Garmin API, CIQ-27)
        SportIcon.jsx
        calendarData.js       TODAY, TRAINING_PLAN, MONTHS_RANGE (±12 months of today), month/day names, item colors
      season/
        SeasonArc.jsx         season progress bar with race markers
        SeasonViewModal.jsx   season dates + My Races (priority badge cycles A/B/C) / Find Races (BikeReg); also opened by "Set up season"
    analytics/
      AnalyticsSection.jsx    Load (CTL/ATL/TSB PMC), Performance, Health (Whoop history), Journal; embedded in the Athlete tab
      TrainingAdaptation.jsx
      ReadinessJournal.jsx    Journal tab: 90 days of readiness + advice vs what was done, adherence and next-morning stats
      journal.js              actualDay(), adherence(), dayTarget() (pick or advice), buildJournal(), journalStats()
    equipment/
      EquipmentSection.jsx    My Garage page: loads the garage, save handlers, bike groups, retired list, empty state
      BikeCard.jsx            one bike: header, name/odometer/purchase date, groupset/wheelset, components, fit
      ComponentRow.jsx        wear bar + edit panel (miles at install, limit, install date / upon purchase, replaced today, retire)
      serviceReminders.js     serviceReminders(): parts near / past their limit (CIQ-23), reminderDetail()
      BikeDiagram.jsx         line drawing with a wear-coloured dot per component (bikeDiagram.js: diagramSpots())
      PartsAndBuilds.jsx      Parts & builds (CIQ-54): loads parts + builds, save handlers; PartsInventory.jsx, PartForm.jsx, BuildCard.jsx; partsData.js (types, templates, price ranges, buildCost())
      BikeThumb.jsx, BikePhotoPanel.jsx  a bike's photo or placeholder; Add / Change / Remove photo (CIQ-65)
      GearLink.jsx            Rides from Strava: link a bike to its Strava gear (CIQ-22)
      BikeFitPanel.jsx        latest fit, edit / new fit, earlier fits
      FitReport.jsx           the fit's PDF report: open, Replace, Remove, or Attach (CIQ-64)
      AddBikeModal.jsx, LocalBikeShops.jsx, DIYMaintenance.jsx
      garageData.js           types, groupsets, default components per type, componentWear(), gearRides(), outdoorOnly(), wear status, refit rule, example garage
    social/SocialSection.jsx        sample activity feed
server/                          Express server (see Architecture); server/jobs/sync.cjs is the nightly sync
api/index.js                     Vercel function entry: exports the Express app (every file in api/ becomes a function, so server code lives in server/)
vercel.json                      Vercel build (Vite → dist/), /api + /auth → the function, everything else → index.html
docs/plan-format.md              the plan file format; docs/plan-examples/ = example plan files (read by the upload's tests)
public/cadenceiq-plan-template.csv  the downloadable plan template (= planFormat EXAMPLE_ROWS; a test keeps them equal)
docs/deploy.md                   hosting on Vercel: env vars, callback URLs, Supabase Auth URLs, hosted limits
.github/workflows/nightly-sync.yml  runs the sync daily; needs the repo secrets listed at its top
.github/workflows/ci.yml            lint, tests and build on every pull request and push to main (no secrets)
*.test.js                     Vitest tests, next to the module they cover (src/lib incl. planFormat, overview/readiness + dayTime + recap + todayPlan + todayOptions + coachTake + weekStrip + adviceWhy + calendarBlocks + story, analytics/journal, calendar/planProgress + workout-builder/zwo + fitWorkout + upload/planRead + planFiles (reads docs/plan-examples in every format), equipment/garageData + partsData + bikeDiagram + serviceReminders, services/profileApi + partsApi, server/admin)
supabase/migrations/          database schema as SQL migrations (see Database)
supabase/tests/rls_own_rows.sql  row-level security check as a stranger (rolls back; ends 'RLS OK' or 'RLS FAILED')
```

## Where to change things

| Task | Start here |
|---|---|
| TSS / intensity factor (rides and planned workouts) | `lib/tss.js` (app and API) |
| Which activities count as the same ride | `lib/mergeActivities.js` |
| Where the screens get rides | `services/ridesApi.js`, `lib/activityRows.js` |
| Nightly sync / token storage | `server/jobs/sync.cjs`, `server/tokenStore.cjs`, `.github/workflows/nightly-sync.yml` |
| Strava connect / import | `server/strava.cjs` (fetch + mapping), `services/stravaApi.js` (save to `activities`), `context/StravaContext.jsx` |
| Readiness score / training recommendation | `sections/athlete/overview/readiness.js` (`dayScores`) |
| What the Overview shows and in what order | `overview/DayOverview.jsx` (cards), `overview/OverviewTab.jsx` (day arrows, loading) |
| Yesterday's recap / the week strip | `overview/recap.js`, `overview/weekStrip.js` |
| Today's choices (steps, caps, workouts) and the coach's version | `overview/todayOptions.js`, `overview/planVariants.js`, `overview/coachTake.js` |
| Why the advice / what would change it | `overview/adviceWhy.js` |
| The Overview's story sentences (yesterday, so today, headline) | `overview/story.js`, `overview/StoryHeader.jsx` |
| Readiness journal (advice vs what was done) | `sections/analytics/journal.js`, `ReadinessJournal.jsx` |
| Google Calendar → schedule blocks | `server/google.cjs`, `overview/calendarBlocks.js`, `useGoogleCalendar.js` |
| Daily schedule blocks / free-time math | `overview/dayTime.js`, `overview/ScheduleBlocks.jsx`, `overview/PlanMyDay.jsx` |
| Saving a day's schedule / modifiers | `services/scheduleApi.js`, `handleSaveToday` in `AthleteSection.jsx` |
| Calendar grid rendering | `calendar/MonthView.jsx` |
| What happens when you add something to a day | `calendar/DayAddModal.jsx` → `calendar/forms/*` |
| Structured workout editor | `calendar/workout-builder/` |
| Workout export (Zwift .zwo, Garmin .fit) | `workout-builder/zwo.js`, `workout-builder/fitWorkout.js`, `WorkoutExport.jsx` |
| Workout persistence | `services/workoutsApi.js`, workout handlers in `AthleteSection.jsx` |
| The plan file format, guide and AI prompt | `lib/planFormat.js` (then regenerate `public/cadenceiq-plan-template.csv`), `docs/plan-format.md`, `calendar/PlanFileGuide.jsx` |
| Uploading a plan (reading files, structure → blocks, guesses, clashes) | `calendar/upload/planRead.js`, `planFiles.js`, `planPdf.js`, `PlanUpload.jsx` |
| Training plans (tables, progress, remove) | `services/plansApi.js`, `calendar/planProgress.js`, `calendar/PlanBar.jsx`, `handleRemovePlan` in `AthleteSection.jsx` |
| Races / season | `services/seasonApi.js`, `season/`, `seasonData` + race handlers in `AthleteSection.jsx` |
| BikeReg search | `services/bikeregApi.js`, `hooks/useBikeRegEvents.js` |
| Parts inventory, bike builds, build cost | `services/partsApi.js`, `equipment/partsData.js`, `PartsAndBuilds.jsx` |
| Garage: bikes, components, fits | `services/garageApi.js`, `equipment/garageData.js` (defaults, wear rules), handlers in `EquipmentSection.jsx` |
| Charts (PMC, power, HRV) | `sections/analytics/AnalyticsSection.jsx` |
| CTL / ATL / TSB formula | `lib/pmc.js` (app and nightly job; stored in `daily_metrics`) |
| FTP / zones / profile | `context/ProfileContext.jsx`, `services/profileApi.js`, `lib/powerZones.js`, `TopNav.jsx` modals |
| Beta testers: invite, remove, who's admin | `server/admin.cjs`, `services/testersApi.js`, `layout/TestersCard.jsx`, `app_admins` |
| New API endpoint | `server/server.cjs` + a function in `src/services/` |

## Conventions

- **One component per file**, default-exported, file named after the component. Helpers and constants use named exports.
- **Feature folders.** Code used by one tab lives in that tab's folder. Shared pure logic goes in `src/lib/`, network calls in `src/services/`, reusable hooks in `src/hooks/`. Sample/static data goes in a `*Data.js` or logic module, not inside components.
- **Never leave a screen silently empty.** A fetch that is still running shows a loading state and a failed one shows what failed with a Retry (rides: `RidesStatus`; Whoop: the Internal Health states), so an empty calendar never reads as "no rides".
- **Never show sample numbers as if they were the athlete's.** When a source isn't connected, failed to load, or has no value yet, show that state ("Connect Whoop…", "Couldn't load… Retry", "—") instead of a placeholder value. Anything computed from missing inputs says so (e.g. readiness labeled "External load only"). If sample data must stay on a screen for now, give it a visible "Demo data" badge.
- **Keep files under ~500 lines.** If a component grows past that, extract subcomponents into sibling files.
- **Training load only comes from `lib/tss.js`** (TSS = hours × IF² × 100, IF = normalized power / FTP, scored with the athlete's FTP, never a device's). Rides without power get a duration estimate with `tss_estimated: true`; show it with `formatTss()` so it reads "~52". The API loads the module with `loadTss()` from `server/utils.cjs`.
- **Dates** are local-time `'YYYY-MM-DD'` strings. Use `toIsoDate()` / `todayIso()` from `lib/dates.js`; never `toISOString()` for calendar dates (it converts to UTC and can shift the day).
- **API calls** use `apiFetch()` (`services/apiFetch.js`) with relative URLs (`/api/...`): it adds the session the hosted server requires, and relative URLs go through the Vite proxy locally — never hardcode `localhost:3001` or call `fetch('/api…')` directly.
- **No PropTypes / TypeScript.** Props are documented by destructuring in the signature; don't destructure props a component doesn't use, and don't pass props a child ignores.
- **No dead code.** Delete unused components rather than keeping them "for reference" — git has history. Lint enforces unused vars/imports.
- Node files in `server/` are CommonJS (`.cjs`); `src/` is ESM.

## Design system

**All colors live in `src/styles/tokens.css`** (approved palette, CIQ-52; swatches: https://claude.ai/artifact/Y8WPqjUZENc7n6hLo7XneZ). No hex or `rgba()` literals anywhere else; Tailwind's color names point at the same tokens.

| Group | Tokens | Use |
|---|---|---|
| Platform | `--color-navy` `#0A1628` | App chrome: nav, tab bars, dark readiness panel, active pills |
| | `--color-bg` `#EEF1F5` / `--color-surface` (white) | Page / cards |
| | `--color-text` `#18212C`, `--color-icon` `#3B4552`, `--color-text-muted` `#5A6573`, `--color-faint` `#9AA5B1`, `--color-line` | Dark greys: body text, icons, labels, placeholders, dividers |
| | `--color-blue` `#3D8BFF` / `--color-blue-text` `#1F63D6` | **Action**: buttons, links, selection, focus, chart series |
| | `--color-pink` `#FF2D78` / `--color-pink-text` | **Highlight**: logo, today, races, season arc. One per screen. |
| Status | `--color-good` / `--color-medium` / `--color-bad` (+ `-text`, `--color-bad-deep`) | **Meaning only**: scores, compliance, wear, trend arrows. Never buttons or decoration. |
| Zones | `--zone-1` … `--zone-7` | Grey Z1, blue Z2, green Z3, yellow Z4, reds above threshold |

- **Two shades per meaning color.** The bright fill is for dots, bars, rings and anything on navy; the `-text` shade is for words on white or light grey (the fills fail contrast there, yellow most of all).
- **Tints:** `rgb(var(--rgb-good) / 0.1)` (channels `--rgb-ink`, `--rgb-navy`, `--rgb-white`, `--rgb-blue`, `--rgb-pink`, `--rgb-good`, `--rgb-medium`, `--rgb-bad`, `--rgb-icon`, `--rgb-faint`). For a color held in a variable, `tint(color, percent)` from `lib/colors.js`; never append hex alpha digits to a color.
- **Score colors:** `scoreColor(score)` in `overview/readiness.js` → `{ fill, text, bg }`, Whoop's bands (green 67+, yellow 34–66, red ≤33) for every 0–100 score. Training advice keeps its own cut-offs.
- **Categories** (calendar items, schedule blocks, bike types) use blue and greys, not status colors: bike = blue, gym = dark grey, plan/travel = light grey, race = pink.
- Fonts: `--font-ui` DM Sans for prose and labels, `--font-data` DM Mono for every number (`.data-value`). Loaded from Google Fonts in `index.html`.
- Numbers get `.data-value`; small uppercase labels get `.section-title`; surfaces get `.card`; `.btn-primary` is the blue button.
- Borders: Tailwind's `border` is 1px — use `style={{ border: 'var(--border)' }}` or `.border-thin`.
- `global.css` must `@import` `tokens.css` before anything else — an `@import` after other rules is silently ignored (that kept every token unset until CIQ-47).

## Known gaps & quirks

- The calendar renders 12 months back and 12 ahead of today (`calendarData.monthsAround`), computed once at load; it does not roll over if the tab stays open past midnight.
- `TRAINING_PLAN` in `calendarData.js` is empty (an older idea); plans now live in `training_plans` (CIQ-85) and their sessions in `workouts`.
- `/analytics` redirects to `/athlete`; Analytics is rendered as a tab inside the Athlete page.
- Largest remaining files, candidates for the next split: `SocialSection.jsx` (~530), `AnalyticsSection.jsx` (~505), `WorkoutBuilder.jsx` (~500).
- Vite 4 / Tailwind 3 were originally pinned for Node 16. The project builds on Node 22; upgrade deliberately, not incidentally. Vitest is held at 0.34 because later versions need Vite 5; upgrade it together with Vite.
- Supabase schema v1 and sign-in are live. Profile, season, races, planned workouts, daily schedules, the garage and rides from every source are stored there.
- Zwift, Whoop and uploaded rides reach `activities` only while the API runs on the athlete's machine and the app is open; an old Zwift file added later than 3 days after the last sync isn't picked up (clear `ciq_rides_synced_<userId>` to re-sync 2 years). Strava allows 100 requests / 15 min and 1,000 a day; a 2-year import is a few requests (200 activities each).
- Analytics' Health charts still read Whoop live (`/api/whoop/history`), not `recovery_days`.
- The nightly job only runs for riders whose tokens are in the database, i.e. who connected while the server had `SUPABASE_SECRET_KEY`. Tokens in the old session files are not moved: reconnect once. The server picks the rider per request from the session (CIQ-17); a request without one uses the single row per provider (local only).
- GitHub disables scheduled workflows in public repos after 60 days without repository activity; re-enable it on the Actions tab. Actions logs are public, so the job prints only `whoop: ok` / `strava: failed: <short reason>`.
- "Today" is fixed when the Athlete page loads; if the tab stays open past midnight, edits still go to the day shown.
- "Skip" on the calendar only applies to `TRAINING_PLAN` sessions, which is empty, so it does nothing today; the `workouts.skipped` column is unused until plans exist.

## Roadmap

Done: readiness overview with Whoop, training & racing calendar with workout builder / gym / events / plans, season + BikeReg race search, PMC (CTL/ATL/TSB) load chart, performance and health analytics, garage (bikes, component wear, bike fit), social feed mock.

Next candidates:
- Workout library / reusable templates; plan builder with periodization
- Service reminders when components hit wear limits
- Power gains: FTP tests tied to equipment changes
- Export (PDF training summary), calendar sync to Garmin/TrainerRoad/Wahoo
