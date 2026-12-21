# Security policy

CadenceIQ holds riders' health and training data, so we take reports seriously.

## Reporting a vulnerability

Please report it privately, never in a public issue, pull request or discussion:

- **GitHub:** the repository's **Security → Report a vulnerability** (private vulnerability reporting), or
- **Email:** hello@cadenceiqcycling.com (also listed in `/.well-known/security.txt` on the site).

Include what you found, how to reproduce it and what it could expose. Please don't access,
change or keep other people's data while testing, and give us a reasonable time to fix it
before sharing anything.

We aim to reply within 3 working days and to tell you when it's fixed.

## Scope

The app at https://cadenceiqcycling.com and this repository. Third-party services we use
(Supabase, Vercel, Strava, Garmin, Whoop, Google, Cloudflare) have their own programmes.

## How we handle security

`docs/security.md` is the standard: accounts and 2FA, secrets, data classes, processors,
retention, incident response and a log of configuration changes.
