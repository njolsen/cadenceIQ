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
| `WHOOP_REDIRECT_URI` | `https://<your-app>.vercel.app/auth/whoop/callback` | API |
| `STRAVA_CLIENT_ID`, `STRAVA_CLIENT_SECRET` | strava.com/settings/api | API |
| `STRAVA_REDIRECT_URI` | `https://<your-app>.vercel.app/auth/strava/callback` | API |
| `FRONTEND_ORIGIN` | `https://<your-app>.vercel.app` | API: where OAuth callbacks send the rider back |
| `OAUTH_STATE_SECRET` | 32+ random characters (`openssl rand -hex 32`) | API: signs the OAuth state |

Set them for **Production**. Preview deployments get their own URLs, so Whoop / Strava login
only works on production unless you add the preview's callback URL too. Changing a `VITE_`
variable needs a redeploy (it's baked into the build).

### 3. Register the callback URLs
- **Whoop** (developer.whoop.com → your app → Redirect URIs): add
  `https://<your-app>.vercel.app/auth/whoop/callback` (keep the localhost one for local work).
- **Strava** (strava.com/settings/api): set **Authorization Callback Domain** to
  `<your-app>.vercel.app`. Strava always allows `localhost` too, so local work keeps working.

### 4. Supabase Auth URLs
Supabase → Authentication → URL Configuration:
- **Site URL**: `https://<your-app>.vercel.app`
- **Redirect URLs**: add `https://<your-app>.vercel.app` (keep `http://localhost:5173`).

The sign-in email link returns to whichever origin asked for it.

### 5. Check it
1. Open the Vercel URL on your phone, request a sign-in link, open it on the phone.
2. Settings → connect Strava and Whoop; each should come back "connected".
3. Calendar shows rides; Overview shows today's Whoop recovery.

## What's different when hosted

The function sets `VERCEL`, which turns on hosted mode in `server/server.cjs`:

- **Every `/api` request needs a signed-in rider** (`Authorization: Bearer <Supabase session>`,
  added by `src/services/apiFetch.js`) and runs with that rider's Whoop / Strava tokens
  (`server/riderState.cjs`). BikeReg search is behind sign-in too, so it isn't an open proxy.
- **OAuth state is signed, not stored** (`server/oauthState.cjs`), so the callback can land on
  any function instance; a cookie set when the login starts ties it to the same browser.
- **No Zwift folder.** Connect Zwift to Strava (Zwift → Settings → Connections) and Zwift rides
  arrive with the Strava sync. The Settings card says so.
- **Uploaded .fit files are read, not kept on disk**; the app saves the ride to the database as
  before. Vercel accepts request bodies up to 4.5 MB, so larger files fail there.
- The one-time import of the old Mac workouts file only runs locally.

Running locally (`npm run dev:all`) is unchanged: the server reads Zwift files and keeps uploads.

## Free-tier limits to watch
Hobby includes about 1 million function invocations a month and up to 300 s per request.
Personal use is far below that. **The Hobby plan is for non-commercial, personal use only**:
revisit before the public phase. See vercel.com/docs/plans/hobby and
vercel.com/docs/functions/limitations.
