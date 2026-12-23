# Google verification for Google Calendar (CIQ-265)

CadenceIQ reads riders' Google Calendars with one **sensitive** scope,
`https://www.googleapis.com/auth/calendar.readonly`. While the OAuth app is in **Testing**, only
listed test users can connect, Google shows an "unverified app" warning, and each connection
expires after 7 days. Verification removes all three. It is free; Google usually answers within a
few weeks and may write back with questions (to the project's support / developer contact email).

Claude has done the app side: the privacy policy carries Google's Limited Use statement and says
exactly what is kept (`POLICY_VERSION` 2026-12-23.13), and nothing worked out from the calendar
reaches the AI coach. The owner does the steps below in Google's own consoles; nothing here needs
a password or key pasted anywhere else.

## 1. Before submitting (once)

1. **Verify the domain** in [Google Search Console](https://search.google.com/search-console):
   add the property `cadenceiqcycling.com` (Domain property), copy the TXT record it gives you,
   add it in Cloudflare → DNS, wait until Search Console says Verified. Use the same Google
   account that owns the Cloud project (or add that account as an owner of the property).
2. **Google Auth Platform → Branding** (console.cloud.google.com, project CadenceIQ):
   - App name: `CadenceIQ` (exactly as on the home page).
   - User support email and developer contact: the project's own address (hello@ works, since it
     forwards to you).
   - App logo: optional, and adding one also triggers brand review; leave it empty to keep the
     review shorter, or upload the 120 × 120 px mark from `public/` if you want it on the consent
     screen.
   - Home page `https://cadenceiqcycling.com`, privacy `https://cadenceiqcycling.com/privacy`,
     terms `https://cadenceiqcycling.com/terms`; authorized domain `cadenceiqcycling.com`.
3. **Data Access**: only `.../auth/calendar.readonly`. Remove any other scope you may have added
   while testing; every extra scope needs its own justification.
4. **Check the pages are live** and that `/privacy` shows the **Google Calendar** paragraph
   (under "Who can see it") ending with the Limited Use sentence. The home page must say what the
   app does without signing in (it does: the landing page).

## 2. The demo video

Google wants a short video (2–4 minutes is plenty) uploaded to YouTube as **Unlisted**, showing
the real app on the real domain, in English. Record the screen with QuickTime (File → New Screen
Recording) on the Mac. Use your own test account and your own calendar; don't show anyone else's
events or email. Before recording, disconnect Google Calendar in Settings so the connect flow
starts from the beginning.

**Script (say it or put it on screen as captions):**

1. *Home page.* Open `https://cadenceiqcycling.com`. "This is CadenceIQ, a training app for
   cyclists. It plans each day's training around the rider's free time." Scroll briefly; click
   Privacy in the footer and scroll to the Google Calendar paragraph. "Our privacy policy says
   what we read from Google Calendar and includes the Limited Use statement."
2. *Sign in.* Sign in with your test account (cut the email step if you like).
3. *Start the connection.* Avatar menu → Settings → Connections → Calendars → **Connect** on
   Google Calendar. "The rider connects Google Calendar from Settings."
4. *Google's consent screen.* Let it load fully and **pause on it**: the app name CadenceIQ, the
   permission "See and download any calendar you can access using your Google Calendar", and the
   address bar. **Click the address bar so the full URL shows, including `client_id=`** (Google
   checks it matches the project). Choose your account and Allow.
5. *Back in the app.* The Calendars row says Connected. "CadenceIQ only reads the calendar; it
   never adds, changes or deletes events."
6. *Where the data is used.* Go to the Overview (Athlete → Overview) and open the day's check-in
   / schedule. Show that today's busy events appear as blocks in the day, and that the calendar
   view shows booked hours on each day for the next week. "We read today and the next 7 days of
   events that make the rider busy, to show when they're free and fit the workout around it.
   Only the rider sees them."
7. *Disconnect.* Settings → Connections → Google Calendar → **Disconnect** and confirm. "The
   rider can disconnect at any time; that deletes our tokens and revokes access at Google."
8. End.

Upload to YouTube → Visibility **Unlisted** → copy the link.

## 3. Submit

Google Auth Platform → **Verification Center** → Prepare for verification / Submit. Paste:

**Scope justification** (`calendar.readonly`):

> CadenceIQ is a cycling training app that plans each day's workout around the rider's free time.
> With the rider's permission we read their calendars, read-only, for today and the next 7 days,
> and use the start and end times (and titles, shown to the rider) of events that make them busy
> to show when they are free and to fit the day's training into a free window. Events marked
> free, declined events and all-day events are ignored. We never create, change or delete events.
> The data is shown only to the signed-in rider, is not shared with other users or third parties,
> is not used for advertising, is not sent to AI models and is not used to train them. A narrower
> scope does not work for us: we need events across every calendar the rider shows in Google
> Calendar (work, personal, shared) to know when they are busy, and the free/busy-only access
> would not let the rider see which commitment is which in their day. Riders can disconnect at
> any time in Settings, which deletes our tokens and revokes access.

*(If Google suggests `calendar.events.readonly` or `calendar.freebusy` as narrower: our server
lists the rider's calendars with `calendarList` to read events across all of them, which
`calendar.readonly` covers; switching to `calendar.events.readonly` alone would also need code
changes. Reply that you're happy to move to the narrower scope if they require it, and ask Claude
for that change.)*

**How the app uses the data / user-facing feature:** "Shows the rider's busy times in their daily
plan and fits the recommended workout into a free window (Overview and calendar screens)."

**Demo video:** the unlisted YouTube link.

**Anything else asked** (data storage, security): data is stored in Supabase (Postgres) with
row-level security so each rider reads only their own rows; OAuth tokens are encrypted at rest
(AES-256-GCM) and never sent to the browser; the app is served over HTTPS only.

## 4. After Google approves

1. **Audience → Publish app** (In production). The test-user list and the 7-day expiry go away.
2. Connect once yourself to check the consent screen no longer says "unverified".
3. Log it in `docs/security.md` section 8 (date, scope, approved) and tell Claude, who marks
   CIQ-265 done and updates `docs/deploy.md`.

If Google asks for changes (wording on the home page, the privacy policy, a new video), paste
their message to Claude: it's data to act on, and the app-side changes come back as a pull request.
