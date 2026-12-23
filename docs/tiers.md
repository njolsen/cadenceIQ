# Plans and tiers

CadenceIQ has three tiers: **Free**, **Base** and **Peak**. This page records what each includes
and costs (CIQ-156), how a rider gets a tier, and the owner's decisions about it.

## What each tier includes (CIQ-156)

The list lives once in code: `FEATURES` and `PRICES` in `src/lib/tiers.js` (`includes()`,
`limitFor()`, `tierFor()`). This table is written from it; `tiers.test.js` checks that every
feature here is named in it, that limits only grow from Free to Peak, and that nothing in Free
calls AI beyond the 3 questions. A new rider-facing feature is placed in a tier when its story is
done (CIQ-165) and added to both.

- **Free: train on your own.** Everything that runs without AI, so a Free rider costs only hosting.
- **Base: your coach every morning.** $12 a month or $99 a year.
- **Peak: coached for race season.** $22 a month or $199 a year.

| Feature | Free | Base | Peak |
|---|---|---|---|
| Readiness score, with the formula written out | Yes | Yes | Yes |
| Today's choices and the coach's take, in CadenceIQ's own words | Yes | Yes | Yes |
| Training calendar and workout builder | Yes | Yes | Yes |
| Ride your workouts in Zwift or on a Garmin | Yes | Yes | Yes |
| Ride indoors with your trainer, in CadenceIQ | Yes | Yes | Yes |
| Every connection: Garmin, Zwift, Whoop, Apple Watch, Oura, calendars, ride files and your history | Yes | Yes | Yes |
| Analytics: load, performance, health and the journal · days of history | 90 | Unlimited | Unlimited |
| Season, races and the season plan | Yes | Yes | Yes |
| Upload your own plan | Yes | Yes | Yes |
| Build my plan: CadenceIQ builds it from your answers | Yes | Yes | Yes |
| Build my plan: a ready-made prompt for your own AI chat | Yes | Yes | Yes |
| Time off: sick or injured, the plan works around it | Yes | Yes | Yes |
| My Garage: bikes, parts, wear and fits · bikes | 2 | Unlimited | Unlimited |
| A weekly email of parts to replace | Yes | Yes | Yes |
| Social: groups, events and the group feed | Yes | Yes | Yes |
| Ask the AI coach · questions a month | 3 | 100 | 150 |
| The morning's call worded by the AI coach | — | Yes | Yes |
| A written review of every week | — | Yes | Yes |
| AI reads any plan file, or builds your plan · plans a season | — | 2 | Unlimited |
| What the coach remembers about you | — | Yes | Yes |
| Race-day form forecast | — | Yes | Yes |
| Target fitness for your goal race, and the path to it | — | Yes | Yes |
| Did that upgrade make me faster? A guided test | — | Yes | Yes |
| Stronger AI models for the coach and your plans | — | — | Yes |
| The coach adapts your plan as the weeks go (coming) | — | — | Yes |
| Race-day strategy (coming) | — | — | Yes |
| Early access to new features | — | — | Yes |

AI allowances are checked against cost: a rider who uses the whole allowance should cost under
20% of the price in AI (Base about $2.40 a month, Peak about $4.40). Chat starts on the small
model and hands over to the bigger one when needed (CIQ-153); Peak's stronger models and the
per-tier checks are below (CIQ-160). The gate (below) is CIQ-158; the comparison riders see is
CIQ-161 (below). Billing is CIQ-42.

## Waiting for the owner: features built since 2026-12-19 (CIQ-165)

Claude's proposal. Nothing here is in `FEATURES`, on the comparison riders see or behind the gate
until the owner says yes.

| Feature | Proposed | Why |
|---|---|---|
| Ride analysis: step by step, the power curve, routes and the ride page | Free | A rider's own numbers |
| Social: ride feed, friends, group rides, scoring and the scoreboard | Free | Only worth something if everyone in a group can use it |
| The Overview's week cards, morning check-in and recovery rings | Free | The daily screen |
| PT and mobility, dragging and clearing on the calendar, plan settings at upload | Free | Part of the calendar and plan upload already in Free |
| My Lab: keeping lab tests and reading reports | Free | No AI, small files |
| My Lab: the lactate and critical power tests, and lab-based fueling while riding | Base | Guided testing is coaching, and worth paying for |
| The trainer test | No tier | A beta tool |

### Indoor rides at scale (CIQ-206)

Storage and server cost of the ride view, worked out 2026-12-23. The figures, with inputs to
change, are on the budget sheet's **Indoor rides** tab.

- A recorded hour is about 17 KB (power, heart rate, cadence, step, target each second, gzipped;
  measured on a simulated ride), plus about 2 KB of database row per ride.
- Heavy use (five 75-minute rides a week, all year) kept for 3 years: 18 GB of files at 1,000
  riders and 88 GB at 5,000, inside Supabase Pro's 100 GB. Even charged per GB it would be about
  $0.001 per rider a month.
- Realtime: none. The trainer talks to the browser over Bluetooth; nothing streams through the server.
- The one limit to watch is the weekly backup, which downloads every file each time: at 5,000
  heavy riders that passes Pro's 250 GB of monthly downloads (CIQ-263).

**Decided 2026-12-23 (owner):**

- Free riders ride indoors in CadenceIQ with no limit. No AI is used or run on those rides: the
  coach's lookups leave a Free rider's CadenceIQ rides out (`server/coachData.cjs`).
- A limit on Free indoor rides may come later.
- Paid plans should pay for the extra database space. At these costs one Base subscription covers
  the storage of thousands of Free riders' indoor rides.
- Beta testers have Base, so nothing changes for them.

Every ride's second-by-second detail is kept on every tier for as long as the account exists. Look
again past 5,000 riders or 50 GB of recordings. If group workouts or riding a route's profile are
built, the proposal is Base.

### Listed today but no longer in the app

The Overview was rebuilt (CIQ-234), and these rows in `FEATURES` (and the landing page's example of
three choices) still describe the old one (CIQ-258):

- **Readiness score, with the formula written out** (Free): the score is no longer shown.
- **Today's choices and the coach's take** (Free): replaced by the today bar, which offers a swap
  only when fatigue is off the rider's normal.
- **The morning's call worded by the AI coach** (Base): the app no longer asks for it.

## AI allowances and models by tier (CIQ-160)

- **Allowances, checked on the server before every call** (`allowanceLeft()` in
  `server/coachLimits.cjs`, numbers from `limitFor()`, never typed twice), together with the
  owner's daily cap and monthly limit:
  - Ask the AI coach: questions a **calendar month** (UTC): Free 3, Base 100, Peak 150.
  - AI plans (read a file, or build one): a **season**, counted since the rider's current season
    started, at most a year back (no season: the last year): Base 2, Peak no limit.
  - The morning's wording and the weekly review have none: one a day, one a week.
  - A call that wrote nothing (it failed before Claude answered) isn't counted.
- **At the limit** the route answers 429 `reason: 'allowance'` with when it comes back. The coach
  panel says so, shows the meter and which plan has more (Compare plans), and points to the
  Overview's rules-written coach's take, which keeps working. Build my plan and Upload my plan say
  the same for AI plans; CadenceIQ's own Build my plan and Copy prompt still work.
- **What the rider sees:** Settings → Your AI allowance (questions left this month, AI plans left
  this season, also while the coach is off) and the coach panel's meter (`AllowanceMeter.jsx`,
  words from `lib/aiAllowance.js`).
- **Models:** Free and Base run every job on `JOBS` (story Haiku, chat Haiku first then Sonnet,
  review and plans Sonnet). Peak (and the owner) gets Opus 5.5 for the chat's hand-overs, the
  weekly review (also overnight) and plans (`TIER_JOBS`, each with a `PEAK_*_MODEL` setting); the
  chat still starts small and the morning's wording stays on Haiku. Which jobs get the stronger
  model is Claude's proposal for 'stronger model' (2026-12-19); the owner confirms or changes it.
- **For the owner:** every `coach_usage` row records the tier; Settings → Admin → AI spend this
  month shows calls, riders, cost and cost per rider for each plan, and Peak's models.
- The costs per plan are estimates until CIQ-152 measures them on real samples.

## How a rider's tier is decided (CIQ-157)

- Grants live in the `entitlements` table: one row per rider per source (`beta`, `owner`,
  `billing`), with a tier and optional start and end dates. Only the server (service key) writes
  it; a rider reads their own rows.
- The tier in force is the highest grant that has started and not ended (`currentTier()` in
  `src/lib/tiers.js`). No grant, or every grant ended, = **Free**. A grant ending never deletes
  anything the rider saved.
- Feedback records the sender's tier at the time (set by the database from their grants).

## The comparison riders see (CIQ-161)

**Hidden since 2026-12-23 (owner), to come back before going live (CIQ-261):** `SHOW_PRICING` in
`src/lib/tiers.js` is `false`, so no prices, no Plans on the landing page and no Compare plans on
the account home or behind a lock. The gate and the AI allowances still apply. Before turning it
on, fix the outdated rows (CIQ-258) and settle the tiers proposed above (CIQ-165).

`src/components/PlanCompare.jsx` draws Free / Base / Peak from `FEATURES`, `PRICES` and `TIERS`
in `src/lib/tiers.js`, so nothing is typed twice: a card per plan (tagline, `priceLine()`, what
starts at that plan from `tierHighlights()`), the beta note, and **Compare every feature**, a table
built with `compareCell()`. Anything with `coming` is marked Coming. It shows on the landing page
(`#plans`, `sections/landing/LandingPlans.jsx`), on the account home under Your plan (`#plans`,
with the rider's own plan marked) and behind every lock (Compare plans → `/account#plans`). The
words say only what the app does today; a feature that isn't built stays `coming` until it is.

## The gate (CIQ-158)

One check, two places, both reading `FEATURES` in `src/lib/tiers.js`:

- **The server enforces it** (`server/tierGate.cjs`): `requireFeature(key)` sits in front of every
  AI route (`/api/coach/ask` coachChat, `/api/coach/story` aiStory, `/api/coach/review`
  weeklyReview, `/api/plan-ai/read` and `/build` aiPlans). It reads the rider's grants and
  `app_admins` with the service key; a tier without the feature gets 403 `{ code: 'tier', feature,
  needs }`, and a plan it can't read gets 503 (it never guesses Free or Peak). The overnight weekly
  reviews skip riders whose plan has no written reviews. Admins count as **Peak**; with no database
  (local only) everything is allowed. View as never reaches the server.
- **The browser shows it** (`TierProvider` in `src/context/TierContext.jsx`, loaded once around
  the signed-in app; `useTier()`, `useFeature(key)` → `{ ready, can, limit, needs }`): nothing is
  locked or unlocked until the tier is known; if it can't be read the screen stays open (the server
  still checks every AI route). A locked feature shows `components/Locked.jsx`: what it does (the
  feature's `blurb`), "Part of Base" (or "More in Base" for a Free limit) and **Compare plans**
  (`/account#plans`, CIQ-161).
- Features written straight to the database through RLS (garage, coach memory, target CTL,
  upgrade tests) are gated in the browser only: the data is the rider's own, and going down a tier
  must never take it away.

What's locked where:

| Feature | Locked | Stays, on every plan |
|---|---|---|
| aiStory | the AI's wording is never asked for | the rules wording; a story already saved |
| weeklyReview | Write this week's review | the week's numbers; reviews already written |
| aiPlans | Build it for me, Let AI read it | Build my plan (CadenceIQ's own), Copy prompt, upload |
| coachMemory | adding a fact | the list, deleting |
| raceForecast | the projected form in My Races and the season plan strip | the Overview's race line and Push yourself's block (safety) |
| targetCtl | setting or changing it | a path already set, on the plan bar and Analytics → Load |
| upgradeTest | setting up or editing a test, ticking runs | a test already set up and its answer; Remove |
| garage (Free: 2) | Add bike and Restore at 2 bikes | bikes past the first 2, read-only, with their wear; Retire |
| analytics (Free: 90 days) | the 6M and 1Y ranges | 4W, 12W and the Journal's last 90 days; every ride stays saved |

Nothing inside the readiness score, today's choices, time off or anything about safety is ever locked.

## Beta testers (CIQ-159)

- Every tester gets **Base** as a beta grant when they're invited or sign up during the beta,
  ending when the beta ends: **August 31, 2027** (`BETA` in `src/lib/tiers.js`; the beta runs
  Apr–Aug 2027). Testers who existed on 2026-12-17 were given the same grant by migration.
- **After the beta (CIQ-197):** every tester also holds a second grant, source `thanks`: Base from
  the second the beta grant ends to **August 31, 2028** (`BETA.thanks`, `betaGrants()`). A Peak
  tester stays on Peak until their beta grant ends, then has Base for the year (the highest grant
  in force wins). It's given with the beta grant at invite or sign-up, only while the beta is on;
  testers who existed on 2026-12-19 got it by migration. Dropping a tester to Free in the Testers
  card removes only the beta grant, so the thank-you year stays. The account home says
  "Then Base: thank-you year for beta testers, until August 31, 2028".
- The owner raises closely involved testers to **Peak** (or drops one to Free) in Settings → Beta
  testers, with the grant's last day. The card shows, for the last 30 days, the days each tester
  opened the Overview and the feedback they sent: counts only, never their training data.
- **View as:** the owner can see the app as Free, Base or Peak in their own browser tab (Settings
  → Beta testers). It changes nothing for anyone else, and any gate the server enforces (CIQ-158)
  reads the real grant.
- Until a screen exists for other grants, `owner` grants are added with SQL in Supabase, e.g.
  `insert into entitlements (user_id, tier, source, ends_at) values ('<id>', 'peak', 'owner', '2027-12-31');`

## Owner decisions

| Date | Decision |
|---|---|
| 2026-12-14 | Three tiers, more AI the higher the tier; Free with no AI beyond 3 coach questions a month (Free riders upload their own plan or copy the prompt; AI doesn't build it for them) |
| 2026-12-14 | Beta testers use the middle and upper tiers to get the most testing in: Base free, Peak for the most involved |
| 2026-12-19 | Prices: Base $12 a month / $99 a year, Peak $22 / $199 |
| 2026-12-19 | Coach chat: 100 questions a month on Base, 150 on Peak (stronger model, small model first) |
| 2026-12-19 | Features built since 2026-12-14: Build my plan by CadenceIQ's rules, time off, the group feed, Apple Watch and Oura in Free; target CTL and the upgrade test in Base |
| 2026-12-23 | Free rides indoors in CadenceIQ, with no AI on those rides; a limit may come later. Paid plans pay for the extra database space |
| 2026-12-19 | **After the beta, testers get a free year of Base** (to August 31, 2028), built in CIQ-197 |
