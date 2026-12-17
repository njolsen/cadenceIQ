# Plans and tiers

CadenceIQ has three tiers: **Free**, **Base** and **Peak**. What each includes and costs is
CIQ-156 (Free agreed 2026-12-14: no AI beyond 3 questions a month); this page records how a
rider gets a tier and the owner's decisions about it.

## How a rider's tier is decided (CIQ-157)

- Grants live in the `entitlements` table: one row per rider per source (`beta`, `owner`,
  `billing`), with a tier and optional start and end dates. Only the server (service key) writes
  it; a rider reads their own rows.
- The tier in force is the highest grant that has started and not ended (`currentTier()` in
  `src/lib/tiers.js`). No grant, or every grant ended, = **Free**. A grant ending never deletes
  anything the rider saved.
- Feedback records the sender's tier at the time (set by the database from their grants).

## Beta testers (CIQ-159)

- Every tester gets **Base** as a beta grant when they're invited or sign up during the beta,
  ending when the beta ends: **August 31, 2027** (`BETA` in `src/lib/tiers.js`; the beta runs
  Apr–Aug 2027). Testers who existed on 2026-12-17 were given the same grant by migration.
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
| 2026-12-14 | Beta testers use the middle and upper tiers to get the most testing in: Base free, Peak for the most involved |
| open | **What testers get after the beta** (e.g. a free year of Base). Until decided, beta grants end on August 31, 2027 and testers drop to Free |
