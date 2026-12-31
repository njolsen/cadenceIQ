// The privacy policy, terms and the health-data consent (CIQ-34), in plain language. One place
// for the words, so the pages, the consent screen and the version stay in step. Change
// POLICY_VERSION whenever what riders agree to changes: everyone is asked again on next load.
// Each section is { heading, text: [paragraphs] } or { heading, list: [items] } (or both).

export const POLICY_VERSION = '2026-12-31'
export const POLICY_DATE = 'December 31, 2026'

// Shown on the pages when set (VITE_CONTACT_EMAIL); otherwise riders use the Feedback button.
export const CONTACT_EMAIL = import.meta.env.VITE_CONTACT_EMAIL || ''

// Help with the app (CIQ-255: Wahoo's API Agreement asks for an easy-to-find support contact):
// a Cloudflare Email Routing forward to the owner (CIQ-104), shown in Settings, the landing
// page's footer and these pages.
export const SUPPORT_EMAIL = 'hello@cadenceiqcycling.com'

// Signed-in riders agree to the current version before using the app; local-only mode has no
// accounts and keeps everything on the machine, so it doesn't ask.
export const needsConsent = (profile, signedIn) => Boolean(signedIn) && profile?.consentVersion !== POLICY_VERSION

export const CONSENT_POINTS = [
  'CadenceIQ keeps your rides, your profile, and — if you connect Whoop, an Oura Ring, an Apple Watch or a Garmin watch — your recovery, heart-rate variability, resting heart rate and sleep, to give you training advice.',
  'Only you see your data in the app. It is never sold and never used for ads. Riders you approve as followers see your first name, last initial and photo, the events you post without a start location (with their routes) and who’s going, and your rides only if you turn sharing on: their time, distance and climbing and, as you set in Ride sharing, their title, route (hidden near where you start and finish), power and heart rate. An event you post with a start location can be found and seen by every signed-in rider. Your scoreboard points show only if you turn that on. While CadenceIQ is in beta, other beta testers and CadenceIQ’s owner see your first name, last initial and photo under Riders to follow. Heart rate and other health data are never shown unless you turn that on.',
  'You can disconnect an app at any time, and ask for everything to be deleted.',
]

export const PRIVACY = [
  {
    heading: 'Who we are',
    text: [
      'CadenceIQ is a training app for self-coached cyclists, run by one person (“the owner”) as a small, invite-only beta. “We” below means the owner.',
    ],
  },
  {
    heading: 'What we keep',
    list: [
      'Your sign-in email address and your password. The password is kept by Supabase only in a scrambled form (a hash) that can’t be turned back into it, so neither we nor anyone else can read it.',
      'Your profile: name, location, photo, FTP, weight, power zones, threshold and max heart rate, heart rate zones you set yourself, units, time zone, racing categories and USA Cycling license number — whatever you choose to enter.',
      'Your rides: time, duration, distance, climbing, power, heart rate, cadence, calories and which bike, from Strava, Garmin Connect, Wahoo, Zwift, Whoop and ride files you upload (.fit, .gpx or .tcx, one at a time or your whole history from Garmin Connect\'s or Strava\'s data export; rides from MyWhoosh and Rouvy come through these). An export file is opened on your device and only its ride files are sent to us, one at a time, to be read; we keep the rides, not the files. From Garmin Connect we also keep the name of the device that recorded the ride, and for an indoor ride the app that recorded it (Zwift, MyWhoosh or Rouvy). From rides that carry second-by-second power (Garmin Connect, Wahoo, .fit files and rides done in CadenceIQ), we keep your best power over 5 seconds and 1, 5, 8, 20 and 60 minutes, so an FTP test can be filled in for you and your power curve drawn. Rides you do in CadenceIQ’s ride view on a smart trainer: the ride’s numbers, the workout you followed, the names of the trainer and sensors you connected, what the trainer says it can do (ERG, gradient, resistance, calibration) and how often its connection dropped during the ride, the carbs you marked as eaten and the carb target for the ride, and its second-by-second power, heart rate, cadence and the workout step and target you were on (kept as a file in your own private folder, so you can download the ride as a .fit file). From Strava we also keep the segment results of a recent ride when you open it (its PRs, KOM / QOM, top 10s and Local Legends), deleted with your other Strava data.',
      'Where your outdoor rides went: from a ride file (.fit, .gpx or .tcx), Garmin Connect or Strava we keep the ride’s route, a simplified line of GPS positions (which can show where you live). No route is kept for indoor or virtual rides. A route from Strava is shown only to you, and is deleted when you disconnect Strava. Otherwise it isn’t shared unless you share your rides (see Who can see it), and then never near where a ride starts or finishes; it is never sent to an AI model. It’s in your data download and is deleted with the ride or your account.',
      'So a ride can be opened and looked at, we also keep a thinned copy of its recording (at most 500 points: time, distance, elevation, speed, power, heart rate, cadence and, outdoors, GPS positions) for rides read from a ride file. Rides recorded in CadenceIQ use their own recording, whose speed and distance are worked out from your power and weight. None is kept from Strava. Others see it only as described under Who can see it; it is never sent to an AI model, is in your data download and is deleted with the ride or your account.',
      'Health data, if you connect Whoop: daily recovery, heart-rate variability (HRV), resting heart rate, sleep, strain and calories burned. If you connect an Oura Ring: Oura’s daily readiness score, HRV, resting heart rate and sleep from your main sleep each night, and the day’s calories burned (read only; nothing else is read from Oura). If you connect an Apple Watch: what your own iPhone Shortcut sends from Apple Health each morning (HRV, resting heart rate, sleep and calories burned); nothing else is read from Apple Health, and Apple is not involved. If you use a Garmin watch through Garmin Connect and share health data with CadenceIQ there: each day’s resting heart rate and calories burned, last night’s sleep (hours, efficiency and Garmin’s sleep score) and last night’s average HRV; nothing else from Garmin’s health data is kept.',
      'Your days: wake and bed times, the commitments you add (and, if you connect Google Calendar or add a calendar by its link, the times and titles of the events for today and the next 7 days, saved on each of those days), how you slept, how your legs felt and your energy in the morning check-in, how stressed, injured or ill you said you felt (and, at the most serious level, your answers to a few questions about it, such as a fever or where an injury is, with the time off estimated from them, how you said you felt each morning while off, and whether you’ll keep or skip a race that falls in it), and the readiness and advice the app showed you (worked out from your training history, your wearable’s recovery against your usual, your calendar, your season plan, training plan and races, and what you said you felt).',
      'Your plans and calendar: races (and, if you add them, your results: place, field size, time and a note), season dates and season plan, workouts and training plans (with any target fitness you set for your goal race and the path to it, worked out from your fitness that day).',
      'Events you post: whether it’s a group ride, a ride or a race, its title, time, place, start location (a point on the map), description, link (a BikeReg link for a race), how hard it is and the likely speed if you say, its route if you add one, and who’s going. For group rides: the routes you add (from a .gpx file you choose, which your browser reads, or from one of your own rides, with everything near where it started and finished cut off first), the segments you mark on them and which ones score. For a group ride’s results, if you add your ride file: your time on each scoring segment and when you started it. The file is read to work those out and is not kept. Whoever posted the ride can take one of your times out of the results; those who see the ride see it marked as removed. Whether you show on the scoreboard (points worked out from those results).',
      'Groups, which the app no longer shows: if you were in one, we still keep which ones, the events posted in them and your reactions there.',
      'Ride sharing, if you use it: whether you share with your followers, what you show (route, how far around your start and finish is hidden, power, heart rate), which rides you’ve hidden, and the kudos and comments you give on rides.',
      'Deals and listings you post in Social → Feed: whether it’s a deal you found or something you’re selling, its title, what it is, brand, price (and the usual price), link, condition, the area you give, your note, who sees it, whether it’s sold, and when it was posted and leaves the list (30 days after posting or renewing), plus up to 4 photos you add to something you’re selling. Photos are shrunk in your browser before upload, which also takes out the location and camera details a phone photo carries. We never open or read the link. You can edit, mark sold or delete it at any time; deleting it deletes its photos.',
      'Reports you make on a deal: which deal, the reason you picked and any note you add, and when. While a deal is reported, CadenceIQ can see it and its photos to decide whether to remove it. Only you and CadenceIQ see a report: the rider who posted the deal is never told who reported it. If CadenceIQ removes one of your deals, the reason is kept with it and shown to you.',
      'Questions and answers you write on a deal: the deal, what you wrote (up to 500 characters) and when. You can delete your own at any time, and whoever posted the deal can delete any on it. They’re deleted with the deal and with your account.',
      'Following: who you follow or have asked to follow, who follows you or has asked to, who you’ve blocked, and your follow link’s code. Friendships made before following replaced them are kept too.',
      'Your answers to Build my plan, if you save them: goals, fitness, the time you have, work and family, injuries and preferences.',
      'Your lab tests, if you add them in My Lab: the kind of test (lactate, VO2max, resting metabolic rate, DEXA or another), its date, the lab, the numbers from the report (such as lactate thresholds, VO2max, calories at rest, body fat, lean mass and bone density), your notes, and the report itself if you attach it (a PDF or Word file, kept in your own private folder). When you choose a report, your own browser reads its text to fill in those numbers for you to check; that text isn’t sent to us or anyone else, and only you can open the report.',
      'Your garage: bikes, parts, wear, bike fits, any bike photos or fit reports you upload, and any upgrade tests you set up (the course, how you rode it, which of your rides were runs, and the wind and temperature you noted). Parts and bikes on your wishlist can keep a link you add, and, when you saved them from a deal in Social, that they came from a deal or a listing. The wishlist copy is yours: it doesn’t say who posted the deal and stays if the deal is deleted. We never open or read the link.',
      'Your plan: which tier you\'re on (Free, Base or Peak), how you got it (a beta grant, the thank-you year after the beta, given by us, or a paid plan) and when it starts and ends. When a plan ends you go back to Free and nothing you\'ve saved is deleted.',
      'Feedback you send, with a picture of the screen if you leave that ticked, and which plan you were on.',
      'The keys that let us read Strava, Garmin Connect, Wahoo, Whoop, Oura and Google Calendar for you (never your passwords for those apps), a fingerprint of your Apple Health key (the key itself is never kept), and the private links of calendars you add by link. These are stored encrypted, and a link is never shown again or included in your data download (its name and web address are).',
      'If you join the waitlist on the home page, without an account: your email address and when you joined. We use it only to email you when sign-up opens, and delete it when you ask.',
      'To stop abuse and runaway costs, we count how many requests come from your account and from your internet address over the last few minutes. Each is kept only as a scrambled code that can\'t be turned back into your address or account, and the counts are deleted within a day.',
    ],
  },
  {
    heading: 'Why we keep it',
    text: [
      'Only to run the app for you: to score your rides, track your fitness and fatigue, work out your readiness and advice, show your calendar and garage, and fix what’s broken. That’s the whole list.',
      'We do not sell your data, show ads, use advertising or analytics trackers, or use your data to train AI models.',
    ],
  },
  {
    heading: 'Your health data',
    text: [
      'Heart-rate variability, resting heart rate, sleep and recovery, and the lab tests you add (lactate, VO2max, metabolic rate, body composition and bone density, and their reports), are health data. We keep and use them only with your explicit consent, given in the app before you start, and only to give you training advice. You can withdraw consent at any time by disconnecting Whoop, Oura, Apple Watch or Garmin Connect in Settings (or turning off health data sharing in Garmin Connect) (nothing new is collected after that) and asking us to delete what was kept. Lab tests go as soon as you delete them in My Lab, reports included.',
    ],
  },
  {
    heading: 'Who can see it',
    list: [
      'You. Every table is locked so that each rider can read and change only their own rows; other riders cannot see your data, except as below.',
      'Events with a start location. Every new event has one: your location if you press Use my location (your browser asks first), a point you tap on a map, or your route’s start. Any signed-in rider who searches near it sees the event: its details, start point, route (which they can download), who’s going and the results, with the first name, last initial and photo of whoever posted, is going or was timed. They can answer it and add their ride file to be timed. Never across a block. Pick a public meeting place, not your home. Where you search from is kept only in your browser and sent to us only to run the search. Events posted before start locations are seen as described below.',
      'Followers. Someone follows you only if they ask (from your follow link, or, while CadenceIQ is in beta, from the suggested riders, or because you already follow or asked to follow them) and you approve. While CadenceIQ is in beta, beta testers and CadenceIQ’s owner see each other’s first name, last initial and photo under Riders to follow in Social and can ask to follow each other; a rider you’ve blocked, or who has blocked you, isn’t suggested. Your approved followers see the events you post: what you wrote, its route (which they can download), who’s going and the results, so someone going or timed shows their first name, last initial and photo to your other followers. A rider you follow or asked to follow, a rider who follows or asked to follow you, and anyone who opens your follow link while signed in sees your first name, the first letter of your last name and your photo. Followers also see your rides if you choose My followers in Ride sharing (see below), and nothing else. They never see your results outside events, plans, garage or anything else, and nobody can search for riders by name. You can decline, remove a follower or block at any time. A rider you block stops following you and being followed by you, can’t use your follow link and no longer sees your events, rides or deals.',
      'Riders from a group you were in. Events posted in that group before groups were put away are still seen by its members, with their routes, who’s going and the results, and members can see your first name, last initial and photo. Nothing else is shared with them.',
      'Shared rides. Nobody sees your rides until you turn sharing on for your followers (Social → Feed → Ride sharing). Then each cycling ride you finish from that moment shows to them with its time, distance, climbing, average speed and whether it was indoors. Once you’ve saved your Ride sharing choices it also shows its title and, unless you turn it off, its route (on a street map) with everything within 200 m, 500 m (the usual setting) or 1 km of where the ride starts and finishes cut out before it leaves our server. Cutting the ends does not hide your home if a ride starts somewhere else and passes it. Power (with TSS and an indoor workout’s shape) and heart rate show only if you turn each on. Never a ride from Strava, Garmin Connect, Wahoo or Whoop. They can also open a ride and see charts of its elevation and speed, and only if you turned each on, its power (with cadence, normalized power and best efforts) and heart rate. Where the route is shown, the same parts near its start and finish are left out of the charts too; where it isn’t, no positions are sent. Those who see a ride can give kudos and comment; you can delete any comment on your rides, hide any ride, or stop sharing at any time.',
      'The scoreboard. Off until you turn it on. Then riders who can see an event you were timed on see your points from it, with your first name, last initial and photo. Your own points always show on My profile, to you.',
      'Deals and listings. A deal you post goes to your approved followers, or, if you choose Every CadenceIQ rider, to anyone signed in to CadenceIQ (never the open web, and never someone you’ve blocked or who has blocked you). They see what you posted, with any photos on it, and your first name, the first letter of your last name and your photo, while it’s active: not once it’s sold, deleted or 30 days old unless you renew it. Nothing else about you comes with it. Questions and answers on a deal are seen by everyone who can see the deal, with the first name, last initial and photo of whoever wrote them, but never by someone either of you has blocked. CadenceIQ never shows anyone your email address or phone number, and the app asks you to keep them out of questions.',
      'The owner, who runs the database, can see stored data when that’s needed to fix a problem or answer your feedback, and does not look otherwise.',
      'The services the app runs on, which store or carry the data for us and may not use it for anything else: Supabase (database, sign-in and file storage, in the United States), Vercel (hosting, United States) and GitHub (runs the nightly sync).',
      'The apps you connect (Strava, Garmin, Wahoo, Whoop, Oura, Google) receive our requests for your data, as you allowed when you connected them. We send them nothing else, with one exception you choose: when Strava is connected with permission to add activities, each ride you do in CadenceIQ’s ride view is uploaded to your Strava account as a .fit file (its time, power, heart rate, cadence, speed and distance, and the workout’s name). It then follows your Strava privacy settings. Rides already on Strava stay there if you disconnect.',
      'Rides that came from Strava are shown only to you, as Strava’s terms require, and are never sent to an AI model.',
      'Oura: if you connect your Oura Ring, what we read from Oura is used only for your own readiness and health charts. It is never sent to an AI model, including our AI coach, and never used to train or improve AI models.',
      'Wahoo: if you connect it, Wahoo sends us each workout you upload from a Wahoo ELEMNT or Wahoo’s apps, and we read your recent workouts from Wahoo, with each ride’s file (time, duration, distance, climbing, power, heart rate, cadence and calories). We keep your Wahoo account’s id to know which rider a workout belongs to, and nothing else from your Wahoo profile. We use the rides only for you, like those from Garmin Connect: never sold, never shared with anyone else (not even when you share your rides), and never sent to an AI model. We don’t keep the route or GPS positions of Wahoo rides. Disconnecting Wahoo in Settings, or removing CadenceIQ’s access in your Wahoo account (we find out at the next nightly sync), ends our access and deletes the Wahoo rides we saved. We send nothing to Wahoo; if that changes, Wahoo may use what we send it under Wahoo’s own privacy policy, and we’ll say so here first.',
      'Garmin Connect: if you connect it, Garmin sends us your activities (time, duration, distance, climbing, power, heart rate, cadence, calories and the device that recorded them). We use them only to show your rides and work out your training load, fitness and fatigue, and equipment wear, for you alone. They are stored with Supabase and served through Vercel, like the rest of your data. They are never sold, never shared with anyone else, never sent to an AI model and never used to train, evaluate or improve AI models. If you share health data with CadenceIQ in Garmin Connect, Garmin also sends us your watch’s daily health summaries (see What we collect), used the same way and only for your own readiness and health charts. Disconnecting Garmin in Settings, or removing CadenceIQ in Garmin Connect, stops it and deletes the Garmin rides and health days we saved.',
      'Build my plan gives you a prompt to paste into an AI chat of your choice. It holds only what you typed, and that service handles it under its own terms; we never send it anywhere ourselves.',
      'Mail you send to an @cadenceiqcycling.com address passes through Cloudflare Email Routing on its way to the owner’s inbox.',
      'Sign-in links, invitation emails and, only if you turn it on in Settings, the weekly parts email (the parts in My Garage at 80% or more of their limit, and nothing else) are sent from no-reply@cadenceiqcycling.com through Resend (United States), which sees your email address and the message to deliver it, keeps a short record of the delivery, and may not use them for anything else. The parts email has a link that stops it with one click, without signing in; the link is encrypted, carries no readable account details and stops working once used or after 60 days. We don’t track whether you open these emails or click their links.',
      'Find shops near me (My Garage) sends your browser’s location to OpenStreetMap’s public services (Overpass and Nominatim) to find bike shops and the town you’re in. It is sent only when you click it, and we don’t save it.',
      'Google Calendar: if you connect it, we read your calendars read-only (Google’s calendar.readonly permission) for today and the next 7 days, and keep only the start, end and title of events that make you busy (and an id to keep each one up to date), on each of those days, to show your free time and fit your training around it. We never change, add or delete anything in your Google Calendar, and keep nothing else from your Google account but the name of your main calendar. Your events are shown only to you: never shared with friends or groups, never sold or used for ads, never read by a person (except to keep the app secure, to comply with the law, or with your permission when you ask for help), never sent to an AI model (our AI coach doesn’t see them or anything worked out from them) and never used to train or improve AI models. Disconnecting Google Calendar in Settings, or removing CadenceIQ in your Google Account, stops it; disconnecting also revokes our access at Google. CadenceIQ’s use and transfer to any other app of information received from Google APIs will adhere to the Google API Services User Data Policy (https://developers.google.com/terms/api-services-user-data-policy), including the Limited Use requirements.',
      'A calendar you add by its link (from Outlook, iCloud or elsewhere) is read by our server from wherever that calendar is kept, for today and the next 7 days, each time you open the app. That service sees a request from our server, nothing about you. Removing the link in Settings deletes it.',
      'When a route is shown on a map (a ride you open, a ride in the feed or a group ride’s event), your browser loads the map behind it from OpenFreeMap (map data from OpenStreetMap). It sees your browser’s address and which area of the map you’re looking at, not your name, account or the route itself.',
      'Web fonts are loaded from Google Fonts, which sees your browser’s address when a page loads.',
      'When you create an account on the home page, Cloudflare Turnstile checks that you’re not a robot. It sees your browser and its address while it checks, under Cloudflare’s privacy policy, and tells us only whether the check passed.',
    ],
  },
  {
    heading: 'How long we keep it',
    text: [
      'For as long as you use CadenceIQ. Rides from Strava are deleted when you disconnect Strava in Settings, or within minutes if you remove CadenceIQ’s access in Strava itself (at the latest by the next nightly sync). A ride you delete in Strava is deleted here too, usually within minutes. Rides and health days from Garmin Connect are deleted when you disconnect Garmin in Settings or remove CadenceIQ in Garmin Connect, and rides from Wahoo when you disconnect Wahoo. If your beta access ends, your data is kept so that you can come back, unless you ask us to delete it. When you ask, we delete your account, every row and every file within 30 days. To recover from mistakes, we also keep backups of the database and files, encrypted with a key only we hold and never shared with anyone; each is deleted after 8 weeks, so anything you delete is gone from every backup within 8 weeks.',
    ],
  },
  {
    heading: 'Your choices and rights',
    list: [
      'See and correct your data in the app at any time.',
      'Unfollow, remove a follower, block a rider, or replace your follow link so old copies stop working, in Social → Feed → Riders.',
      'Stop sharing your rides, take back an answer, or turn off the scoreboard, in Social at any time. When you stop sharing rides, followers no longer see the ones you shared. Delete your own comments under the ride.',
      'Disconnect Strava, Garmin Connect, Wahoo, Whoop, Oura, Apple Watch or Google Calendar in Settings: we stop collecting from them at once and delete the keys. Disconnecting Strava, Garmin Connect or Wahoo also deletes the rides we saved from it (and Garmin Connect the health days too), and Garmin is told to stop sending us your data.',
      'Download everything we keep about you, or delete your account and all of it, in Settings → Your data (or ask us to).',
    ],
  },
  {
    heading: 'Security',
    text: [
      'Data travels over HTTPS, the database requires sign-in and limits every rider to their own rows, files are private and opened through links that expire, and the keys to your connected apps are encrypted. No system is perfect: if something goes wrong that affects your data, we’ll tell you.',
    ],
  },
  {
    heading: 'Children',
    text: ['CadenceIQ is not for anyone under 16.'],
  },
  {
    heading: 'Changes',
    text: [
      'If this policy changes, the date below changes and the app asks you to agree again before you go on.',
    ],
  },
]

export const TERMS = [
  {
    heading: 'The beta',
    text: [
      'CadenceIQ is an invite-only beta run by one person. It is free, it will change, and features may come and go. Access is by invitation and can end at any time; your data stays yours (see the privacy policy).',
    ],
  },
  {
    heading: 'Not medical advice',
    text: [
      'Readiness scores, training advice and plans are estimates from your data, not medical advice. Listen to your body, and see a doctor before starting hard training or if you feel unwell, are injured or have a health condition. You ride at your own risk.',
    ],
  },
  {
    heading: 'Group rides',
    text: [
      'Group rides and their scoring segments are organised by riders, not by CadenceIQ, which doesn’t check routes, roads or conditions. Obey traffic laws and ride within your ability: no time or point is a reason to take a risk. You ride at your own risk, and whoever posted the ride can leave a time or a segment out of the results.',
    ],
  },
  {
    heading: 'Deals and listings',
    list: [
      'Deals and listings are posted by riders. CadenceIQ doesn’t check them, sell anything, take payments or take part in any sale: buyers and sellers deal with each other, at their own risk.',
      'Only post things you have the right to sell, described honestly, with photos you took of the item itself (no one else’s photos, no people, nothing that shows where you live). Nothing stolen, counterfeit, unsafe or illegal, and no weapons, drugs or services.',
      'Don’t post your home address, email, phone number or payment details, in a deal or in its questions, or ask others for theirs. Meet somewhere public if you sell in person, check the item before you pay, and don’t pay in advance for something you haven’t seen.',
      'Questions on a deal are for asking about it. They follow the same rules: nothing offensive, harassing or spam. Whoever posted the deal can delete any question on it, and anyone can block whoever wrote one.',
      'Links open other websites, which CadenceIQ doesn’t run or check. Don’t post links to scams, malware or anything that isn’t the deal.',
      'Not allowed: scams, stolen or counterfeit goods, spam or fake deals, anything unsafe or illegal, and anything offensive or harassing.',
      'Anyone who sees a deal can report it or block whoever posted it. Whoever posted it isn’t told who reported it. A deal reported by three riders is hidden until CadenceIQ looks at it.',
      'We may remove a deal or listing that breaks these terms. You’ll see it on your deal with the reason; it stays visible only to you until you delete it. Repeatedly posting things that break these terms can lose you your account.',
    ],
  },
  {
    heading: 'Your account',
    list: [
      'Keep your password and your sign-in email secure; anyone who has your password, or can read your email, can sign in as you.',
      'Use CadenceIQ only for your own training, and don’t try to reach other riders’ data or disrupt the service.',
      'Only upload photos, files and plans that you have the right to use.',
    ],
  },
  {
    heading: 'Your data',
    text: [
      'What you put in stays yours. You let us store and process it only to run the app for you, as the privacy policy describes.',
    ],
  },
  {
    heading: 'Connected apps',
    text: [
      'Strava, Garmin, Wahoo, Whoop, Oura, Google and BikeReg are separate services with their own terms. CadenceIQ is not made by or endorsed by them, and it can only show what they provide.',
    ],
  },
  {
    heading: 'No warranty',
    text: [
      'The app is provided as it is, without promises that it will always be available, correct or free of errors. As far as the law allows, the owner is not liable for losses from using it, including injuries from training or lost data.',
      'The same goes for the services you connect (Strava, Garmin, Wahoo, Whoop, Oura, Google and others): as far as the law allows, they give no warranties through CadenceIQ, including any implied warranty of merchantability, fitness for a particular purpose or non-infringement, and they are not liable to you for any indirect, special, consequential or punitive damages from its use.',
    ],
  },
  {
    heading: 'Changes',
    text: [
      'If these terms change, the date below changes and the app asks you to agree again before you go on.',
    ],
  },
]
