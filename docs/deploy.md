# Deploying CadenceIQ (CIQ-17)

The app runs on **Vercel's free Hobby plan**: the React build is served as static files and
the Express API (`server/server.cjs`) runs as one serverless function (`api/index.js`), so
there is no always-on server. Data lives in Supabase (free tier); the nightly sync stays on
GitHub Actions. Target cost: $0/month.

```
phone / laptop ──▶ Vercel ─┬─ static app (dist/)
                           └─ /api/*, /auth/* ─▶ api/index.js (Express) ─▶ Whoop, Strava, BikeReg
                                                       │
browser ──supabase-js──▶ Supabase (Postgres + Auth) ◀──┘ service key (tokens)
GitHub Actions ─ nightly sync ─▶ Supabase
```

**Secrets never go in git.** They live in Vercel's project settings (and, for the nightly
job, GitHub Actions secrets). Only `VITE_` variables reach the browser, and the only
Supabase key with that prefix is the publishable one.

## One-time setup

### 1. Create the Vercel project
1. Sign in at vercel.com with GitHub (Hobby plan).
2. **Add New → Project**, import `njolsen/cadenceIQ`. Vercel reads `vercel.json`
   (framework Vite, output `dist/`); leave the build settings as detected.
3. Before the first deploy, add the environment variables below, then **Deploy**.
   Every push to `main` deploys to production; every pull request gets a preview URL.

### 2. Environment variables (Project → Settings → Environment Variables)

| Name | Value | Where it's used |
|---|---|---|
| `VITE_SUPABASE_URL` | Supabase → Project Settings → API → Project URL | browser (build time) |
| `VITE_SUPABASE_PUBLISHABLE_KEY` | Supabase → API Keys → **Publishable** key | browser (build time) |
| `SUPABASE_URL` | same URL as above | API |
| `SUPABASE_SECRET_KEY` | Supabase → API Keys → **Secret** key | API only: never a `VITE_` variable |
| `WHOOP_CLIENT_ID`, `WHOOP_CLIENT_SECRET` | developer.whoop.com app | API |
| `WHOOP_REDIRECT_URI` | `https://<your-domain>/auth/whoop/callback` | API |
| `WAHOO_CLIENT_ID`, `WAHOO_CLIENT_SECRET`, `WAHOO_REDIRECT_URI`, `WAHOO_WEBHOOK_TOKEN` | the Wahoo Cloud API app (CIQ-149, see Wahoo below); redirect `https://<your-domain>/auth/wahoo/callback`; the webhook token is a random value you make | API (the client ID and secret also Actions) |
| `OURA_CLIENT_ID`, `OURA_CLIENT_SECRET`, `OURA_REDIRECT_URI` | the Oura API app (CIQ-170, see Oura Ring below); redirect `https://<your-domain>/auth/oura/callback` | API |
| `STRAVA_CLIENT_ID`, `STRAVA_CLIENT_SECRET` | strava.com/settings/api | API |
| `STRAVA_REDIRECT_URI` | `https://<your-domain>/auth/strava/callback` | API |
| `STRAVA_ATHLETE_LIMIT` (optional, not secret) | the athlete capacity on strava.com/settings/api ("My API Application"; 1 until Strava reviews the app, CIQ-139). Once that many riders are connected, the others see Garmin / .fit upload instead of Connect (CIQ-140). Unset: Connect always shows, with a note on Strava's limit. Raise it when Strava raises the capacity | API |
| `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET` | Google Cloud OAuth client (see "Google Calendar" below) | API |
| `GOOGLE_REDIRECT_URI` | `https://<your-domain>/auth/google/callback` | API |
| `GARMIN_CLIENT_ID`, `GARMIN_CLIENT_SECRET` | Garmin developer portal → Apps (see "Garmin Connect" below); Sensitive, Production only | API |
| `GARMIN_HEALTH` (optional, not secret) | `on` once Garmin's health data is turned on for the app and its push addresses are entered (CIQ-177); unset: the Garmin watch wearable says Coming soon | API |
| `GARMIN_REDIRECT_URI` | `https://<your-domain>/auth/garmin/callback` | API |
| `FRONTEND_ORIGIN` | `https://<your-domain>` | API: where OAuth callbacks send the rider back |
| `OAUTH_STATE_SECRET` | 32+ random characters (`openssl rand -hex 32`) | API: signs the OAuth state |
| `TOKEN_ENCRYPTION_KEY` | 64 hex characters (`openssl rand -hex 32`), **the same** in `.env` and the GitHub Actions secret | API + nightly job: encrypts OAuth tokens in the database (see below) |
| `VITE_CONTACT_EMAIL` | `privacy@<your-domain>` (CIQ-104): the address shown on /privacy and /terms for questions and data requests (without it they point to the Feedback button) | frontend |
| `MAX_TESTERS` | optional, default `10` | API: the rider limit before the sign-up switch is first saved (CIQ-28; after that, Settings → Admin → Beta testers) |
| `TURNSTILE_SECRET_KEY` | Cloudflare Turnstile widget's **secret key** (see "Sign-up from the landing page") | API only: checks the robot test; without it sign-up stays closed |
| `VITE_TURNSTILE_SITE_KEY` | the same widget's **site key** | browser (build time): shows the robot test |
| `ANTHROPIC_API_KEY` | leave unset until the owner approves AI spending (CIQ-75; see "The AI coach") | API only, **Sensitive**: the coach's key to Claude. Never a `VITE_` variable |
| `CHAT_MODEL` | optional, default `claude-sonnet-5-5` (low effort) | API: the coach chat's bigger model, for questions handed over (CIQ-72, CIQ-151, CIQ-153) |
| `CHAT_FIRST_MODEL` | optional, default `claude-haiku-5-5` (low effort) | API: where every chat question starts (CIQ-153); it hands over to `CHAT_MODEL` for long stretches of data, plan changes, race strategy or when it asks to. The same as `CHAT_MODEL` = one model |
| `REVIEW_MODEL` | optional, default `claude-sonnet-5-5` (medium effort) | API: the weekly review (CIQ-74, CIQ-151) |
| `PLAN_MODEL` | optional, default `claude-sonnet-5-5` (medium effort) | API: reading plan files and building plans (CIQ-88 / CIQ-93) |
| `PEAK_CHAT_MODEL` / `PEAK_REVIEW_MODEL` / `PEAK_PLAN_MODEL` | optional, default `claude-opus-5-5` (same efforts) | API: Peak riders' bigger chat model, weekly review and plans (CIQ-160, `TIER_JOBS`). Free and Base use the settings above; every chat question still starts on `CHAT_FIRST_MODEL`. The nightly workflow doesn't pass it, so overnight Peak reviews use the default |

Each AI job has its own model (CIQ-151, `JOBS` in `server/coachLimits.cjs`, which also sets each job's effort); a model the server has no price for keeps that job off. `COACH_MODEL` is gone. Settings → Admin → Beta testers → AI spend this month shows each job's calls, cost and how much of its prompt came from the cache.

`<your-domain>` is the app's own address (ours: `cadenceiqcycling.com`, see "Custom domain"
below); before a domain exists it's the project's `.vercel.app` address. Set them for
**Production**. Preview deployments get their own URLs, so Whoop / Strava login
only works on production unless you add the preview's callback URL too. Changing a `VITE_`
variable needs a redeploy (it's baked into the build).

### 3. Register the callback URLs
- **Whoop** (developer.whoop.com → your app → Redirect URIs): add
  `https://<your-domain>/auth/whoop/callback` (keep the localhost one for local work).
- **Strava** (strava.com/settings/api): set **Authorization Callback Domain** to
  `<your-domain>`. Strava always allows `localhost` too, so local work keeps working.
  Then, signed in on the hosted site as the owner, **Settings → Admin → Beta testers → Strava live
  updates → Turn on** (CIQ-97): it makes the Strava app's one webhook subscription, pointed at
  `https://<your-domain>/api/strava/webhook`, so a ride deleted in Strava or access removed
  there leaves CadenceIQ within minutes. No new secret: the verify token is derived from
  `OAUTH_STATE_SECRET`. Each event is checked with Strava before anything is deleted (events
  aren't signed). Moving to a new domain: delete the subscription at Strava
  (`DELETE /push_subscriptions/<id>` with the app's client id and secret) and turn it on again
  from the new address. Connections made before CIQ-97 get their Strava athlete id on the next
  Strava sync (one extra request, once).
- **Google** (Google Cloud → APIs & Services → Credentials → your OAuth client → Authorized
  redirect URIs): add `https://<your-domain>/auth/google/callback` next to the localhost one.

### 4. Supabase Auth URLs
Supabase → Authentication → URL Configuration:
- **Site URL**: `https://<your-domain>`
- **Redirect URLs**: add `https://<your-domain>` and `https://<your-domain>/athlete` (keep
  `http://localhost:5173/**` for local work).

**Passwords (CIQ-286):** Authentication → Sign In / Up → Email: the email provider stays on,
**Minimum password length** = `10` (the app's `PASSWORD.MIN` in `src/lib/passwords.js`). Leave
"Require current password when changing password" off: a reset link couldn't save a password
with it on (the app checks the current one itself in Settings → Password). Leaked-password
protection needs the Pro plan; turn it on if the project moves there.

The sign-in email link returns to whichever origin asked for it. Use exact addresses: **no
wildcards on a shared host** such as `https://*-<team>.vercel.app/**`, because anyone can create a
vercel.app project whose name matches and would then receive riders' sign-in links.

### 5. Check it
1. Open `https://<your-domain>` on your phone, use **Email me a link instead**, open it on the
   phone and choose a password.
2. Settings → connect Strava, Whoop and Google Calendar; each should come back "connected".
3. Calendar shows rides; Overview shows today's Whoop recovery.

## Custom domain (CIQ-68)

The app lives at **cadenceiqcycling.com**, registered at Cloudflare (at-cost renewals) with
Cloudflare DNS, served by Vercel. The free `.vercel.app` address only redirects there.

**DNS (Cloudflare → the domain → DNS → Records).** Both records **DNS only** (grey cloud): with
Cloudflare's proxy on, Vercel can't issue or renew the certificate.

| Type | Name | Content |
|---|---|---|
| A | `@` | the IP Vercel shows for the domain (Project → Settings → Domains) |
| CNAME | `www` | the per-project `…vercel-dns-0xx.com` target Vercel shows |

In Vercel the apex is the production domain and `www` redirects to it (308).

**Hardening (CIQ-105), also in Cloudflare DNS:**

| Type | Name | Content | Why |
|---|---|---|---|
| CAA | `@` | `0 issue "letsencrypt.org"` | only Let's Encrypt (Vercel's CA) may issue certificates; Cloudflare adds its own CAs to the answer while Universal SSL is on |
| TXT | `@` | `v=spf1 -all` | no server may send mail for the domain |
| TXT | `*._domainkey` | `v=DKIM1; p=` | no valid signing keys |
| TXT | `_dmarc` | `v=DMARC1; p=reject; sp=reject; adkim=s; aspf=s;` | receivers reject mail that fails the above |

The three TXT records came from Cloudflare's Email Record Creator ("this domain doesn't send
email"). Email on the domain (CIQ-104) replaces the SPF record, adds the sender's DKIM key (a named
selector wins over the `*._domainkey` wildcard) and adds a report address to `_dmarc`.

- **DNSSEC** is on (domain → Registrations → Settings, or DNS → Settings). Before moving the
  domain's DNS to another provider or registrar, **turn DNSSEC off first and wait a day**, or the
  domain stops resolving.
- **Registrar:** auto-renew, transfer lock and WHOIS redaction on; keep the card on file valid.
- **If Vercel can't renew the certificate** (it emails and flags the domain), check the CAA record
  first: a new CA must be added there before Vercel can use it.
- Keep the app's records **DNS only**: Cloudflare's "Proxying is required" banner doesn't apply.

**Moving to a new address, in this order**, so connects and sign-in never break:
1. Add the domain in Vercel and the DNS records; wait until Vercel shows it valid and HTTPS works.
2. Add (don't replace yet) the new address everywhere that keeps a list: Supabase Auth Site URL
   + Redirect URLs (step 4 above), the Whoop app's Redirect URIs, the Turnstile widget's hostnames,
   and the Google OAuth client if Google Calendar is set up.
3. Switch: set `FRONTEND_ORIGIN`, `WHOOP_REDIRECT_URI`, `STRAVA_REDIRECT_URI` (and
   `GOOGLE_REDIRECT_URI`) to the new address and redeploy, and at the same time set Strava's
   **Authorization Callback Domain** (Strava allows one domain, plus localhost). Sign in on the new
   address and connect each app once.
4. Redirect the old address. The `.vercel.app` address is redirected by a **project routing rule**
   in Vercel (Project → Routing; "Old address to cadenceiqcycling.com": host = the old address →
   `https://cadenceiqcycling.com/$1`, 308), not in `vercel.json`, so this public repo doesn't name
   the deployment address.
5. Trim: remove the old address from Supabase's Redirect URLs, the Whoop app, Turnstile and Google.
   Every allow-list keeps only the addresses in use (plus localhost for local work).
6. Write the change in the configuration log (CIQ-103).

## Email on the domain (CIQ-104)

**Receiving: Cloudflare Email Routing** (free; Email → Email Routing). Two addresses forward to the
owner's own inbox: `hello@` (general, the security.txt contact) and `privacy@` (data requests, shown
on /privacy and /terms through `VITE_CONTACT_EMAIL`). **Catch-all stays off**, so mail to any other
address bounces instead of collecting spam. Enabling it adds Cloudflare's three MX records
(`route1/2/3.mx.cloudflare.net`) and a DKIM key for forwarded mail; its SPF include is folded into
the one SPF record below (a domain may have only one).

**Sending: Resend (CIQ-111, set up 2026-12-20).** Supabase Auth sends sign-in links, invites and
sign-up emails through Resend as custom SMTP (free tier: 100 emails a day, 3,000 a month), from
`no-reply@cadenceiqcycling.com`. Resend's domain (region us-east-1) adds three records, all DNS
only, added by hand (not Resend's "Auto configure", which would give Resend ongoing access to the
DNS):

| Record | Name | Value |
|---|---|---|
| TXT | `resend._domainkey` | Resend's DKIM key (`p=MIGf…QIDAQAB`): a named selector, so it wins over the `*._domainkey` null record |
| CNAME | `send` | `send.forge.rmta.net` (bounces; SPF for the return path) |
| CNAME | `rsend` | `rsend.forge.rmta.net` |

Nothing changes at the apex for Resend. In Resend the domain has **open and click tracking off**
(tracking rewrites sign-in links and isn't in the privacy policy), **TLS Enforced**, and
**receiving off** (Cloudflare Email Routing receives). Don't use Resend's "Connect to Supabase"
integration either: it would give Resend management access to the Supabase account.

| Record | Value after CIQ-104 |
|---|---|
| TXT `@` (SPF) | `v=spf1 include:_spf.mx.cloudflare.net -all` (Email Routing's include, still hard fail) |
| TXT `_dmarc` | `v=DMARC1; p=reject; sp=reject; adkim=s; aspf=s;` (a `rua` report address comes with Cloudflare's DMARC Management, below) |

DMARC stays at `reject`: Resend signs with the domain's own DKIM key, so its mail passes with strict
alignment (SPF passes for `send.` but isn't aligned under `aspf=s`; DKIM carries DMARC), and anything else claiming to be the domain should be refused. Reports (optional, not on yet) go to
Cloudflare's **DMARC Management** (Email → DMARC Management), which adds its own address to `rua`
and shows who sends as the domain; check it after the first emails and monthly (section 9 of
`docs/security.md`).

**The weekly parts email (CIQ-91).** The nightly job sends it through Resend's API, not Supabase's
SMTP, with its own key: in Resend → API Keys create `parts-digest` with **Sending access only,
limited to cadenceiqcycling.com**, and paste it straight into GitHub → the repo → Settings → Secrets
and variables → Actions as `RESEND_API_KEY` (only there: not Vercel, not a `VITE_` variable, not
`.env` in the repo, never in a chat). Until it's set the step is skipped. Optional repo variables:
`DIGEST_FROM` (default `CadenceIQ <no-reply@cadenceiqcycling.com>`), `APP_URL` (default the
domain). It goes only to riders who turned it on in Settings, at most once a week, only when a part
is at 80%+ of its limit; it counts against Resend's free tier (100 a day, 3,000 a month) with the
sign-in email. To rotate: a new key, replace the secret, delete the old key. Each email also has a
one-click unsubscribe link and the matching headers (CIQ-254); their key comes from
`TOKEN_ENCRYPTION_KEY`, which the job and Vercel already have, so there is nothing to set up.

**Supabase → Authentication → Emails → SMTP settings:** enable custom SMTP; host `smtp.resend.com`,
port `465`, username `resend`, password = a Resend API key with **Sending access only, limited to
cadenceiqcycling.com** (typed straight into Supabase, kept nowhere else; to rotate, make a new key,
paste it in Supabase, delete the old one in Resend); sender `no-reply@cadenceiqcycling.com`, name
`CadenceIQ`. Then Authentication → Rate limits: emails per hour can rise above the built-in
sender's few: set to 30 an hour (well under Resend's 100 a day).

**Test after any change:** a sign-in link, a password reset, a tester invite and (with sign-up on) a landing-page
sign-up, each to an outside inbox (Gmail is strict): it arrives, isn't in spam, and the message's
"show original" says SPF, DKIM and DMARC **pass**.

## Garmin Connect (CIQ-39)

The official Garmin Connect Developer Program API (Starter access: up to 1,000 riders, push
only, no history). Garmin's developer documents are confidential: keep them out of the repo.

1. **Developer portal → Apps**: the app's client ID and secret. Put them straight into Vercel
   (Production, **Sensitive**) as `GARMIN_CLIENT_ID` / `GARMIN_CLIENT_SECRET`, plus
   `GARMIN_REDIRECT_URI` = `https://<your-domain>/auth/garmin/callback`. Locally the same in
   `.env` (redirect defaults to `http://localhost:3001/auth/garmin/callback`). Never in chat, the
   repo or a `VITE_` variable. Redeploy.
2. **Redirect URI** in the app's settings: the same `GARMIN_REDIRECT_URI`.
3. **Endpoint configuration** (apis.garmin.com/tools/endpoints): Settings → Admin → Beta testers →
   Garmin push addresses → Show addresses. Enter each address for its data type (Activities,
   Activity details, Deregistrations, User permissions change), set to **push**; leave the rest
   off. A new domain gets Garmin's security review (24–48 h) before pushes arrive.
4. Settings → Connections → **Connect** on Garmin Connect, then record a ride and sync the device.

How it works: `server/garmin.cjs` (OAuth 2.0 with PKCE; the verifier is derived from the login's
nonce cookie, nothing stored), `server/garminPush.cjs` (the pushes; the address holds a key
derived from `OAUTH_STATE_SECRET`, so changing that secret changes the addresses: re-enter them).
Disconnect and Delete my account deregister the rider at Garmin, then delete their Garmin rides
and tokens. Rides show "Garmin <device model>" under the title (Garmin's brand rules).

### A Garmin watch as the wearable (CIQ-177)

Riders with a Garmin watch can use it instead of Whoop or Oura: health days come through the
same Garmin Connect connection (`server/garminHealth.cjs`, recovery_days `source = 'garmin'`).
The code is ready; it needs Garmin's health data turned on for our app:

1. **Developer portal**: check that our program access includes the Health API (free for
   approved developers) and add it to the CadenceIQ app. Riders who connected before may need to
   reconnect so Garmin asks them to share health data.
2. **Endpoint configuration**: Settings → Admin → Beta testers → Garmin push addresses now also
   lists **dailies**, **sleeps** and **hrv**. Enter each for its data type (Dailies, Sleeps, HRV
   summaries), set to **push**; leave the other health types off (we don't keep them).
3. **Vercel**: `GARMIN_HEALTH` = `on` (Production, not secret), then redeploy. Until it's set,
   the Garmin watch row under Wearables says Coming soon.
4. **Check**: Garmin's Data Generator → send sample dailies, sleeps and HRV for the owner's
   account; the Garmin watch row then shows "Last day received". Delete the sample days after
   (`delete from recovery_days where source = 'garmin' and user_id = <owner>` in the SQL editor).
5. The landing page lists the Garmin watch as Coming soon (`landingStatus()` in
   `lib/connections.js`); change it to available once step 4 has passed.

What's kept (privacy policy): resting heart rate, calories (active + resting), sleep hours,
efficiency and Garmin's sleep score, last night's average HRV. Garmin gives no recovery score
here, so CadenceIQ works one out (`lib/recoveryEstimate.js`). Never sent to the AI coach.
Disconnect, a deregistration and Delete my account delete the days.

## Wahoo (CIQ-149)

Wahoo's Cloud API is free. A new app starts in **Sandbox** (25 calls in 5 minutes, 100 an hour,
250 a day for the whole app) until Wahoo reviews it for Production (200 / 1000 / 5000).

1. **Apply** at developers.wahooligan.com (signed in with a Wahoo account) and create an app:
   name "CadenceIQ", the privacy and terms links (`https://<your-domain>/privacy`, `/terms`),
   Redirect URI `https://<your-domain>/auth/wahoo/callback` (and
   `http://localhost:3001/auth/wahoo/callback` for local work), as a confidential app. Scopes:
   **user_read, workouts_read, offline_data** only.
2. **Read the API agreement and terms** in the portal and write down in `docs/security.md`
   (section 7, the Wahoo row) what they say about AI, sharing, keeping data and attribution.
   Until then Wahoo rides stay out of the AI coach and the ride feed.
3. **Webhook:** make a random token (`openssl rand -hex 32`, on your own computer). In the app's
   settings turn the webhook on with URL `https://<your-domain>/api/wahoo/webhook` and that token.
4. Put the client ID and secret into Vercel (Production, **Sensitive** for the secret) as
   `WAHOO_CLIENT_ID` / `WAHOO_CLIENT_SECRET`, plus `WAHOO_REDIRECT_URI` =
   `https://<your-domain>/auth/wahoo/callback` and `WAHOO_WEBHOOK_TOKEN` = the token; the ID and
   secret as **Actions secrets** too, for the nightly sync; locally in `.env`. Never in chat, the
   repo or a `VITE_` variable. Redeploy.
5. Settings → Connections → **Connect** on Wahoo. The first sync saves the last 90 days.
6. Log steps 1–4 in `docs/security.md` section 8, then ask Wahoo for Production before the beta.

How it works: `server/wahoo.cjs` (OAuth 2.0, rotating refresh tokens kept in
`integration_tokens` like Garmin's, refreshed only right before a call; `account_id` = Wahoo's
user id). Wahoo POSTs each new workout summary to `/api/wahoo/webhook` (`server/wahooWebhook.cjs`):
calls without the token are refused, and the workout is read back from Wahoo as the rider before
it's saved, with its .fit file for best efforts and charts (no route or positions: Wahoo's API Agreement bars storing location from its API). Sync now and the nightly
job read the workouts list for anything missed. Rides are `activities` with `source = 'wahoo'`,
the outdoor record like Garmin's (`mergeActivities.js`). Disconnect revokes at Wahoo
(`DELETE /v1/permissions`) and deletes the Wahoo rides and tokens. Workouts other apps send to
Wahoo aren't shared by Wahoo (since April 2025).

## Oura Ring (CIQ-170)

Oura's API is free. Until Oura reviews the app, at most 10 riders can connect it.

1. **Register an app** at cloud.ouraring.com → API Applications (signed in with an Oura
   account): name "CadenceIQ", the privacy and terms links (`https://<your-domain>/privacy`,
   `/terms`), Redirect URI `https://<your-domain>/auth/oura/callback` (and
   `http://localhost:3001/auth/oura/callback` for local work). Scope: **daily** only.
2. Put the client ID and secret into Vercel (Production, **Sensitive** for the secret) as
   `OURA_CLIENT_ID` / `OURA_CLIENT_SECRET`, plus `OURA_REDIRECT_URI` =
   `https://<your-domain>/auth/oura/callback`; the same two as **Actions secrets** for the
   nightly sync; locally in `.env`. Never in chat, the repo or a `VITE_` variable. Redeploy.
3. Settings → Connections → **Connect** on Oura Ring. The first sync saves the last 180 days.
4. Log steps 1–2 in `docs/security.md` section 8.

How it works: `server/oura.cjs` (OAuth 2.0, `daily` scope, rotating refresh tokens kept in
`integration_tokens` like Whoop's). On each Athlete page load the app asks the server to save new
days (`POST /api/oura/sync`), and the nightly job does the same. Each day = daily readiness
(→ recovery score), the main sleep (HRV, lowest heart rate, sleep time, efficiency, wake time)
and daily activity (calories) in `recovery_days` with `source = 'oura'`. Oura's API agreement
bars using its data for AI, so the coach never reads Oura days (`server/coachData.cjs`) and the
Overview never sends Oura readings to it (`adviceFactors()`). Disconnect revokes at Oura and
deletes the tokens; saved days stay until the rider deletes their account.

## Google Calendar (CIQ-20)

Free, and nothing to verify while you're the only user. One-time, in the Google Cloud console
(console.cloud.google.com), signed in as the Google account whose calendar you want read:

1. **Create a project** (e.g. "CadenceIQ"). No billing account is needed.
2. **APIs & Services → Library**: enable the **Google Calendar API**.
3. **APIs & Services → OAuth consent screen** (Google Auth Platform → Branding / Audience /
   Data access): user type **External**, app name "CadenceIQ", your email as support and
   developer contact. Under Data access add the scope
   `https://www.googleapis.com/auth/calendar.readonly`. Under Audience leave it in **Testing**
   and add your own Google address as a **test user**.
4. **APIs & Services → Credentials → Create credentials → OAuth client ID**: type **Web
   application**; Authorized redirect URIs: `http://localhost:3001/auth/google/callback` and
   `https://<your-domain>/auth/google/callback`.
5. Copy the client ID and secret into `.env` (local) and Vercel's environment variables as
   `GOOGLE_CLIENT_ID` / `GOOGLE_CLIENT_SECRET` (+ `GOOGLE_REDIRECT_URI` on Vercel). Never in
   chat, the repo or a `VITE_` variable.
6. Settings → Calendar → **Connect** on Google Calendar.

**Live since 2026-12-23 (CIQ-109):** the CadenceIQ project's client has the cadenceiqcycling.com redirect, the
branding has the home / privacy / terms pages and the authorized domain, and the three
`GOOGLE_*` variables are on Vercel production (ID and secret Sensitive). A beta rider must be added
under Audience → Test users before they can connect.

While the app is in Testing, Google shows an "unverified app" warning on the consent screen
(continue past it) and **expires the connection after 7 days**: reconnect from Settings when
the Overview's Schedule says access expired. Publishing the app for beta riders needs Google's
verification of the calendar scope (free, takes a while); the steps, the answers to paste and
the demo video's script are in `docs/google-verification.md` (CIQ-265).

## Encrypting the saved tokens (CIQ-29)

Each rider's Whoop / Strava / Google tokens live in their own `integration_tokens` row, which
only the service key can read. `TOKEN_ENCRYPTION_KEY` adds encryption on top (AES-256-GCM in
`server/tokenCrypto.cjs`), so a database dump or a leaked backup holds no usable tokens.

1. Make a key: `openssl rand -hex 32`. Keep a copy in your password manager.
2. Set it in all three places **at the same time**: `.env` on your Mac, Vercel's environment
   variables (then redeploy), and the GitHub Actions secret `TOKEN_ENCRYPTION_KEY`.
   A place without the key can't read encrypted tokens: its Whoop / Strava calls fail with
   "set TOKEN_ENCRYPTION_KEY" until it has it.
3. That's all: tokens saved before are read as they are and encrypted the next time they're
   used. The local server's start-up line says whether tokens are encrypted.

Don't change or remove the key afterwards. If it's lost, delete the `integration_tokens` rows
(or just reconnect each app) and set a new one.

## Beta testers (CIQ-28)

Supabase's own public sign-up stays off (Supabase → Authentication → Sign In / Up): riders get
in by invite, or by signing up on the landing page while the owner switches that on (next
section). Both count against one limit, set in Settings → Admin → Beta testers.

1. **Make yourself the admin, once.** Supabase → SQL editor:
   `insert into public.app_admins (user_id) select id from auth.users where email = '<your email>';`
   (Already done for the owner's account.) Admins can't be added from the app.
2. **Invite** from Settings → **Beta testers**: *Email invite* has Supabase send the invite email
   (the free plan sends only a few emails an hour, and its sender looks generic), or *get an
   invite link* and send it yourself. The link signs the tester in once and lands on
   `FRONTEND_ORIGIN/athlete`, so that address must be in Supabase's **Redirect URLs** (step 4).
   Invite links expire after Supabase's email link lifetime (a day by default); make a new one if so.
3. **Remove** a tester there too: their sign-in is blocked (sessions end within the hour, the
   server refuses them at once), their Whoop / Strava / Google connections are deleted so the
   nightly job stops syncing them, and their data stays. **Restore** lets them back in; they
   reconnect their apps.

Each rider sees only their own rows (row-level security on every table). After any schema
change, run `supabase/tests/rls_own_rows.sql` in the SQL editor: it signs in as a stranger,
tries to read, change, delete and insert in every table, rolls everything back, and ends with
`RLS OK` or `RLS FAILED: <what>`.

### Feedback (CIQ-31)

Testers press **Feedback** (bottom right of every screen): a note, and a picture of the screen
unless they untick it, plus the page, screen size, browser and app version. Review it **weekly**:
Settings → **Feedback** lists what's open with the screenshots (Mark done when it's handled or has
become a CIQ story), or in the SQL editor:

```sql
select created_at, note, page, viewport, app_version, screenshot_path
from feedback where status = 'new' order by created_at;
```

Screenshots are in Storage → `feedback`, one folder per rider. Only admins see everyone's.

### Reported deals (CIQ-277)

Riders can report a deal or listing in Social → Feed. Look at Settings → Admin → **Reported
deals** at least **weekly** (daily while a deal shows *Hidden until you look*: 3 reports hide it
from everyone but its poster until you do). Each shows the reasons counted and riders' notes,
never who reported. **Remove** (pick the reason; the most reported one is chosen) hides it from
everyone but its poster, who sees the reason and can only delete it; **Keep** clears the reports
so far. Removing is not reversible from the app. A rider who keeps posting things that break the
terms can be removed in Beta testers. A reported listing shows its photos (CIQ-278):
you can open them only while it's in the queue, not after Keep or Remove. Nothing here is sent
to AI.

### When the nightly sync breaks (CIQ-33)

- **Email from GitHub.** The Nightly sync run turns red, and GitHub emails you, when a rider's
  Strava or Whoop sync has failed **2 runs in a row**, or when the job itself couldn't write
  its results. A single failed night shows only as a warning in the run: providers have bad
  nights, and the next run picks up from the last good one. The log says which provider and how
  many connections (`::error::strava: 1 connection failing 3 runs in a row`), never who.
- **Who.** Settings → Admin → Beta testers → **Nightly sync**: when it last ran and each rider whose
  sync keeps failing, with the last error. That rider also sees a red note on the app's row in
  Settings → Connections telling them to reconnect (an expired or revoked token is the usual cause).
- **Not running at all.** GitHub turns scheduled workflows off after 60 days without a push to
  the repo, and then nothing runs to fail. The Nightly sync section says so after 36 hours
  without a run: re-enable it on GitHub → Actions → Nightly sync.
- Crashes in the app and the functions need Sentry (the rest of CIQ-33), which needs an account.

## Privacy policy and terms (CIQ-34)

`https://<your-domain>/privacy` and `/terms` are public, so they can go in the Whoop, Strava and
Garmin developer applications (each asks for a privacy policy URL). Riders agree to them, and
give separate consent for health data, the first time they sign in; the date is shown in
Settings. The text is a plain-language draft in `src/sections/legal/legalText.js`; have it
reviewed before the public launch. When you change what riders agree to, also change
`POLICY_VERSION` there, and everyone is asked again on their next visit.

## Riders' data requests (CIQ-35)

Riders download everything (Settings → **Your data** → Download my data, a .zip made in their
browser) or delete their account there themselves (type DELETE): their apps are disconnected,
their files removed from Storage and the account deleted, which deletes every row. It needs the
server's `SUPABASE_SECRET_KEY` (already set on Vercel). An admin's own account can't be deleted
from the app; if someone asks by email instead, delete them in Supabase → Authentication →
Users after removing their files from Storage (`bike-photos`, `fit-reports`, `feedback`, folder =
their user id).

## What's different when hosted

The function sets `VERCEL`, which turns on hosted mode in `server/server.cjs`:

- **Every `/api` request needs a signed-in rider** (`Authorization: Bearer <Supabase session>`,
  added by `src/services/apiFetch.js`) and runs with that rider's Whoop / Strava tokens
  (`server/riderState.cjs`). BikeReg search is behind sign-in too, so it isn't an open proxy.
- **OAuth state is signed, not stored** (`server/oauthState.cjs`), so the callback can land on
  any function instance; a cookie set when the login starts ties it to the same browser.
- **No Zwift folder.** Connect Zwift to Garmin Connect (Zwift → Settings → Connections) and, with
  Garmin Connect connected in CadenceIQ, Zwift rides arrive with the Garmin push as indoor rides
  counted as Zwift (CIQ-128); older rides are uploaded as .fit files, many at once. Strava still
  carries them for riders who connect it. Settings → Connections says so.
- **Uploaded .fit files are read, not kept on disk**; the app saves the ride to the database as
  before. Vercel accepts request bodies up to 4.5 MB, so larger files fail there.
- The one-time import of the old Mac workouts file only runs locally.

Running locally (`npm run dev:all`) is unchanged: the server reads Zwift files and keeps uploads.

## Sign-up from the landing page (CIQ-95)

Settings → **Beta testers** → *Sign-up from the landing page* is the switch:

- **Waitlist** (the default): the landing page takes waitlist emails only. Read them in Supabase →
  Table Editor → `waitlist`.
- **Capped**: anyone can create an account until the limit is reached (riders who aren't admins or
  removed), then the page goes back to the waitlist and says it's full.
- **Open**: anyone can create an account.

The server makes the account with the service key and has Supabase email a link (an invite for a
new email, a sign-in link for an existing account, nothing for a removed one; the page says the
same thing in every case). The link lands on `FRONTEND_ORIGIN/athlete`, where the app asks for
consent, the profile and the apps, as for an invited tester.

**Before switching it on:**

1. **The robot check.** Create a free Cloudflare account → Turnstile → *Add widget*, with your
   site's domain (and `localhost` to try it locally), mode *Managed*. Put its secret key in
   `TURNSTILE_SECRET_KEY` (Vercel, API) and its site key in `VITE_TURNSTILE_SITE_KEY` (Vercel,
   then redeploy). Without both, the switch has no effect and Settings says so.
2. **Email.** Supabase's built-in sender is meant for testing: it sends only a few emails an hour
   to anyone, and its sender looks generic. For more than a trickle of sign-ups, set up custom
   SMTP: done with Resend, CIQ-111 (see "Email on the domain"). When a limit is hit, the page tells
   the rider to try again later.
3. Payment isn't part of sign-up yet (CIQ-42).

## The AI coach (CIQ-70, switched on in CIQ-75)

The server has an AI coach (`server/coach.cjs`): `POST /api/coach/ask` sends a rider's question to
Claude, which reads that rider's own data through read-only lookups (rides, fitness / fatigue /
form, Whoop recovery, the readiness journal, upcoming races, the profile) and answers. **It is off
and costs nothing** until both of these are true:

1. `ANTHROPIC_API_KEY` is set on the server, and
2. `app_settings.coach_enabled` is true.

Until then every coach route answers "Coach is off" and the server never contacts Anthropic.

**Strava's data never goes to Claude:** its terms forbid sending it to AI models. The lookups leave
out every ride whose source is Strava (Garmin and Zwift rides that arrive only through Strava
included) and compute fitness from the other rides only, so the coach sees less than the app for
a rider who uses only Strava. A test (`server/coach.test.js`) checks this.

**Spending guards**, checked before every question (Supabase → Table Editor → `app_settings`, or
`GET` / `POST /api/admin/coach` as an admin):

| Column | Default | Meaning |
|---|---|---|
| `coach_enabled` | `false` | the switch |
| `coach_daily_cap` | `20` | questions per rider per day (UTC) |
| `coach_monthly_limit_usd` | `0` | what all riders' questions may cost per calendar month; `0` = nothing, so the coach stays shut even when switched on |

Each question is logged in `coach_usage` (tokens, cost in US$ from the model's price, lookup names,
the rider's tier; never the question or answer). A question that fails half-way still counts what it used.

On top of these, each rider has their plan's allowance (CIQ-160, `docs/tiers.md`): questions a month
(Free 3, Base 100, Peak 150) and AI plans a season (Base 2, Peak no limit), from `FEATURES` in
`src/lib/tiers.js`. A rider at their allowance gets 429 with when it comes back; the overall daily
cap and monthly limit still apply to everyone.

**Switching it on (CIQ-75, only once the owner approves the spend):**

1. Create a key at console.anthropic.com (an organization with billing; set a monthly spend limit
   there too, as a second guard).
2. Vercel → Environment Variables → `ANTHROPIC_API_KEY`, marked **Sensitive**, Production only;
   redeploy. Never a `VITE_` variable, never in the repo or `.env.example` values.
3. In `app_settings` set `coach_monthly_limit_usd` (for example 5), `coach_daily_cap`, then
   `coach_enabled = true`.
4. Before riders use it: update the privacy policy (Anthropic becomes a service that receives
   riders' training and health data, and on Mondays it writes each rider's weekly review
   overnight without being asked, CIQ-154) and bump `POLICY_VERSION`, so everyone agrees again.
5. For the overnight reviews: GitHub → Settings → Secrets and variables → Actions → add
   `ANTHROPIC_API_KEY` (the same key, or a second one with its own spend limit). Without it the
   nightly job skips them and riders still have Write this week's review.

To switch it off, set `coach_enabled = false` (immediate) or remove the key.

**Weekly reviews overnight (CIQ-154)** use the same switch and limits from the nightly job
(`server/reviewBatch.cjs`, called by `server/jobs/sync.cjs`): on Mondays (UTC) it sends one Batch
API request per rider for the week that just ended (riders within their limits, with rides the
coach may read, and no review yet), at half the price of asking by day; the next night's run
saves the results to `coach_reviews` and records each in `coach_usage` with `batch = true`
(those rows don't count against the rider's daily cap). Whoop is left out of these facts (WHOOP's
terms allow its data only to answer the rider's own question). Batches are listed in
`coach_batches` (id, week, when collected) and each rider's request in `coach_batch_items`
(pending / done / failed): while one is pending the rider's Journal says it's being written and
`POST /api/coach/review` answers 409; a failed one gives the button back. The monthly limit is
checked per rider before sending; a batch's cost lands when it's collected.

**Plans (CIQ-88, CIQ-93)** use the same switch, caps and log (`server/planAi.cjs`, `/api/plan-ai`):
Upload my plan offers **Let AI read it** for a file not in the plan format (the browser sends the
file's text only), and Build my plan offers **Build it for me** (the server sends the rider's
saved answers only, after they confirm). One call per plan, on `PLAN_MODEL`; roughly 20 cents a
plan on Sonnet 5.5 (check prices at switch-on). The reply lands in the upload's Check step. While
the coach is off they say "AI reading is off" / "Coming when the coach is on", and the copy-prompt
routes keep working.

**The chat (CIQ-72)**: Ask the coach on the Athlete page. Each answered question and its answer are
saved in `coach_messages` (the rider sees and clears their own; Download my data includes it), and
the last 6 messages go with the next question, so each question costs a little more as a
conversation grows (they count against the same daily cap and monthly limit). The privacy update
at switch-on should say conversations are kept until the rider clears them.

**Memory and feedback (CIQ-73)**: riders keep short notes for the coach in Settings → What the
coach remembers, and rate its answers and daily wording with thumbs up / down. Both are stored now
(free); the coach reads them through the `get_memories` / `get_feedback` lookups once it's on. The
privacy update at switch-on should list them.

**Weekly review (CIQ-74)**: Analytics › Journal opens with the week's numbers (free, always).
While the coach is on, a finished week in the last 8 gets "Write this week's review": the server
(`server/coachReview.cjs`, `POST /api/coach/review`) reads that week through the coach's own
lookups (logged days, Whoop recovery, rides not from Strava, fitness, races, memories, thumbs),
asks Claude once and saves the review in `coach_reviews`, one per rider per week, never rewritten
(a rider can read theirs but not delete it). It counts against the same daily cap and monthly
limit; roughly 3–5 cents a review on Opus 5.5. The privacy update at switch-on should mention
saved reviews.

**The Overview's wording (CIQ-71)** was removed with the old Overview (CIQ-264): no route, no
`STORY_MODEL`, and its `schedule_days.ai_story` column was dropped in CIQ-274. If `STORY_MODEL`
is set on Vercel it does nothing and can be deleted.

## The iPhone and iPad app (CIQ-204)

The app is the same web app inside a Capacitor shell (`capacitor.config.json`, the Xcode project in `ios/`), so the ride view, sign-in and saving are the browser's code. iOS has no Web Bluetooth, so in the app `services/bluetooth.js` talks to trainers and sensors through the Capacitor Bluetooth LE plugin (`services/nativeBluetooth.js` wraps it in the same interface); the KeepAwake plugin keeps the screen on during a ride. The app's pages come from `capacitor://localhost`, so `apiFetch()` sends `/api` calls to https://cadenceiqcycling.com (`lib/native.js` `apiUrl()`), the server allows that origin (`server/server.cjs`, Bearer sessions only, no cookies), and links that leave the app (sign-in emails, invites, the Apple Health address) point at the site (`webOrigin()`). In the app: no Email me a link (it would open the site), no landing page (`/` → `/athlete`), no prices (App Store rule 3.1.1), and connecting Strava / Garmin / Whoop / Oura / Wahoo / Google is done on the website (a provider's login can't come back into the app; the connection then works in the app too). Background Bluetooth isn't used: the screen stays on instead.

**Build it (on the Mac, with Xcode 26+ and Node 24+; the Capacitor CLI needs Node 24, the web app itself builds on 22):**

1. `git pull`, `npm install`, and `.env.local` with `VITE_SUPABASE_URL` / `VITE_SUPABASE_PUBLISHABLE_KEY` (the same publishable values as Vercel; never a secret key).
2. `npm run ios:sync` (builds `dist/` and copies it and the plugins into `ios/`), then `npm run ios:open`.
3. In Xcode, target App → Signing & Capabilities: tick Automatically manage signing and pick the Apple Developer team. The bundle id is `com.cadenceiqcycling.app` (`capacitor.config.json`); change both places if another is wanted before the first upload, it can't change after.
4. Plug in an iPhone or iPad (Developer Mode on) and Run, to try a ride with a trainer.

**TestFlight (beta testers first, the App Store later, as decided with the owner):**

1. In App Store Connect → Apps → + New App: iOS, name CadenceIQ, the bundle id above, SKU `cadenceiq`.
2. In Xcode: set the version (General → Version, e.g. 1.0) and a build number that goes up with every upload, choose Any iOS Device, Product → Archive, then Distribute App → App Store Connect → Upload.
3. In App Store Connect → TestFlight: answer the export compliance question (already answered by `ITSAppUsesNonExemptEncryption = false` in `Info.plist`: only HTTPS), add the privacy policy URL (https://cadenceiqcycling.com/privacy), then add testers by email (internal testers right away; external testers after Apple's beta review).
4. For Apple's review give a demo account (an invited tester account with a few rides; never the owner's) in Test Information, and note that a smart trainer isn't needed to look around.

**Before the App Store (later):** App Privacy answers (what's collected: as the privacy policy; no tracking), screenshots, a support URL (hello@), and in-app account deletion (Settings → Your data, already there). Any paid upgrade in the app would need Apple's in-app purchase; until then the app shows the plans without prices.

**After a web change:** the site updates on its own; the app only after `npm run ios:sync` and a new upload. The app icon and launch screen are drawn from the logo by `node scripts/brand_assets.cjs` (needs Playwright's Chromium).

## Free-tier limits to watch
Hobby includes about 1 million function invocations a month and up to 300 s per request.
Personal use is far below that. **The Hobby plan is for non-commercial, personal use only**:
revisit before the public phase. See vercel.com/docs/plans/hobby and
vercel.com/docs/functions/limitations.
