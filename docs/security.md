# Security and data governance (CIQ-103)

The standard for how CadenceIQ handles accounts, secrets and riders' data. It applies to every
change, by the owner or by Claude. This repo is **public**: nothing in it may be a secret, a
rider's data or a personal detail, and that includes this file. Names of secrets are fine;
values never are.

**When to read it:** before a change that touches sign-in, secrets, a new table or bucket, a new
outside service, logging, or anything that shows one rider's data to someone else.
**When to update it:** in the same pull request as that change.

## 1. Principles

1. **Least privilege.** Every key, role, scope and allow-list gets the smallest access that
   works: read-only scopes, production-only secrets, exact redirect addresses (no wildcards on
   shared hosts), row-level security on every table.
2. **Secrets stay where they're used.** In Vercel, GitHub Actions secrets or a local `.env`
   (gitignored), never in the repo, a `VITE_` variable, a log, a screenshot, an issue or a chat.
   Claude never asks for a secret's value; the owner pastes them into the service directly.
3. **Collect only what a feature uses, keep it only as long as the privacy policy says,** and
   let riders download and delete it (Settings → Your data).
4. **Every rider sees only their own data.** Shared views (social, coach, admin) are designed
   for that explicitly and checked with `supabase/tests/rls_own_rows.sql`.
5. **The privacy policy is the contract.** A change to what's stored, who can see it or which
   service holds it updates `src/sections/legal/legalText.js` in the same PR (bump
   `POLICY_VERSION` when riders must agree again).
6. **Configuration outside the repo is recorded** in the change log (section 8), so the state
   of DNS, auth, OAuth apps and env vars is never only in someone's memory.
7. **Spending and new permissions need the owner's yes** (e.g. the AI coach, CIQ-75; buying a
   domain; a new outside service).

## 2. Accounts and access

Whoever controls these accounts controls CadenceIQ. The owner keeps the status column true.

| Account | What it controls | 2FA | Notes |
|---|---|---|---|
| Email account used for the logins below | password resets for everything else | [ ] | the master key: protect it first |
| GitHub (`njolsen`) | code, Actions secrets, the nightly sync; the Resend sign-in | [x] | confirmed by the owner 2026-12-21 |
| Vercel (team CadenceIQ) | hosting, env vars, domains, routing rules | [x] | one member (the owner), checked 2026-12-12 (CIQ-106) |
| Supabase (org CadenceIQ) | database, auth, file storage, the secret key | [ ] | |
| Cloudflare | the domain, DNS, Turnstile | [x] | security key + authenticator app; backup codes in Apple Passwords |
| Resend | sends email as the domain (auth email through Supabase SMTP, CIQ-111) | via GitHub | signed in with GitHub, so GitHub's 2FA protects it; no other team members |
| Strava (API app owner) | Strava API app, callback domain | [ ] | |
| Garmin Connect Developer Program | Garmin app, client secret, push endpoints (CIQ-27/39) | [ ] | |
| Whoop developer dashboard | Whoop API app, redirect URIs | n/a | no 2FA offered: unique password, protected email |
| Oura developer portal | Oura API app, redirect URI (CIQ-170, when set up) | [ ] | |
| Wahoo developer portal | Wahoo Cloud API app, redirect URI, webhook URL + token (CIQ-149, when set up) | [ ] | |
| Google Cloud | Google Calendar OAuth client (project CadenceIQ, set up 2026-12-23, CIQ-109) | [ ] | |
| Anthropic Console | the coach's API key (only once CIQ-75 is approved) | [ ] | spending limit set there too |

- **Passwords:** unique per account, generated and stored in a password manager, with each
  account's 2FA backup codes.
- **Admins in the app** are rows in `app_admins`, added only in Supabase's SQL editor. Their cards (testers, sign-up, sync health, Garmin push
  addresses, AI spend, feedback) sit in Settings → Admin, which is drawn only for them (CIQ-190);
  the admin routes answer anyone else 403 and RLS hides the rows, so hiding the section is
  tidiness, not the protection.
- **Access review, every quarter:** who is in the Vercel team, Supabase org and GitHub repo;
  who is in `app_admins`; which testers are active (Settings → Admin → Beta testers).

## 3. Secrets inventory

Names and places only. "Rotate" = make a new value, put it everywhere listed, redeploy, then
revoke the old one.

| Secret | What it is | Lives in | Rotating it |
|---|---|---|---|
| `SUPABASE_SECRET_KEY` | full database access, bypasses RLS | Vercel (prod), Actions, local `.env` | Supabase → API Keys: create a new secret key, update all three, delete the old |
| `TOKEN_ENCRYPTION_KEY` | encrypts riders' OAuth tokens at rest; the parts email's unsubscribe links use a key derived from it (HKDF, CIQ-254), so a new key also ends links already sent | Vercel (prod), Actions, local `.env`, password manager | can't simply swap: a new key can't read old tokens. Set the new key everywhere and have riders reconnect (or delete `integration_tokens` rows) |
| `OAUTH_STATE_SECRET` | signs OAuth state | Vercel (prod), local `.env` | swap freely; logins in progress at that moment fail once |
| `STRAVA_CLIENT_SECRET` | the Strava API app | Vercel (prod), Actions, local `.env` | strava.com/settings/api; riders' tokens keep working |
| `GARMIN_CLIENT_SECRET` | the Garmin Connect app (CIQ-39) | Vercel (prod only, Sensitive), local `.env` | Garmin developer portal → Apps; riders' tokens keep working. Never in browser code (Garmin's rule too) |
| `WHOOP_CLIENT_SECRET` | the Whoop API app | Vercel (prod only), Actions, local `.env` | Whoop developer dashboard |
| `OURA_CLIENT_SECRET` | the Oura API app (CIQ-170) | **not set** until the owner registers the app: then Vercel (prod only, Sensitive), Actions, local `.env` | Oura developer portal → the app; riders' tokens keep working |
| `WAHOO_CLIENT_SECRET` | the Wahoo Cloud API app (CIQ-149) | **not set** until the owner registers the app: then Vercel (prod only, Sensitive), Actions, local `.env` | Wahoo developer portal → the app; riders' tokens keep working |
| `WAHOO_WEBHOOK_TOKEN` | proves a webhook call came from Wahoo (CIQ-149): a random value we make, entered in Wahoo's portal as the app's webhook token | **not set**: then Vercel (prod only, Sensitive) and the Wahoo portal, nowhere else | make a new one (`openssl rand -hex 32`), set it in Vercel and the portal together; calls in between are refused and Wahoo retries them |
| `GOOGLE_CLIENT_SECRET` | Google OAuth client | Vercel (prod only, Sensitive; with `GOOGLE_CLIENT_ID`, also Sensitive, and `GOOGLE_REDIRECT_URI`, plain), local `.env` (CIQ-109) | Google Cloud → Credentials → the client → add a secret, set it in Vercel, redeploy, delete the old; riders' tokens keep working |
| Resend API key (`supabase-auth-smtp`) | sends email as cadenceiqcycling.com (Sending access, this domain only) | Supabase → Authentication → SMTP only | Resend → API Keys: create a new one, paste it in Supabase, delete the old |
| `RESEND_API_KEY` (`parts-digest`) | the weekly parts email from the nightly job (CIQ-91); a separate key from the SMTP one, Sending access, this domain only | **not set** until the owner creates it: then an Actions secret only (never Vercel, never `VITE_`) | Resend → API Keys: create a new one, replace the Actions secret, delete the old |
| `TURNSTILE_SECRET_KEY` | checks the sign-up robot test | Vercel (prod) | Cloudflare → Turnstile → rotate |
| `ANTHROPIC_API_KEY` | the coach's key to Claude | **not set** until CIQ-75 | Anthropic Console; Sensitive in Vercel; also an Actions secret for the overnight reviews (CIQ-154) |
| Supabase DB password | direct Postgres access | password manager only | Supabase → Database settings |

Public by design (safe in the browser, still not committed): `VITE_SUPABASE_URL`,
`VITE_SUPABASE_PUBLISHABLE_KEY` (row-level security does the protecting),
`VITE_TURNSTILE_SITE_KEY`, the Strava / Whoop / Oura / Google client IDs.

**Rotate** after any suspected leak (section 7), when someone with access leaves, and once a
year for the keys above that can be swapped without riders noticing.

## 4. Data inventory and classification

| Class | Meaning | Rules |
|---|---|---|
| **Health** | HRV, resting HR, sleep, recovery, injury, illness and stress notes | explicit consent (CIQ-34); never shown to anyone but the rider; never to AI unless the coach is on and the rider asked |
| **Strava** | anything that came only from Strava | only the rider sees it; never sent to AI (readiness counts the training load from rides, so that part is left out of what the coach sees, CIQ-122 / CIQ-123); deleted on disconnect (CIQ-40, `docs/strava-terms.md`) |
| **Personal** | name, email, profile, rides, calendar titles, plans, photos, coach chats | the rider's own; calendar titles and coach text never logged |
| **Credential** | OAuth tokens | service key only, encrypted (CIQ-29), not in the export |
| **Operational** | sync runs, usage counts, settings | no personal content |

| Where | Holds | Class |
|---|---|---|
| `profiles` | name, FTP, weight, zones, threshold / max heart rate (`threshold_hr`, `max_hr`, CIQ-211), heart rate zones set by hand (`hr_zones`, CIQ-232), units, timezone, consent, race categories, onboarding, Build my plan answers, which wearable counts for health (`health_source`), the weekly parts email on / off, when the last one went and when the setting last changed (`parts_digest`, `parts_digest_sent_at`, CIQ-91; `parts_digest_changed_at`, CIQ-254) | Personal (weight, heart rate: Health) |
| `activities` | rides from every source; `device` = the recording device's model (Garmin), or the indoor platform that recorded the ride (Zwift / MyWhoosh / Rouvy, from a .fit file's manufacturer or Strava's upload name, CIQ-172); `strava_extras` = a Strava ride's notable segment efforts (CIQ-117), only on `source = 'strava'` rows (a check constraint); `best_efforts` = best 1 / 5 / 8 / 20-minute power from the ride's own samples (CIQ-146), never on Strava rows (a check constraint), never sent to AI (the coach's lookups name their columns); rides from an export file the rider gives us (CIQ-148: Garmin Connect's or Strava's export, or .fit / .gpx / .tcx files) are `source = 'upload'` rows: the archive is opened in the browser, only ride files are sent, one at a time, read on the server and not kept; `route` = an outdoor ride's route as a simplified encoded polyline (CIQ-247, from .fit / .gpx / .tcx positions or Garmin activity details; never for indoor or virtual rides, never on Strava rows (a check constraint)): location data that can show where a rider lives, readable only by the rider (RLS); others get it only through the ride feed, cut near its start and finish (CIQ-125), never sent to AI; `series` = a file ride's recording thinned to at most 500 points (CIQ-248: time, distance, elevation, speed, power, heart rate, cadence, positions outdoors), never on Strava rows (a check constraint), readable by the rider (RLS); others get it only through the ride page, filtered to what's shared | Personal (`route`, `series`: location; `series` heart rate: Health); `source = 'strava'` rows (with their `strava_extras`): Strava; `source = 'wahoo'` rows (CIQ-149: the workout summary's numbers plus best efforts and a chart series without positions from the workout's .fit file, read from Wahoo's CDN and not kept; no route or GPS positions, per Wahoo's API Agreement): Personal, never to AI or the feed until Wahoo's terms are recorded, deleted on Disconnect |
| `recovery_days` | a wearable's daily recovery, HRV, resting HR, sleep, strain and calories (CIQ-131; Whoop, and since CIQ-168 Apple Watch: `source = 'apple'`, HRV (SDNN), resting HR, sleep and calories, written only by the server from the rider's own iPhone Shortcut; since CIQ-170 Oura: `source = 'oura'`, readiness score as `recovery_score`, HRV (RMSSD), lowest heart rate as resting HR, sleep, sleep efficiency, calories and wake time, written only by the server (the app's sync and the nightly job); **never read by the AI coach** (Oura's API agreement); since CIQ-177 a Garmin watch: `source = 'garmin'`, resting HR, calories, sleep hours / efficiency / Garmin's sleep score and last night's average HRV, written only by the server from Garmin's health pushes for riders whose Garmin permissions include health export, each push filling only its own columns, nothing raw kept, **never read by the AI coach** (Garmin's app terms), deleted on Disconnect / deregistration); Analytics → Health reads these saved days, one source per date | Health |
| `schedule_days` | wake / bed, commitments, stress, injury, illness (and for the most severe level, `modifiers.timeOff`: the follow-up answers, e.g. fever or injured area, and the estimated time off, CIQ-181; the morning check-ins, Undo and keep / skip per race, CIQ-182; from Sick, a minor injury or severe stress up, the days off and mode the rider set (`chosen`) or that they declined time off (`declined`), CIQ-266; `modifiers.morning`: the three-tap morning check-in, sleep / legs / energy and when, CIQ-240), readiness, picks, AI wording | Health + Personal |
| `daily_metrics` | fitness / fatigue / form | Personal |
| `seasons`, `races`, `workouts`, `training_plans` | season, races (and results, CIQ-55), planned sessions, training plans (with a target CTL path, `ctl_target`, CIQ-184: numbers worked out from the rider's fitness that day) | Personal |
| `groups`, `group_members`, `group_events`, `group_event_rsvps` | Social (CIQ-55): groups, who's in them, group events, going / maybe. **Shared with the group's members**: RLS lets members read the group, its members, events and answers; other members' names (first name + last initial), photos and shared races come only through `group_roster()` / `group_shared_races()` (security definer, members only, `supabase/tests/rls_groups.sql`). Rides, results and health data are never shared | Personal (shared within a group) |
| `group_routes`, `group_segments`, `group_event_segments` | Group rides (CIQ-251): a route (GPS positions and elevation), segments marked on it and which score on an event. **Shared with the group's members** (RLS, `supabase/tests/rls_groups.sql`); any member adds, the maker or group owner removes, only the event's poster or owner picks what scores, before the start. A route taken from a rider's own ride has everything near its start and finish cut off in the browser before it's saved, and never comes from a Strava or Garmin ride; a .gpx is kept as given (thinned). Descents can't be segments | Personal (shared within a group) |
| `group_events` / `group_routes` with no group, `event_riders()` | Events posted outside a group (CIQ-270): title, time, place, description, link, intensity, speed, route and answers. **Shared with the poster's accepted friends** (RLS, `private.is_friend()`, never a blocked rider; `supabase/tests/rls_events.sql`); friends can download the route as .gpx; `event_riders()` (security definer, only for events the caller can see) gives first name, last initial and photo of the poster and those who answered, so answerers' names reach the poster's other friends | Personal (shared with friends) |
| `group_ride_times` | A rider's times on a group ride's scoring segments (CIQ-252): elapsed time and when the segment was started. **Shared with the group's members**; written only by the server (`server/groupRides.cjs`) from a ride file the rider adds, which is read and not kept; the rider removes their own. | Personal (shared within a group) |
| `group_ride_removed_times` | Times the ride's poster or the group's owner took out of a group ride's results (CIQ-262): which ride, segment and rider. The time is kept and marked. **Read by the group's members**; only the organiser adds or deletes a row (RLS). | Personal (shared within a group) |
| `friendships`, `rider_blocks`, `friend_codes` | Friends (CIQ-253): requests and friendships (both riders read and can delete theirs), blocks (only the blocker reads them), each rider's invite code. Written only through security-definer functions (`request_friend`, `accept_friend`, `block_rider`, `friend_code`); `friends_list()` / `friend_preview()` give another rider's first name, last initial and photo only; no name search; a block also hides the blocker's shared races and rides in groups (`supabase/tests/rls_friends.sql`) | Personal (shared between the two riders) |
| `group_feed_reactions`, `group_members.share_rides` / `share_rides_since` | The group feed (CIQ-194): `group_feed()` (security definer, members only) gives the last 30 days of a group's events, answers, shared races and, from members who turned ride sharing on for that group, cycling rides started since they did (time, distance, climbing, indoor only; never Strava or Garmin rides, power, HR, route or title); reactions (Nice / Strong / Cheers) are read by the group's members, each rider adds and removes only their own | Personal (shared within a group) |
| `ride_sharing`, `ride_kudos`, `ride_comments`, `activities.feed_hidden` | The ride feed (CIQ-125): a rider's sharing choices (own row, RLS); kudos and comments (written by the server only; riders read and delete their own). Other riders' rides are read only by the server (`server/feed.cjs`, `ride_feed()`, service key), which sends others only what the owner shares: never Strava, Garmin, Wahoo or Whoop rides (the owner's own Garmin, Wahoo and Strava rides show in their own feed only, to them alone, with Garmin's attribution and Strava's View on Strava), the route cut within 200 m / 500 m / 1 km of its start and finish (`lib/rideShare.js`; the circle is shifted by a secret per-rider offset), power and heart rate only if turned on, blocks honoured both ways (`supabase/tests/rls_feed.sql`). The ride page (CIQ-248, `GET /api/feed/:ride`) sends the chart series (saved, or made from a CadenceIQ ride's recording read with the service key) only after the same visibility check, without power / cadence or heart rate unless shared, without positions unless the route is shown, and with points near the start and finish removed | Personal (shared as the rider chooses; `show_hr`: Health) |
| `bikes`, `components`, `bike_fits`, `parts`, `bike_builds` | the garage, fits | Personal |
| `upgrade_tests` | Did that upgrade make me faster? (CIQ-195): one guided test per equipment change: course, pacing, which saved rides were runs (`<source>_<external_id>`), wind and temperature noted; own rows only, the rides stay in `activities` | Personal |
| `lab_tests` | My Lab (CIQ-215): one row per lab test the rider adds: kind (lactate / VO2max / RMR / DEXA / other), date, name, lab, the numbers typed in or read from the report in the browser (`results`, e.g. LT1 / LT2 power and heart rate, VO2max, kcal at rest, body fat, lean mass, bone density), notes, the report's path and name, `use_in_rides` (one per rider, partial unique index); own rows only; never read by the AI coach (its lookups name their tables) | Health |
| `coach_messages`, `coach_memory`, `coach_feedback`, `coach_reviews` | coach chat, memories, thumbs, reviews | Personal (may contain Health) |
| `coach_usage` | job, model, hand-over reason, batch flag, the rider's tier, tokens (cache reads / writes apart) and cost per AI request, no text | Operational |
| `coach_batches` | an overnight review batch: Anthropic's batch id, the week, when collected (CIQ-154); service key only, no rider id | Operational |
| `coach_batch_items` | which rider each overnight request is for (`r-<n>`, never the rider id, goes to Anthropic), the week, pending / done / failed; the rider reads their own, exported | Operational |
| `feedback` | testers' notes, page, browser, screenshot path, the sender's tier (CIQ-159) | Personal |
| `calendar_feeds` | calendars added by ICS link (CIQ-81): name, host, `url_enc` = the link, encrypted; riders read only name / host / date (column grants), only the server writes or reads the link | Personal; `url_enc`: Credential (not in the export) |
| `integration_tokens` | Whoop / Strava / Google / Garmin / Oura / Wahoo tokens; `account_id` = Strava athlete id / Garmin user id / Wahoo user id (unique per provider, CIQ-149); for `provider = 'apple'` (CIQ-168) `account_id` = the SHA-256 of the rider's Apple Health key (the key itself is shown once and never stored; unique; a new key or Disconnect replaces / deletes the row) | Credential |
| `entitlements` | each rider's plan tier (CIQ-157): tier (free / base / peak), source (beta / thanks / owner / billing), start and end dates; written only with the service key (no insert / update / delete grants): beta grants at invite / sign-up and from the owner's Testers card (CIQ-159, `docs/tiers.md`), with the thank-you year of Base after the beta given at the same time (CIQ-197), a rider reads their own row through RLS; no row = Free; a grant that ends drops the rider back to Free and deletes nothing. The owner's View as is a browser-only preview and never changes a row | Personal |
| `sync_runs`, `app_settings`, `app_admins` | job runs, switches, who's admin | Operational |
| `private.rate_counts` | API rate limits (CIQ-135): one row per rule and fixed window, `bucket` = the rule + a keyed hash (HMAC-SHA-256, key derived from `OAUTH_STATE_SECRET`) of the rider id or IP address, and a hit count; never the address or id itself; written only through `public.rate_hit()` (security definer, `service_role` only); rows older than a day are deleted as hits come in. Not in the export (it can't be tied back to a rider) | Operational (pseudonymous) |
| `waitlist` | email, consent time (no account) | Personal |
| bucket `bike-photos` | bike photos | Personal |
| bucket `fit-reports` | fitters' PDFs (may include body measurements) | Personal |
| bucket `feedback` | screenshots of the app (can show any of the above) | Personal / Health |
| bucket `ride-samples` | rides recorded in CadenceIQ's ride view (CIQ-200): a gzipped JSON file per ride at `<user id>/<start ms>.json.gz`, second-by-second power, heart rate and cadence (and, since CIQ-201, the workout step and target); own folder only (Storage policies), 5 MB, `application/gzip`; the ride's `activities` row (`source = 'cadenceiq'`, `samples_path`, `raw` = the planned workout ridden, the device names and, since CIQ-212, `fuel` = carbs eaten / target / g an hour) points at it; in the export and deleted with the account | Health |
| bucket `lab-reports` | lab reports the rider attaches in My Lab (CIQ-215): one PDF or Word file per test at `<user id>/<test id>/<uuid>.<ext>`, 10 MB, PDF / .doc / .docx only; own folder only (Storage policies), opened through 60-second signed links; read only in the rider's own browser when they choose it, to fill in the form (CIQ-220, `lib/labReport.js`; the text isn't sent anywhere); deleted with the test, in the export and deleted with the account | Health |
| local `data/` (gitignored) | Zwift / uploaded .fit files, old session files on the owner's machine | Personal |

**Shared views (CIQ-55).** Groups are the only place one rider sees another. What a member sees
is fixed in the migration's header comment and checked by `supabase/tests/rls_groups.sql` (run it
after any change to the social tables, with `rls_own_rows.sql`). Joining needs the invite code
(`join_group()`, 12 random hex characters (48 bits), the owner can replace it); nobody can add someone else. Strava
and Garmin rides never appear there (their terms; Garmin pending the owner's check of its terms for sharing with other users), and nor does anything worked out from them. A shared ride shows only its time, distance, climbing and indoor flag (CIQ-194).

**Rate limits (CIQ-135).** Every `/api` and `/auth` request is counted by address, every
signed-in request by rider, with stricter rules on sign-up, the Apple Shortcut, ride uploads, AI,
connects / manual syncs and BikeReg (`RULES` in `server/rateLimit.cjs`, all numbers there). Over
a limit → 429 with `Retry-After`; the app shows a notice and the history import waits and goes on.
Counts live in the database (Vercel keeps no memory between requests) under a keyed hash only.
If the count can't be read the request goes through (a limit never takes the app down), and the
log says only which rule. Garmin pushes and Strava webhooks come from the providers' servers and
are mounted before the limits. The waitlist is written straight from the browser, so a trigger
caps it at 30 new emails a minute.

**Rules for a new table or bucket:** `user_id` + RLS "own rows only"; added to this table with a
class; added to `EXPORT_TABLES` / the bucket lists in `services/exportApi.js` and
`server/account.cjs` (so export and delete cover it); privacy policy updated; RLS test run.

## 5. Where data goes (processors)

| Service | Why | What it sees | Region |
|---|---|---|---|
| Supabase | database, sign-in, files | everything stored | US East |
| Vercel | hosting, the API function | requests and responses in transit; short-lived logs | US |
| GitHub Actions | nightly sync | data in transit; logs are **public** (outcomes only, no data) | US |
| Cloudflare | DNS, Turnstile on sign-up | DNS lookups; browser + IP during the robot check | global |
| Cloudflare Email Routing | forwards mail sent to hello@ / privacy@ | those messages in transit | global |
| Resend | sends sign-in, invite and sign-up email (Supabase Auth custom SMTP, CIQ-111), and the weekly parts email to riders who turned it on (CIQ-91, Resend's API from the nightly job) | the rider's email address and the message (a sign-in link, or the list of worn parts) while delivering it, plus Resend's delivery log; open / click tracking off | US East |
| Strava, Whoop, Google | sources the rider connects | their own data, read-only scopes, except Strava's `activity:write`: a ride the rider does in CadenceIQ's ride view is uploaded to their own Strava (CIQ-208). Whoop's API terms (Oct 6, 2026) bar using WHOOP Data to create, test, train, fine-tune or improve AI: the coach may read a rider's own Whoop days to answer that rider's question, never to test, evaluate or tune the AI (owner, 2026-12-17) | US |
| Wahoo | Wahoo ELEMNT / Wahoo apps, a source the rider connects (CIQ-149) | our read-only requests (`user_read workouts_read offline_data`) for the rider's account id and workouts, and Disconnect's revoke; Wahoo sends us each new workout summary by webhook. We send nothing else. **Wahoo API Agreement** (wahoofitness.com/wahoo-api-agreement, read 2026-12-23): Wahoo Data used only for the app we registered; never sold, licensed or passed to third parties (advertisers, brokers), even with consent; others see a rider's data only with that rider's express consent; **no storing of geographic location** from the API (so Wahoo rides keep no route or positions); encrypted in transit; delete everything about a rider when they revoke, ask, or leave, and any Wahoo Data within 48 h of Wahoo asking; tell Wahoo of a security breach within 24 h (wahooapi@wahoofitness.com); riders must be able to get their data (the export), reach support, and find a link to their Wahoo account; attribution with Wahoo's own logos per its Media Kit, no Wahoo marks in our name or logo, no press release naming Wahoo without consent; no charging for the Wahoo connection itself (our own features may be paid); our terms must disclaim warranties and liability for third-party providers (done); our privacy policy must say Wahoo may use data we send it (we send none: said so). Nothing in it bars AI, but Wahoo rides stay out of the coach and the feed until the owner decides. It also bars use that is competitive with Wahoo or supports a competitor, at Wahoo's discretion | US |
| Oura | Oura Ring, a source the rider connects (CIQ-170) | our read-only requests (`daily` scope) for the rider's readiness, sleep and daily activity; we send nothing else. Oura data is never sent to AI or used to train AI (Oura's API agreement) | US / EU |
| A calendar added by ICS link (Outlook, iCloud, …) | the rider's own calendar host, read by our server (CIQ-81) | a plain request for the feed from Vercel's address; we send nothing about the rider | the host's |
| Garmin | Garmin Connect, a source the rider connects (CIQ-39) | pushes the rider's activities to us, and their watch's daily health summaries when they share them (CIQ-177); we call it only for the user id, permissions and deregistration; Garmin data is never sold, shared, sent to AI or used to train AI (our Garmin app's terms) | US |
| OpenFreeMap | the map behind a ride's route (CIQ-247), loaded by the browser from `tiles.openfreemap.org` when a route is shown on a map (a ride's detail, feed cards and group events, CIQ-269); free, no key, no uptime promise | the browser's address and the map area requested; no account, name or route | EU / global |
| Google Fonts | the app's fonts, loaded by the browser | the browser's address on page load | global |
| OpenStreetMap (Overpass, Nominatim) | Find shops near me in My Garage, called by the browser | the rider's location, only when they click it; not saved by us | EU |
| Anthropic | the AI coach, only when switched on (CIQ-75) | the rider's question + lookups (their own Whoop days included, answers only), never Strava, Garmin, Wahoo or Oura data, names or calendar titles; overnight reviews (CIQ-154) go as a batch, without Whoop, and Anthropic keeps batch results 29 days; Anthropic doesn't train on API data | US |

A new service is added here, to the privacy policy's "Who can see it" and to the Garmin
application's processor list (CIQ-27) before it receives any rider data.

**What the browser may reach (CIQ-106).** `vercel.json` sends a Content-Security-Policy with every
page: scripts only from the site and Turnstile; connections only to the site, Supabase, Google
Fonts and OpenStreetMap; images from the site, Supabase (signed links), `data:` and `blob:`; no
plugins, no framing by other sites (`frame-ancestors 'none'`, `X-Frame-Options: DENY`), forms only
to the site. Also `nosniff`, `Referrer-Policy: strict-origin-when-cross-origin`,
`Cross-Origin-Opener-Policy: same-origin`, and a Permissions-Policy with camera, microphone,
payment and USB off, location for the site only (Find shops near me) and Bluetooth for the site only
(the smart trainer and sensors, CIQ-198: device names and the power match choice (CIQ-202) are kept in localStorage; live readings
leave the browser only as a ride the rider records in the ride view, CIQ-200). HSTS is Vercel's own.
`style-src` keeps `'unsafe-inline'` because React draws inline styles; scripts have no such
exception. **The policy and this table change together:** a new service the browser calls is
added to the header's list and here (and to the privacy policy) in the same PR, or the browser
blocks it. After a change, open the site with the browser console showing and look for
"Content Security Policy" errors.

## 6. Retention

| Data | Kept | Source of truth |
|---|---|---|
| A rider's data | while the account exists; deleted within 30 days of a request or at once via Delete my account | privacy policy, `server/account.cjs` |
| Strava rides | until the rider disconnects Strava or revokes access in Strava | CIQ-40 |
| Garmin rides and health days | until the rider disconnects Garmin (deregistered at Garmin too) or removes CadenceIQ in Garmin Connect (a deregistration push, checked with Garmin) | CIQ-39 |
| Removed testers' data | kept so they can come back, unless they ask for deletion | privacy policy |
| Waitlist emails | until sign-up opens for them or they ask | privacy policy |
| Rate-limit counts | at most a day (deleted by `rate_hit()` as new hits come in) | privacy policy, CIQ-135 |
| Feedback | until resolved and no longer needed (review yearly) | this doc |
| Vercel / Actions logs | the platforms' defaults; must contain no personal data | `CLAUDE.md` logging rules |
| Backups | 8 weeks: each `npm run backup` deletes older ones (`BACKUP.KEEP_DAYS`); encrypted with age, on the owner's Mac only | privacy policy, `docs/backups.md`, CIQ-108 |

Open: whether Strava data may be kept beyond 7 days (CIQ-40).

## 7. Incident response

**An incident** is any of: a secret seen where it shouldn't be (repo, log, chat, screenshot);
a rider seeing another rider's data; an account in section 2 accessed by someone else; data
lost or deleted by mistake; an outside service reporting a breach that involves our data.

1. **Contain (first hour).** Rotate the exposed secret (section 3). Ban a misbehaving account
   (Settings → Admin → Beta testers → Remove). Set sign-up to Waitlist. Turn the coach off. If a deploy
   caused it, roll back in Vercel (Deployments → Promote the previous one).
2. **Assess.** What data, whose, since when, and is it still exposed. Keep notes with times.
3. **Notify.** Riders whose personal or health data was exposed: by email within 72 hours of
   knowing (our commitment, in line with GDPR's 72 hours), saying what happened, what data, what
   we did and what they can do. If Strava, Whoop or Google data was involved, check that
   provider's API agreement for its incident-reporting terms and tell them.
4. **Fix and learn.** A backlog story for the cause; this doc updated if a rule was missing.
5. **Record** in the change log below.

## 8. Configuration change log

Changes made outside the repo (dashboards, DNS, env vars, OAuth apps). Newest first. No secret
values and no deployment addresses.

| Date | System | Change | Why | By |
|---|---|---|---|---|
| 2026-12-23 | Supabase schema + API | Garmin watch as a wearable (CIQ-177): migration `20261225100000_garmin_health_source.sql` lets `profiles.health_source` be `garmin` (recovery_days already allowed `source = 'garmin'`); advisors: only the notes already there. New push kinds `dailies`, `sleeps`, `hrv` on the existing secret Garmin push address (`server/garminHealth.cjs`): saved only for a rider whose saved Garmin permissions include `HEALTH_EXPORT`, dates within the last 60 days, value ranges checked, no raw body kept; Health class, exported and deleted with `recovery_days`, also deleted on Garmin disconnect / deregistration; left out of the coach (`coachData.cjs` `NO_AI_HEALTH`). New env `GARMIN_HEALTH` (not secret). Privacy policy names the Garmin watch's health data, `POLICY_VERSION` 2026-12-23.11. Still for the owner: add the Health API to the Garmin app, enter the three push addresses, set `GARMIN_HEALTH=on`, check with the Data Generator (log that here) | CIQ-177 | Claude |
| 2026-12-23 | Supabase schema + API | Wahoo (CIQ-149): migration `20261224130000_wahoo.sql` widens the checks (`integration_tokens.provider`, `activities.source`, `sync_runs.provider` allow `wahoo`) and adds a unique index on Wahoo's `account_id`; tokens encrypted like the others and removed on Disconnect / tester removal / account delete; `source = 'wahoo'` rides exported with `activities`, deleted on Disconnect (after revoking at Wahoo) and with the account, left out of the coach (`coachData.cjs`) and the feed (its source list). New public route `POST /api/wahoo/webhook` (256 kB, a constant-time check of `WAHOO_WEBHOOK_TOKEN`, every workout read back from Wahoo as the rider before saving). Privacy policy names Wahoo, `POLICY_VERSION` 2026-12-23.10. Network allow-list for this work: `cloud-api.wahooligan.com` (Wahoo's public docs). Still for the owner: register the app, record its terms, set the env vars and the webhook (log that here) | CIQ-149 | Claude |
| 2026-12-21 | GitHub repo settings | Private vulnerability reporting on; Dependabot alerts + security updates on (secret scanning + push protection already on); ruleset `Protect main` on the default branch: pull request required (0 approvals), `check` + `browser` CI required, no force pushes or deletion, no bypass. Checked through the API | Repository and supply-chain security (CIQ-107) | Nick, Claude |
| 2026-12-20 | Strava OAuth scope + API | Strava connect asks for `activity:write` as well (`read,activity:read_all,activity:write`); the granted scope is kept in the token row's profile. New routes `POST` / `GET /api/strava/upload/:id` upload a rider's own CadenceIQ ride to their Strava (rate rule `upload`); the Strava ids are kept in `activities.raw.strava` and cleared on disconnect / revoke. Riders connected before reconnect once to allow it. Privacy policy says rides from the ride view go to the rider's Strava, `POLICY_VERSION` 2026-12-20.3 | Owner asked for rides from the ride view to reach Strava by themselves (CIQ-208) | Claude |
| 2026-12-20 | Supabase schema + Storage | migration `20261220200000_cadenceiq_rides.sql`: `activities.source` allows `cadenceiq`, new column `samples_path` (only on those rows), private bucket `ride-samples` (5 MB, `application/gzip`) with own-folder policies, `group_feed()` replaced with `cadenceiq` added to the shared sources (grants unchanged: authenticated only). Advisors: only the notes already there. Privacy policy says rides recorded in the app keep their second-by-second power, heart rate and cadence and the devices' names, `POLICY_VERSION` 2026-12-20.2 | CIQ-200 | Claude |
| 2026-12-20 | Resend + Cloudflare DNS + Supabase Auth | Resend account (GitHub sign-in); domain added (us-east-1), records `resend._domainkey` TXT, `send` and `rsend` CNAME (DNS only) added by hand; open / click tracking off, TLS Enforced, receiving off; API key with Sending access for this domain only, typed into Supabase SMTP (smtp.resend.com:465, sender no-reply@); auth email rate limit 30 an hour. Resend's Cloudflare auto-configure and Supabase integration not used (least access). Tested: a sign-in link to Gmail passed SPF, DKIM and DMARC and signed in | Auth email from the domain, past the built-in sender's limits, before opening sign-up wider (CIQ-111) | Nick |
| 2026-12-20 | Garmin developer portal | Endpoint review cleared: Activities, Activity Details, Deregistrations and Permissions enabled. A Data Generator test pushed 3 sample activities, saved correctly, then deleted from the owner's rides | First Garmin push end to end (CIQ-115) | Nick, Claude |
| 2026-12-20 | Cloudflare DNS | DNSSEC confirmed Active (DS record published) | Domain hardening done (CIQ-105) | Nick |
| 2026-12-18 | Supabase | `coach_batches` + `coach_batch_items` tables (RLS on; batches service key only, items readable by their rider), `coach_usage.batch` column | Weekly reviews written overnight through the Batch API at half price (CIQ-154); requests named `r-<n>`, never a rider id; Whoop left out of the facts | Claude |
| 2026-12-18 | GitHub Actions | `ANTHROPIC_API_KEY` secret (optional, not set) and `REVIEW_MODEL` variable read by the nightly workflow | The overnight reviews (CIQ-154); unset = skipped | Claude |
| 2026-12-18 | Supabase | `coach_usage.handover` column (asked / long / plan / race, checked; null otherwise) | Chat questions start on the small model; the owner sees how often they're handed over (CIQ-153); a reason code only, never the question | Claude |
| 2026-12-17 | Supabase | `coach_usage.job` column (chat / story / review / plan_read / plan_build, checked), earlier rows filled from their lookups | Spend by AI job in Settings (CIQ-151); counts only, no text | Claude |
| 2026-12-17 | Supabase schema | migration `20261217320000_rate_limits.sql`: table `private.rate_counts` (RLS on, no policies, no grants), function `public.rate_hit(bucket, window)` (security definer, `search_path` empty, execute revoked from `public` / `anon` / `authenticated`, granted to `service_role` only; checked: anon and authenticated can't execute it), and a trigger capping waitlist inserts at 30 a minute across everyone (the waitlist takes rows straight from the browser, so the API's limits don't cover it). Advisors: only the intended 'RLS enabled, no policy' note on the new table. Privacy policy says requests are counted under a scrambled code for up to a day, `POLICY_VERSION` 2026-12-17.9 | CIQ-135 | Claude |
| 2026-12-17 | Supabase schema + data | `feedback.tier` (set before insert by `private.feedback_tier()`, security invoker, from the sender's grants in force, so a rider can't set it), migration `20261217310000_tester_tiers.sql`; the same migration gave the 2 existing testers (not admins, not removed) a Base beta grant until 2027-08-31. Trigger checked as a rider (sent `peak`, recorded `base`), advisors unchanged. Privacy policy: feedback carries the plan, `POLICY_VERSION` 2026-12-17.8 | CIQ-159 | Claude |
| 2026-12-17 | Supabase schema | new table `entitlements` (migration `20261217300000_entitlements.sql`): RLS on, riders select their own rows only, no write grants to `anon` / `authenticated`; advisors showed nothing new; `rls_own_rows.sql` logic passed with a test row (31 tables). Personal class, in the export, deleted with the account (cascade). Privacy policy mentions the plan, `POLICY_VERSION` 2026-12-17.7. Until the admin screen (CIQ-159) the owner grants tiers with SQL | CIQ-157 | Claude |
| 2026-12-17 | Supabase schema | `integration_tokens` provider `oura`, `recovery_days` source `oura`, `sync_runs` provider `oura` (check constraints widened, migration `20261217100000_oura.sql`); Health class, exported and deleted with `recovery_days`, tokens encrypted and removed on Disconnect / tester removal / account delete; Oura days never reach the coach (`coachData.cjs`). Privacy policy names Oura, `POLICY_VERSION` 2026-12-17.2. Still for the owner: register the Oura app, add the redirect URI, set `OURA_CLIENT_ID` / `OURA_CLIENT_SECRET` / `OURA_REDIRECT_URI` (log that here) | CIQ-170 | Claude |
| 2026-12-14 | Strava API app + Vercel env | Athlete capacity raised from 1 to 10 on Strava's My API Application page (Upgrade); `STRAVA_ATHLETE_LIMIT=10` set (Production, plain: not a secret); redeployed | CIQ-139, CIQ-140 | owner, Claude |
| 2026-12-14 | Supabase Storage | bucket `bike-photos` briefly took `image/webp` / `image/png` at 6 MB for CIQ-126's cut-outs, then set back to `image/jpeg`, 2 MB the same day when the feature was dropped (no cut-out was saved); the migration's history row was removed with its file | CIQ-126 (reverted) | Claude |
| 2026-12-14 | Supabase schema | `activities.best_efforts` jsonb (Personal class; only from .fit files and Garmin activity details, never on `source = 'strava'` rows; exported with the rides, deleted with them) | CIQ-146 | Claude |
| 2026-12-15 | Supabase schema | `recovery_days.calories` integer (0–20000; Health class, from Whoop's daily cycle; exported and deleted with the row; not read by the coach, whose lookup names its columns); privacy policy lists calories, `POLICY_VERSION` 2026-12-15.1 | CIQ-131 | Claude |
| 2026-12-16 | Supabase schema + API | `integration_tokens` provider `apple` (hash of the rider's key in `account_id`, unique index) and `recovery_days` source `apple`; new public endpoint `POST /api/apple/health` (mounted before the sign-in check): `Authorization: Bearer <key>` (not in the URL, so it never reaches request logs), JSON ≤ 16 kB, one day within the last 8 days, upserts only that rider's `apple` row; unknown key 401. Health class, exported and deleted with `recovery_days`; the key row goes on Disconnect, tester removal and account delete (cascade). Privacy policy names Apple Watch, `POLICY_VERSION` 2026-12-16.1 | CIQ-168 | Claude |
| 2026-12-15 | Supabase schema | `profiles.health_source` text (whoop / apple / oura / fitbit or null; Personal class, a preference, no health data; exported and deleted with the profile row) | CIQ-166 | Claude |
| 2026-12-13 | Supabase schema | `activities.strava_extras` jsonb (Strava class; allowed only on `source = 'strava'` rows, so it goes with them on disconnect, deauthorization or a delete at Strava) | CIQ-117 | Claude |
| 2026-12-13 | Supabase schema | `groups`, `group_members`, `group_events`, `group_event_rsvps` + RPCs `create_group`, `join_group`, `new_invite_code`, `group_roster`, `group_shared_races` (security definer, intended: the advisor's 5 warnings for them are expected); membership helpers in a `private` schema the API doesn't expose; `races.result_*` | CIQ-55 | Claude |
| 2026-12-12 | Supabase schema | `calendar_feeds` (RLS: riders select name / host / date and delete own rows; only the service key inserts or reads `url_enc`) | CIQ-81 | Claude |
| 2026-12-12 | Vercel project | `WHOOP_CLIENT_ID` / `WHOOP_CLIENT_SECRET` (and `VITE_CONTACT_EMAIL`) now Production only, so no env var reaches previews; Deployment Protection → Vercel Authentication, Standard Protection (every deployment except the custom domain needs a team login); team reviewed: one member, the owner, with 2FA | CIQ-106, least privilege | owner, Claude checked |
| 2026-12-12 | Garmin + Vercel env | Garmin app created (Activity API only, identifiable users, no data sale, redirect → /auth/garmin/callback); `GARMIN_CLIENT_ID` / `GARMIN_CLIENT_SECRET` / `GARMIN_REDIRECT_URI` set (Production, Sensitive); redeployed | CIQ-39 | owner, Claude checked |
| 2026-12-12 | Supabase schema | `integration_tokens` provider `garmin` + one rider per Garmin account; `activities.device` | CIQ-39 | Claude |
| 2026-12-12 | Supabase schema | `integration_tokens.account_id` (the Strava athlete id, Credential class with the tokens) for webhook events | CIQ-97 | Claude |
| 2026-12-12 | Vercel env | `VITE_CONTACT_EMAIL` = privacy@cadenceiqcycling.com (prod + preview); redeployed | CIQ-104 | Claude |
| 2026-12-12 | Cloudflare Email Routing | hello@ and privacy@ forward to the owner's inbox; catch-all off; MX + `cf2024-1._domainkey` added; SPF edited to `v=spf1 include:_spf.mx.cloudflare.net -all` (Email Routing's page shows `~all` as its template) | CIQ-104 | owner |
| 2026-12-12 | Cloudflare DNS | TXT `v=spf1 -all`, `*._domainkey` `v=DKIM1; p=`, `_dmarc` `p=reject; sp=reject; adkim=s; aspf=s` (no report address yet) | CIQ-105: the domain sends no email, so mail claiming to be from it is rejected; replaced in CIQ-104 | owner |
| 2026-12-12 | Cloudflare DNS | CAA `0 issue "letsencrypt.org"`; Cloudflare adds its own CAs because Universal SSL stays on (accepted: turning it off would break the site if a record were ever proxied) | CIQ-105: only Vercel's CA (and Cloudflare's) may issue certificates | owner |
| 2026-12-12 | Cloudflare Registrar | DNSSEC enabled (Cloudflare adds the DS record at the registry); checked: auto-renew on, transfer lock on, WHOIS redaction on | CIQ-105 | owner |
| 2026-12-19 | Supabase schema | `upgrade_tests` (RLS own rows, FK to the bike, one per change) | CIQ-195 | Claude |
| 2026-12-23 | Supabase schema | migration `20261224120000_ride_series.sql`: `activities.series` (not on Strava rows, size-capped). Advisors: only the notes already there. Privacy policy describes the thinned recording and the ride page, `POLICY_VERSION` 2026-12-23.7 | CIQ-248 | Claude |
| 2026-12-23 | Supabase schema | `group_routes`, `group_segments`, `group_event_segments`, `group_events.route_id` (migration `20261224140000_group_rides.sql`); advisors: only the notes already there. Privacy policy `2026-12-23.8` | CIQ-251 | Claude |
| 2026-12-23 | Supabase schema + route | `group_ride_times`, `group_event_segments.voided` (migration `20261224160000_group_ride_scores.sql`); routes and segments with times can't be deleted by riders; new signed-in route `POST /api/group-rides/:eventId/times` (25 MB, the upload rate limit). Advisors: only the notes already there. Privacy policy `2026-12-23.9` | CIQ-252 | Claude |
| 2026-12-23 | Supabase schema | `group_members.on_scoreboard` (boolean, default false), migration `20261224180000_scoreboard_opt_in.sql`: a rider opts in per group, changes only their own row; points are worked out on read from `group_ride_times`. Advisors: only the notes already there. Privacy policy `2026-12-23.10` | CIQ-249 | Claude |
| 2026-12-23 | Supabase schema | migration `20261224200000_feed_own_rides.sql`: `ride_feed()` replaced (still execute-only for the service key) so a rider's feed has all their own rides, shared or not, Garmin / Wahoo / Strava ones included; what others see is unchanged (`supabase/tests/rls_feed.sql`) | CIQ-125 | Claude |
| 2026-12-23 | Supabase schema | `group_ride_removed_times` (migration `20261225120000_group_ride_removed_times.sql`): the organiser takes a time out of a group ride's results. Terms gain a Group rides section, privacy policy says so; `POLICY_VERSION` 2026-12-23.12 | CIQ-262 | Claude |
| 2026-12-23 | Supabase schema | `friendships`, `rider_blocks`, `friend_codes` and their functions (security definer, intended); `group_shared_races` / `group_feed` leave out riders who blocked the caller | CIQ-253 | Claude |
| 2026-12-19 | Supabase schema | `group_feed_reactions`, `group_members.share_rides` + `share_rides_since` (stamped by a trigger), RPC `group_feed` (security definer, intended, like the other group RPCs), `group_roster` adds `share_rides` | CIQ-194 | Claude |
| 2026-12-12 | Cloudflare account | 2FA: security key + Microsoft Authenticator; backup codes saved | CIQ-105 | owner |
| 2026-12-12 | Strava API app | Website → https://cadenceiqcycling.com | CIQ-68 | owner |
| 2026-12-12 | Turnstile | removed the old .vercel.app hostname; cadenceiqcycling.com only | CIQ-68, least privilege | owner |
| 2026-12-12 | Whoop app | removed the old .vercel.app redirect URI | CIQ-68, least privilege | owner |
| 2026-12-12 | Supabase Auth | removed the old .vercel.app Redirect URL | CIQ-68, least privilege | owner |
| 2026-12-12 | Vercel routing | rule "Old address to cadenceiqcycling.com": old .vercel.app host → 308 to the domain | CIQ-68 | Claude |
| 2026-12-12 | Vercel env + Strava | `FRONTEND_ORIGIN`, `WHOOP_REDIRECT_URI`, `STRAVA_REDIRECT_URI` → the domain; redeployed; Strava callback domain → cadenceiqcycling.com | CIQ-68 | Claude, owner |
| 2026-12-12 | Turnstile, Whoop app | added cadenceiqcycling.com | CIQ-68 | owner |
| 2026-12-12 | Supabase Auth | Site URL → https://cadenceiqcycling.com; Redirect URLs + the domain and /athlete; removed the wildcard `*-cadence-iq.vercel.app/**` | CIQ-68; the wildcard let any matching vercel.app project receive sign-in links | owner |
| 2026-12-12 | Vercel domains, Cloudflare DNS | cadenceiqcycling.com added (www → apex 308); A + CNAME records, DNS only | CIQ-68 | Claude, owner |
| 2026-12-12 | Cloudflare Registrar | bought cadenceiqcycling.com (auto-renew on) | CIQ-68 | owner |
| 2026-12-19 | Supabase schema + data | `entitlements.source` may be `thanks`: the thank-you year of Base after the beta (owner's decision 2026-12-19), migration `20261219300000_thank_you_year.sql`; the 2 testers with a beta grant got it (Base, 2027-08-31 23:59:59 → 2028-08-31 23:59:59 UTC); new testers get both grants at invite / sign-up, only while the beta is on. Same table, policies and grants; RLS OK (35 tables), advisors unchanged. Privacy policy names it, `POLICY_VERSION` 2026-12-19.3 | CIQ-197 | Claude |
| 2026-12-20 | Supabase schema | `coach_usage.tier` column (free / base / peak, checked; null on earlier rows), migration `20261220100000_coach_usage_tier.sql`. Same table, policies and grants (a rider reads their own rows; only the server writes); advisors unchanged | Spend per tier for the owner and each rider's allowance (CIQ-160); counts only, no text | Claude |
| 2026-12-20 | API | Per-tier AI: each rider's allowance (questions a month, AI plans a season) is checked on the server before the call; Peak's chat hand-overs, weekly reviews and plans run on Opus 5.5 (`PEAK_*_MODEL`, optional, unset). Same processor (Anthropic), same data sent; no spend until the coach is switched on | CIQ-160 | Claude |
| 2026-12-19 | API access control | The AI routes (coach ask / story / review, plan AI read / build) and the overnight reviews check the rider's plan on the server (`server/tierGate.cjs`, service-key read of `entitlements` + `app_admins`; fails closed with 503); no new data stored, no new service | CIQ-158 | Claude |
| 2026-12-21 | App data | `activities.best_efforts` adds the best 5 s and 60 min (CIQ-201, every source that reads samples, never Strava); `ride-samples` files are version 2: each second's workout step and target, and the workout's steps. No schema change; same Health class, export and delete. Privacy policy says so, POLICY_VERSION 2026-12-21.2 | Power curve and the step-by-step ride detail (CIQ-201) | Claude |
| 2026-12-21 | App data | rides done in the ride view keep `activities.raw.fuel` = `{ rate, eaten, target }` (carbs, grams; only when there was a target or something was eaten). No schema change; Health class like the ride. Privacy policy names it (same unreleased POLICY_VERSION 2026-12-21.1) | Fueling reminders (CIQ-212) | Claude |
| 2026-12-21 | Supabase schema | `profiles.threshold_hr` / `max_hr` smallint (100–230 bpm, checked), migration `20261221100000_profile_heart_rate.sql`. Same table, policies and grants (own row only); exported and deleted with the profile row; advisors unchanged. Privacy policy names them (POLICY_VERSION 2026-12-21.1) | Heart rate zones in the ride view (CIQ-211); Health class | Claude |
| 2026-12-21 | Supabase schema | `workouts.kind` allows `mobility` (PT and mobility sessions; gym and mobility items keep `done: true` in `structure` when ticked off), migration `20261221200000_mobility_workouts.sql`. Same table, policies and grants; advisors unchanged | CIQ-214 | Claude |
| 2026-12-21 | Supabase schema + Storage | `lab_tests` (RLS own rows, grants to authenticated only, one test per rider `use_in_rides`) and private bucket `lab-reports` (10 MB, PDF / Word) with own-folder policies, migration `20261221210000_lab_tests.sql`. Health class; in the export (`EXPORT_TABLES`, bucket list) and removed on Delete my account (`server/account.cjs` BUCKETS). Advisors: only the new table's unused-index note. `rls_own_rows.sql`: RLS OK (36 tables). Privacy policy names lab tests and reports as health data, `POLICY_VERSION` 2026-12-21.3 | My Lab (CIQ-215) | Claude |
| 2026-12-21 | App behaviour | My Lab reads a chosen report's text in the rider's browser (PDF.js / .docx unzip) to fill in the form (CIQ-220); nothing is sent or stored beyond what was already kept. Privacy policy says so, `POLICY_VERSION` 2026-12-21.4 | My Lab reads reports (CIQ-220) | Claude |
| 2026-12-22 | Supabase schema | `profiles.hr_zones` smallint[] (four rising heart rates, 60–230, checked), migration `20261222100000_profile_hr_zones.sql`. Same table, policies and grants (own row only); exported and deleted with the profile row. Privacy policy names it (POLICY_VERSION 2026-12-22.1) | A rider's own heart rate zones (CIQ-232); Health class | Claude |
| 2026-12-22 | App data | `schedule_days.modifiers.morning` = `{ sleep: poor / ok / good, legs: heavy / normal / fresh, energy: low / ok / high, at }` (the three-tap morning check-in). No schema change; same row, policies and export (`schedule_days` is in `EXPORT_TABLES`); deleted with the account. Not read by the coach's lookups (they pick fields by name), so it never goes to AI. Privacy policy names it, `POLICY_VERSION` 2026-12-22.2 | Morning check-in (CIQ-240); Health class | Claude |
| 2026-12-23 | App data | Trainer test (CIQ-203): a ride done in the ride view keeps `activities.raw.trainer` = `{ name, erg, simulation, resistance, spinDown, control, dropouts, dropSeconds }` (the trainer's own name, what it says it takes, connection drops during the ride; checked in `rideRecord.js`) and `raw.trainerTest: true` on the trainer test. No schema change; same row, policies, export and delete. The test's report goes to the owner only when the rider presses Send the report, which opens Feedback with the note written out for them to check (trainer name and the report's numbers, no ride file). Feedback's screen picture no longer reads the web fonts' stylesheet (`skipFonts`), so nothing is fetched for it. Privacy policy names the trainer details, `POLICY_VERSION` 2026-12-23.1 | Test the workout player on testers' trainers (CIQ-203); Personal class | Claude |
| 2026-12-23 | App behaviour | Trainer modes and calibration (CIQ-202): gradient, resistance and spin-down commands go only to the rider's own trainer over Bluetooth; the power match on / off choice is kept in this browser (`ciq_power_match`); a builder block can carry `feel: true` inside `workouts.structure` (same row, policies and export). No new table, column, service or data sent anywhere; a ride is saved as before. Privacy policy unchanged | Free rides, gradient mode and calibration (CIQ-202); Personal class (the workout's flag), Operational (the browser setting) | Claude |
| 2026-12-23 | Supabase schema + email | `profiles.parts_digest` boolean (default false) and `parts_digest_sent_at` timestamptz, migration `20261223200000_parts_digest.sql`; Personal class (a preference and a time, no health data); same table, policies and grants (own row only; a rider changing their own sent time only delays their own email); exported and deleted with the profile row. The nightly job (service key) reads the garage of riders who turned it on and sends the parts at 80%+ of their limit through Resend's API with a new Actions secret `RESEND_API_KEY` (not set yet); the address comes from Supabase Auth at send time and is never stored elsewhere or logged; removed (banned) riders get nothing; an idempotency key (a hash, no id) stops a retried run sending twice; logs say only ok / sent / some failed. Privacy text updated, `POLICY_VERSION` 2026-12-23.4 | CIQ-91 | Claude |
| 2026-12-23 | Supabase schema + email + public route | One-click unsubscribe from the parts email (CIQ-254): `profiles.parts_digest_changed_at` (set by a trigger whenever `parts_digest` changes), migration `20261223230000_parts_digest_changed.sql`; Personal class with the setting. Each email carries an AES-256-GCM token (`server/unsubscribe.cjs`: rider id + when it was made, key derived from `TOKEN_ENCRYPTION_KEY` with HKDF, no id in clear, 60 days, refused once the setting changed after it was made, so it works once) in a link to `/unsubscribe#<token>` (after `#`, so it never reaches a server log; the page takes it out of the address and only turns the email off on a tap, since mail scanners open links) and in RFC 8058 `List-Unsubscribe` / `List-Unsubscribe-Post` headers to `POST /api/email/unsubscribe?t=` (mail apps' own button; the token is in that address by the standard's design, so Vercel's request log can hold it: it can only turn this email off, and expires). The route is public, before the sign-in check, rate limited by address (`unsubscribe`, 20 per 10 min), answers the same for unknown, expired and used links, and never logs the token. Privacy policy says so, `POLICY_VERSION` 2026-12-23.5 | CIQ-254 | Claude |
| 2026-12-23 | Supabase schema | Events apart from groups (migration `20261225130000_events_apart.sql`): `group_events` / `group_routes` `group_id` may be null (friends see them), intensity and speed columns, `private.is_friend()`, `event_riders()` (security definer; the advisor's note for it is expected). Privacy policy `2026-12-23.14` | CIQ-270 | Claude |
| 2026-12-24 | App data + Strava | Speed and distance in the ride view (CIQ-273): a CadenceIQ ride now keeps speed (per second, in `ride-samples`) and distance, worked out from power and the profile's weight, and the .fit sent to Strava carries both. Privacy policy `2026-12-24.1` | CIQ-273 | Claude |
| 2026-12-23 | Backups | `npm run backup` / `npm run restore` (CIQ-108, `scripts/backup/`, runbook `docs/backups.md`): owner-run on their Mac, never in GitHub (no Actions, artifacts, commits; `*.tar.age` gitignored). Data-only `pg_dump` of `public`, `private` and `auth` (sessions, refresh tokens, one-time codes, MFA challenges and rate counts left out; OAuth tokens stay encrypted with `TOKEN_ENCRYPTION_KEY`) + every Storage file, tar'd and encrypted with age to the owner's public key, plain copy deleted at once, kept 8 weeks. Settings in `~/.cadenceiq/backup.env` / `restore.env` (refused inside the repo or unless chmod 600; the database password goes to libpq's environment, never a command line or log). Restore goes only to a scratch project (refuses the live ref) and checks every table's rows and bucket's files against the manifest. Tested here end to end on a throwaway local Postgres (backup, encrypted file, wrong key refused, restore, counts match, old backups pruned); the owner's first real backup and restore test are open (section Open items). Privacy policy says backups are kept 8 weeks, `POLICY_VERSION` 2026-12-23.6 | CIQ-108 | Claude |
| 2026-12-23 | App text + links | Wahoo's API Agreement in the app (CIQ-255): Wahoo rides labelled Wahoo, a 'Ride data from Wahoo.' line with a link to wahoofitness.com under the Overview, Analytics and ride records when they use a Wahoo ride, an `attribution` column on Wahoo rows in the data export, 'Your Wahoo account' on Wahoo's Connections row, and a support address (hello@, a CIQ-104 forward) in Settings, the landing footer and /privacy, /terms. No new data stored | Wahoo API Agreement (attribution, account link, support contact) | Claude |
| 2026-12-23 | Vendors + env | Google Calendar on the hosted app (CIQ-109): Google Cloud project CadenceIQ with the Calendar API, an External OAuth app in Testing (test users only; Google ends each connection after 7 days until it's verified), the read-only `calendar.readonly` scope, branding with the home, privacy and terms pages and the authorized domain cadenceiqcycling.com, and a Web client whose redirect is `https://cadenceiqcycling.com/auth/google/callback`. `GOOGLE_CLIENT_ID` / `GOOGLE_CLIENT_SECRET` set by the owner on Vercel production as Sensitive, `GOOGLE_REDIRECT_URI` (plain) by Claude; redeployed. Checked: the owner connected, tokens saved encrypted (`enc:v1:`) in `integration_tokens`, the 8-day calendar sync ran with no errors logged. No code, table or privacy change (the policy already named Google Calendar) | CIQ-109 | Claude |
| 2026-12-23 | Backups | Backups download only new files (CIQ-263): each Storage file is encrypted on its own with age to the owner's key straight from the download (never written plain) into a file cache beside the backups on the owner's Mac (`<BACKUP_DIR>/.file-cache`, chmod 700 / 600, blobs named by a SHA-256 of bucket + path so no rider ids or paths in file names; `index.json` holds the paths and Storage tags, on the owner's Mac only). A file Storage still lists unchanged is reused; one deleted from Storage leaves the cache on the next run, so deletions still leave every backup within 8 weeks; a new key empties the cache. Each backup still carries every file (encrypted one by one inside the encrypted archive) and restores on its own; the restore decrypts each file and still reads older backups. No new vendor, table or privacy change | CIQ-263 | Claude |
| 2026-12-23 | Data | Days off set by the rider (CIQ-266): `schedule_days.modifiers.timeOff[kind]` adds `chosen` (the rider set the days and mode) and `declined` (no time off); offered from Sick, a minor injury and severe stress as well as the most severe levels. Same class (Health + Personal), same row, owner-only RLS, already in the export and backups; never sent to AI (the coach doesn't read `timeOff`). No new table, column, vendor or privacy change | CIQ-266 | Claude |
| 2026-12-23 | Privacy + AI | Google verification prep (CIQ-265): the privacy policy's Google Calendar paragraph says exactly what is read and kept (read-only, today + 7 days, busy events' start, end, title and an id; the main calendar's name), who sees it (the rider only), that it is never sold, used for ads, read by people (security, law or the rider's request aside), sent to AI or used to train AI, and carries Google's Limited Use statement; `POLICY_VERSION` 2026-12-23.13. The coach's journal lookup (`readinessForCoach()`) now drops anything worked out from the calendar: the life part's calendar item (the life score rescored from the rest), a legacy calendar deduction, and the day's free hours (`coach.test.js`). Submission steps in `docs/google-verification.md`. No new data stored | Google API Services User Data Policy (Limited Use) | Claude |
| 2026-12-24 | Code removed | The old Overview's AI wording of the day (CIQ-71) removed (CIQ-264): `POST /api/coach/story`, `server/coachStory.cjs`, `overview/aiStory.js`, the browser's call and the `story` job's model (`STORY_MODEL`). One AI route fewer; nothing new stored. `schedule_days.ai_story` is no longer written or read (values saved before stay, exported and deleted with the row, until a schema clean-up); older `coach_usage` rows with job `story` and thumbs on stories still read. No privacy change (the policy never described it as live) | CIQ-264 | Claude |
| 2026-12-24 | Data removed | `schedule_days.ai_story` dropped (CIQ-274, migration `20261226100000_drop_schedule_ai_story.sql`): the AI wording of the day it held was removed in CIQ-264. No row held a value when it went, so no rider data was lost; one column fewer to export, back up and protect. Advisors: nothing new | CIQ-274 | Claude |

## 9. Routine

- **Every PR:** no secrets or personal data in the diff, logs or screenshots (personal Claude
  settings, `.claude/settings.local.json`, stay untracked: CIQ-57); new data follows
  section 4's rules; CI green.
- **Monthly:** Settings → Admin → Beta testers → Nightly sync healthy; feedback inbox read; GitHub
  security alerts (once CIQ-107 is on) handled.
- **Quarterly:** access review (section 2); allow-lists still minimal (Supabase Redirect URLs,
  OAuth redirect URIs, Turnstile hostnames); dependency updates.
- **Yearly:** rotate the swappable secrets; re-read the privacy policy against the app; check
  the domain's auto-renew and payment card; bump `Expires` in `public/.well-known/security.txt`.

## Open items

- Wahoo (CIQ-149): the API Agreement is read and summarised in section 7 (Wahoo row). Text attribution, the Wahoo account link and the support contact are in (CIQ-255). Still to do: Wahoo's own logos from its Media Kit (wahoofitness.com/press-kit refuses automated downloads, so the owner downloads them; add them with a docs/images.md entry). Apply for a Wahoo Cloud API app (developers.wahooligan.com); set `WAHOO_CLIENT_ID` / `WAHOO_CLIENT_SECRET` / `WAHOO_REDIRECT_URI` / `WAHOO_WEBHOOK_TOKEN` and the webhook URL; log it in section 8. A Sandbox app is limited to 250 calls a day until Wahoo approves it for Production.
- Oura (CIQ-170): register the Oura API app (read-only `daily` scope), set its env vars in Vercel and Actions; log it in section 8. Until Oura approves the app, 10 riders at most.
- 2FA ticks in section 2 (owner); Cloudflare is done.
- DMARC reports: turn on Cloudflare's DMARC Management (adds a `rua` address); optional.
- CIQ-108 backups: the owner's first `npm run backup` and the one-time restore test into a scratch project (`docs/backups.md`), then log both in section 8. Revisit Supabase Pro / point-in-time restore before the beta.
- CIQ-104 a contact address on the privacy page.
