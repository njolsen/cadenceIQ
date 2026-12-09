# CadenceIQ Privacy Policy

_Last updated: December 9, 2026_

CadenceIQ is a cycling training app. It reads your rides and recovery data so it can show your training load, readiness and progress. This policy explains what CadenceIQ collects, where it is kept, who can see it, and how to remove it.

CadenceIQ is run by **[OWNER / LEGAL NAME]** ("we"). Questions or requests: **[PRIVACY CONTACT EMAIL]**.

## What we collect

**What you enter**
- Your email address (to sign in), name, location, profile photo, FTP, weight and heart-rate/power zones.
- Your season, races, planned workouts, daily schedule (wake and bed times, time blocks, stress or injury notes), and your bikes, components and bike-fit measurements.

**From services you choose to connect**

| Service | What we read |
|---|---|
| Strava | Your activities: date, start time, duration, distance, elevation, heart rate, cadence, power, calories, activity type and the bike used, plus your name. |
| Garmin Connect | Your activities, with the same fields as Strava. |
| Whoop | Recovery score, heart-rate variability, resting heart rate, sleep (duration, efficiency, performance, wake time), daily strain and workouts, plus your name. |
| Zwift, or .fit files you upload | The ride recorded in the file. |

**What we work out from it**
- We calculate training stress (TSS), intensity, fitness, fatigue and form, readiness, and component wear from the data above.

**What we don't collect**
- We don't use advertising or tracking cookies, analytics or ad networks.
- We don't read your contacts, location history or anything outside the services you connect.

## How we use it

We use your data only to run CadenceIQ for you: to show your calendar, charts, readiness and garage, and to keep them up to date.

**We do not:**
- sell your data;
- share it for advertising;
- use it to train machine-learning or AI models.

## Where it is kept, and who can see it

**Where it is stored**
- **Your account data** is stored in a Supabase (PostgreSQL) database hosted on Amazon Web Services in the United States (us-east-1).
- Every row is tied to your account. Database rules allow only you to read or change your own data.

**Connection tokens**
- Access tokens for connected services (Strava, Whoop, and Garmin once official access is approved) are stored where only CadenceIQ's server can read them. Your browser and other users can't.
- Your Garmin password is never stored: it is used once to sign in, and only the resulting session is kept.

**Daily sync**
- A scheduled job, run on GitHub Actions, refreshes your Strava activities and Whoop recovery once a day.
- Its logs record only whether each sync succeeded. They contain no personal data.

**Fonts**
- Fonts load from Google Fonts. Your browser contacts Google to download them.

We share your data only with these service providers, and only to run CadenceIQ, or when the law requires it.

| Provider | Role |
|---|---|
| Supabase / Amazon Web Services | Database and sign-in |
| GitHub | Code hosting and the daily sync job |
| Google Fonts | Fonts |

## Disconnecting a service and deleting your data

- **Disconnecting a service:** use Settings in the app to disconnect Strava, Whoop or Garmin. We stop reading the service straight away, and for Strava we also revoke our access at Strava. Data already imported stays in your account until you delete it.
- **Deleting your account:** email **[PRIVACY CONTACT EMAIL]** to delete your account and everything in it. We delete it within 30 days, including the data imported from connected services.
- **Getting a copy:** email the same address and we will send you your data within 30 days.
- **When a service tells us to delete data:** if a connected service tells us you have deauthorized CadenceIQ, or that data must be deleted, we delete it as that service requires.

## Retention

We keep your data while your account exists, so your training history stays complete. When you delete your account, we delete its data within 30 days.

## Security

- Data travels over HTTPS.
- Database access is restricted to your own rows by row-level security.
- Service secrets are kept out of the browser and out of our public source code.

No system is perfectly secure. If a breach affects your data, we will tell you promptly.

## Children

CadenceIQ is not meant for anyone under 16, and we don't knowingly collect their data.

## Changes

If this policy changes, we will update the date above. If the change is significant, we will tell you in the app before it takes effect.
