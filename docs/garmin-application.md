# Garmin Connect Developer Program: application draft (CIQ-27)

This is a draft for the owner to submit. Garmin's form has to be filled in by the person or company that owns the app. Copy each answer into the form. Fill in everything marked **[OWNER]** first, both here and in `PRIVACY.md`.

> **Unverified program details**
>
> Garmin's pages couldn't be read from the environment that wrote this draft. The details below come from search results, so check them on [Garmin's form](https://www.garmin.com/en-US/forms/StarterGarminConnectDeveloperAccess/) before submitting.
>
> - The program reopened to new applicants on 21 Oct 2026, after a pause of about seven months.
> - The form asks for:
>   - a privacy policy URL;
>   - the business model;
>   - expected users in the next 12 months;
>   - every contractor, host or vendor that will process, analyze or store Garmin data.
> - Tiers:
>   - **Starter:** push delivery only, up to 1,000 connected users.
>   - **Enterprise:** push or ping/pull delivery, unlimited users, on request.
> - Approval reportedly takes days to weeks. Applying as a company, from a company-domain email, is said to help.

## Before you submit

1. **Decide: apply as an individual or as a company.** Garmin reportedly prefers a legal entity. If you plan a company (e.g. an LLC) before the public launch, consider forming it first, or apply now as an individual and move the app over later. Your call: record it in CIQ-27.
2. **Fill in the privacy policy.** Replace `[OWNER / LEGAL NAME]` and `[PRIVACY CONTACT EMAIL]` in `PRIVACY.md` and merge it. Its public URL is <https://github.com/njolsen/cadenceIQ/blob/main/PRIVACY.md>. Move it to the app's own domain when there is one.
3. **Use a dedicated contact email**, ideally on a domain you own, not a personal inbox.

## Form answers

**Application / product name**
CadenceIQ

**Applicant (individual or company), contact name, email, country**
[OWNER]

**Website**
[OWNER: a domain if you have one; otherwise the GitHub repository]

**Privacy policy URL**
https://github.com/njolsen/cadenceIQ/blob/main/PRIVACY.md

**App description**
CadenceIQ is a training platform for self-coached cyclists. It combines completed rides with recovery data to show:
- daily readiness;
- training load (TSS, and fitness, fatigue and form);
- a training and racing calendar with structured workouts;
- performance trends;
- bike and component wear based on miles ridden.

Garmin data would supply the rider's completed activities (rides and other workouts), and optionally daily health summaries (sleep, HRV, resting heart rate, stress), for those features. CadenceIQ is a web app (React frontend, Node server, PostgreSQL database).

**APIs requested**
- **Activity API (primary):** completed activities with summary metrics (duration, distance, elevation, heart rate, power, cadence, calories) and the activity file, so training stress can be calculated from power.
- **Health API (secondary):** daily summaries, sleep, HRV and resting heart rate, for the readiness score.
- **Training API (later, optional):** push planned structured workouts to the rider's device.

**How the data is used**
Only to show the rider their own training and recovery inside CadenceIQ. The data is:
- not sold;
- not shared for advertising;
- not used to train AI or machine-learning models;
- not shown to other users unless the rider chooses to share an activity, which is a planned social feature.

**Data storage and third-party processors**

| Processor | What it does | Where |
|---|---|---|
| Supabase (on AWS) | Database and authentication | United States, us-east-1 |
| GitHub | Source code hosting; GitHub Actions runs the daily sync job | GitHub's infrastructure; logs contain no personal data |
| Production web host | [OWNER: not chosen yet, e.g. Vercel, Fly.io or Render. Add it here and in `PRIVACY.md` before launch] | — |

**Security**
- OAuth tokens are stored server-side, in a table that only the service key can read. The browser never sees them.
- Row-level security limits every user to their own rows.
- All traffic uses HTTPS.
- Secrets are kept out of the public repository.

**Business model**
- **Now:** free, personal project in a proof-of-concept phase (Dec 2026 – Mar 2027).
- **Next:** invite-only beta for 5–10 riders (Apr – Aug 2027).
- **Target:** a public launch in Dec 2027, planned as freemium with an optional paid subscription [OWNER: confirm].
- No advertising.

**Expected users in the next 12 months**
About 10 during the beta, and up to a few hundred after the public launch. Well within the Starter tier's 1,000-user limit.

**Delivery**
Push notifications to a CadenceIQ server endpoint (to be built after approval). Rides will be stored on arrival and deleted when Garmin sends a deregistration or user-permission change.

**Deletion and user control**
- Riders can disconnect Garmin in Settings at any time.
- Deregistration and permission-change notifications from Garmin will be handled by removing the tokens and the data Garmin requires us to remove.
- Account deletion removes all of a rider's data within 30 days.

## Today vs. after approval

CadenceIQ currently reads Garmin through an unofficial login library (`api/garmin.cjs`) as a stopgap for the owner's own account. Once approved, that will be replaced by the official OAuth and push integration, and the unofficial login removed. Track that as a new story.
