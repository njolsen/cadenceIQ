# Smart trainers: the test plan and what we know per brand

CadenceIQ's ride view drives trainers over Bluetooth with the standard Fitness Machine Service
(FTMS). Every brand that speaks FTMS should work, but trainers differ in how fast ERG reacts, what
they do after Stop, and how many connections they allow. This page holds the plan beta testers
follow (CIQ-203) and what we learn, brand by brand.

## For testers: ride the trainer test

You need Chrome or Edge on a computer, or Chrome on Android (Safari can't use Bluetooth yet), an
FTP in your profile, and about 30 minutes.

1. **Close Zwift and any other trainer app.** Most trainers take only one Bluetooth connection at
   a time, so another app holding it means CadenceIQ can't see the trainer.
2. In CadenceIQ, open the **Calendar** tab and press **Free ride**.
3. Press **Trainer test** in the box under the title. The ride view switches to the test.
4. Connect your trainer (and a power meter or heart-rate strap if you have one) and press **Start ride**.
5. Ride it as it comes: ERG holds the watts, so you don't need to push or hold back. It is:
   - an 8-minute warm-up
   - 5 sprints of 15 seconds at 150% of FTP, each with 45 seconds easy after
   - 8 minutes steady at 75%
   - a ramp from 60% to 110% in 1-minute steps
   - a 5-minute cool-down
6. At the end, the **Trainer test** card shows how ERG did on each part. Add a line on how it felt,
   then press **Send the report**. Feedback opens with the report written out. Check it and press
   **Send**.

If something goes wrong part-way (the trainer drops out, ERG stops holding, the page freezes),
press Feedback right then and say what happened. That's worth more than finishing the test.

## What the report measures

`lib/ride/trainerTest.js`, numbers in `TRAINER_TEST`:

- **In range:** the share of seconds within ±5% or 10 W of the target, the same rule as a ride's
  steps (`lib/ride/stepAnalysis.js`). Not judged on the sprints, which are mostly the climb up.
- **Settles in:** the median seconds from a step's start until 3 seconds in a row are in range.
  On the sprints only the steps up count. Good is 8 s or less on sprints and 6 s or less elsewhere.
- **Overshoot:** the furthest past the target in a step's first 10 seconds, once it got there.
  Good is 15% or less.
- **Dropouts:** how often the trainer's connection went during the ride, and for how long.

Every ride done in the ride view keeps the trainer's name, what it says it takes (ERG, gradient,
resistance, spin-down, commands) and its dropouts in `activities.raw.trainer`, so a problem can be
traced to a brand without asking the rider.

## Known quirks and what the code does about them

These come from the FTMS specification and from building the player. A brand's own behaviour moves
into the table below once a tester has ridden it.

| Quirk | What CadenceIQ does |
|---|---|
| One Bluetooth connection at a time (most trainers) | The test plan and the connect error ask the rider to close other apps first |
| The trainer keeps holding the watts after Stop | Letting go sends a flat road in simulation mode, else zero resistance, else a reset, retried until it's done (CIQ-245) |
| The trainer refuses a command, or forgets who is in control | Asks for control again and re-sends; the ride view re-sends the target every `RIDE.ERG_RESEND_MS` and says when the trainer won't take ERG (CIQ-209) |
| ERG lags behind a step change | The next step's watts go out `RIDE.ERG_LEAD_S` early (CIQ-199) |
| The trainer's power reads differently from a power meter | Power match adds the gap to ERG's target (CIQ-202) |
| The trainer drifts and asks for a spin-down | Calibration from Trainer and sensors, and a ride notice when it asks (CIQ-202) |
| The trainer doesn't support a mode | Only the modes it lists in its FTMS features are offered |

## Brands ridden

The story asks for at least 3 brands ridden end to end before public launch.

| Brand and model | Ridden | ERG | Notes |
|---|---|---|---|
| Wahoo KICKR MOVE (the owner's) | Yes: planned workouts of 90–150 minutes in Chrome, with a heart-rate strap, December 2026 | In use; not yet measured with the trainer test | ERG off didn't let go at first (fixed for all trainers, CIQ-245). These rides predate the trainer details kept on each ride; the next one records them |
