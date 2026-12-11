# Landing page handoff (owner, 2026-12-11)

These are the design files for the public landing page: the portal's front door, where riders sign up, pay and launch the app. They are the reference for these backlog stories:

- CIQ-41: landing page
- CIQ-95: sign-up
- CIQ-42: billing
- CIQ-96: account home

Nothing here is served by the app yet.

- `design/landing-reference.dc.html` is the page design. It needs its design-canvas runtime (`support.js`, not included) to render, so read it as a reference for layout, copy and colours rather than open it in a browser. Its "Sign in" links were changed from the hosted address to `/athlete`.
- `brand/wordmark.png` is the full logo on a light background, and `brand/wordmark-white.png` is the version for navy. `brand/emblem-white.png` is the mark alone, for navy. All are 2006 or 386 px wide PNGs with transparency. CIQ-69 redraws them as SVGs using `tokens.css`.

**Building CIQ-41 from it:** the copy must match what the app does when it ships, as the story's acceptance criteria say. The coach chat is off until CIQ-75, Garmin and Zwift arrive through Strava, and the example numbers are an illustration.
