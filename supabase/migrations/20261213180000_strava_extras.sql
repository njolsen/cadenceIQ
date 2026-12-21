-- CIQ-117: Strava extras. The notable segment efforts (PRs, KOM / QOM, top 10s, Local Legends)
-- of a ride's Strava copy, as server/stravaSegments.cjs saved them when the rider opened it:
-- { efforts: [{ id, segmentId, name, elapsedS, distanceM, grade, komRank, prRank, localLegend }],
--   more, segmentCount, achievementCount, prCount, crown, fetchedAt }.
-- Data class Strava: kept only on source = 'strava' rows, so it is deleted with them
-- (disconnect, deauthorization, a delete at Strava), exported with them, never read by the coach.

alter table public.activities add column strava_extras jsonb;

alter table public.activities add constraint activities_strava_extras_source
  check (strava_extras is null or source = 'strava');
