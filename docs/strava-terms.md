# Strava's API terms: how CadenceIQ meets them (CIQ-40)

Checked on 12 December 2026 against Strava's API Agreement (effective 1 June 2026),
API Policy and Brand Guidelines (revised 29 September 2025). The pages themselves
(strava.com/legal/api, strava.com/legal/api_policy, developers.strava.com/guidelines)
could not be opened from the build environment, so this was checked against what
Strava's own announcements, support articles and developer forum quote from them.
**Before beta (CIQ-40's Whoop half is the owner's anyway), the owner should read the
three pages once and tick the open questions below.**

## The rules and where the app meets them

| Rule | How CadenceIQ meets it |
|---|---|
| A rider's Strava data is shown **only to that rider** (Nov 2024 update). | Every table is own-rows-only (RLS). Strava rides are never shown to other riders: Social (CIQ-55) shares no rides at all, only a group member's first name, last initial, photo, events and races they opt to share. The owner's views (testers, sync health) show no ride data. |
| Strava data may **not be used in AI models** or similar (ingestion into a model's context included). | The coach's lookups drop `source = 'strava'` rides in the query and again in code, recompute fitness without them, and merge nothing with a Strava copy (`server/coachData.cjs`, proven by `server/coach.test.js`). The weekly review runs the same lookups on the server. The Overview's AI story sends only `storyFacts()`, and every line built from rides keeps the rules wording. Build my plan's prompt holds only what the rider typed (ride numbers are hints beside the questions, never in the prompt). The coach is off today (CIQ-75). |
| **Delete** a rider's Strava data when they end the app's access. | Settings → Connections → Disconnect deletes every `activities` row with `source = 'strava'` (and with them the segment results kept in `strava_extras`, CIQ-117), then the tokens, then revokes the access at Strava (`disconnectStrava()` in `server/strava.cjs`; a failed delete keeps the tokens so it can be retried). If the rider removes CadenceIQ in Strava's own settings, the next nightly sync gets the refresh token refused and does the same (`forgetStrava()` in `server/jobs/sync.cjs`). Fitness in `daily_metrics` is recomputed from what's left on the next app load or nightly run. Deleting the account deletes everything. |
| A link back to Strava data says **"View on Strava"** exactly, legibly, and looks like a link (bold, underline or Strava orange). | A ride from Strava (or one merged with a Strava copy) has a bold, underlined **View on Strava** link to `strava.com/activities/<id>` in its ride detail (`ActivityDetailModal.jsx`, `lib/strava.js`). |
| Attribution ("Powered by Strava" / "Compatible with Strava") is **optional**; if shown, the official logos, unmodified. | CadenceIQ shows no Strava logos. Strava is named in plain text only ("Rides from Strava", "Comes through Strava"). |
| Don't suggest the app is **made or endorsed by Strava**; don't use Strava in the app's name. | The name is CadenceIQ; the terms page says Strava, Whoop, Google and BikeReg are separate services that don't make or endorse it. |
| The **Connect with Strava** button, when used, links to Strava's OAuth authorize URL. | Connect goes to `https://www.strava.com/oauth/authorize` (`getAuthUrl()`). The button is the app's own "Connect" button, not Strava's artwork: see open question 2. |
| Ask only for the access needed. | `read,activity:read_all` (private rides count toward training load) and `activity:write` (CIQ-208: rides done in CadenceIQ's ride view are uploaded to the rider's own Strava, nothing else is written); the callback refuses a connection without activity access, and the granted scope is kept with the connection, so a rider who unticks write just isn't offered uploads. |
| Stay within rate limits. | 100 requests / 15 min and 1,000 a day per app; a 2-year import is a few pages of 200, the nightly job one or two per rider. Segment results (CIQ-117) cost one detailed-activity call per ride, made only when the rider opens a ride from the last 90 days, saved on the ride's row (asked again hourly only on the ride's first day, while Strava is still ranking it), and a rate-limited answer shows a note, never an error. |
| A new app may connect only as many athletes as its **capacity** on Strava's My API Application page (1 until upgraded; Strava shows "Limit of connected athletes exceeded" on its own page past it). | Raised to 10 on 14 December 2026 (CIQ-139). The server's `STRAVA_ATHLETE_LIMIT` holds the same number: once that many riders are connected, the others see Garmin and .fit upload instead of Connect (CIQ-140, `server/stravaCapacity.cjs`). Raise both together. |
| Standard-tier access needs an **active Strava subscription** for apps under 10,000 users (2026). | The owner's developer account; nothing in the code. |

## Decided: a rider's own Strava archive (CIQ-148)

Owner decision, 2026-12-17: rides a rider brings in from Strava's "Download your data" archive
are the rider's own files, not data from Strava's API, so they're saved as ordinary uploads
(`source = 'upload'`) and treated like any uploaded .fit file, the AI coach included. Only the
ride files are read (opened in the browser, sent one at a time, not kept); the archive's photos
and other files are never sent.

## Uploads to Strava (CIQ-208)

A ride the rider does in CadenceIQ's ride view goes to their own Strava through the uploads API, as a FIT file built from the ride's recording (`server/stravaUpload.cjs`), marked as a trainer ride and named after the workout. Only the rider's own `source = 'cadenceiq'` rides can be sent (checked on the server), each once: the Strava upload and activity id are kept on the ride (`activities.raw.strava`) and cleared when the rider disconnects or revokes access. The ride is the rider's own data from CadenceIQ, so the CadenceIQ ride stays the record (and may go to the coach); the Strava copy that comes back with the next import is Strava data like any other and merges into it. A sent ride links with "View on Strava".

Rides that missed Strava (CIQ-210: the rider was connected before CadenceIQ could add rides, or a send failed) go on the next app load once Strava can take them, after the Strava import: the last 7 days, rides of 10 minutes or more, each tried once a day, and never a ride that overlaps one Strava already has (another device that recorded it and synced), so no second copy (`sendMissedRides()` in `services/indoorRideApi.js`, `ridesToSend()` in `lib/strava.js`). The ride view's setup says when Strava can't take rides yet, with Reconnect.

## Open questions for the owner

1. **How long Strava data may be kept.** A developer-forum reply says the agreement
   allows caching Strava data for only 7 days. CadenceIQ keeps 2 years of Strava rides
   in `activities` so the calendar, Analytics and fitness load at once. If the current
   agreement really says 7 days, Strava rides would have to be read live instead of
   stored (or the rides come from Garmin directly, CIQ-27). Check section 6 of the
   agreement, or ask developers@strava.com, before beta.
2. **The Connect button.** Older guidelines required Strava's own "Connect with Strava"
   button artwork for the OAuth flow; the current page reads as rules for when you use
   it. If it is still required, download the official button from
   developers.strava.com/guidelines (it couldn't be reached from here) and use it on the
   Strava row in Connections.
3. **Rides deleted in Strava.** Done in CIQ-97: Strava's webhooks (activity deleted, athlete
   deauthorized) remove the ride, or all the rider's Strava rides and tokens, within minutes,
   once the owner turns on Strava live updates (Settings → Admin → Beta testers). Each event is
   checked with Strava first, since Strava doesn't sign them. The nightly job stays the
   backstop for a revoked rider.
4. **Feedback screenshots.** The Feedback button sends a picture of the screen to the
   owner, which can show the rider's Strava rides. It's the rider's choice (they can untick
   the picture), but if Strava reads "only to that rider" strictly, leave the picture out
   on screens with rides.

## Routes (CIQ-336)

An outdoor Strava ride keeps its route (Strava's summary line) so the rider sees a map of their own ride. It is shown only to them (`ride_feed()` gives others no Strava ride and borrows no Strava route for them), never sent to AI, and deleted with the Strava rows on disconnect.
