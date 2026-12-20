-- CIQ-200: rides recorded in CadenceIQ's own ride view (CIQ-199) are saved as activities.
-- source = 'cadenceiq', external_id = the ride's start in Unix ms, trainer = true; `raw` keeps
-- the planned workout ridden ({ id, name, date }) and the names of the devices connected.
-- The second-by-second samples (power, heart rate, cadence) are a gzipped JSON file in the
-- private Storage bucket `ride-samples` at '<user id>/<start ms>.json.gz' (own folder only),
-- pointed at by activities.samples_path. Covered by the activities table's own-rows RLS, the
-- data export (activities + the bucket) and account deletion (cascade + the bucket's files).

alter table public.activities drop constraint activities_source_check;
alter table public.activities add constraint activities_source_check
  check (source in ('zwift', 'garmin', 'strava', 'whoop', 'upload', 'manual', 'cadenceiq'));

alter table public.activities add column samples_path text;
alter table public.activities add constraint activities_samples_path_check
  check (samples_path is null or (source = 'cadenceiq' and char_length(samples_path) <= 120));

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('ride-samples', 'ride-samples', false, 5242880, array['application/gzip'])
on conflict (id) do nothing;

create policy "ride samples: own folder read" on storage.objects for select to authenticated
  using (bucket_id = 'ride-samples' and (storage.foldername(name))[1] = (select auth.uid())::text);
create policy "ride samples: own folder insert" on storage.objects for insert to authenticated
  with check (bucket_id = 'ride-samples' and (storage.foldername(name))[1] = (select auth.uid())::text);
create policy "ride samples: own folder update" on storage.objects for update to authenticated
  using (bucket_id = 'ride-samples' and (storage.foldername(name))[1] = (select auth.uid())::text)
  with check (bucket_id = 'ride-samples' and (storage.foldername(name))[1] = (select auth.uid())::text);
create policy "ride samples: own folder delete" on storage.objects for delete to authenticated
  using (bucket_id = 'ride-samples' and (storage.foldername(name))[1] = (select auth.uid())::text);

-- The group feed (CIQ-194) shows a sharing member's CadenceIQ rides like their Zwift rides:
-- time, distance, climbing and indoor only. Same function, one more source.
create or replace function public.group_feed(gid uuid default null)
returns table (item_key text, kind text, group_id uuid, group_name text, user_id uuid, first_name text,
               last_initial text, avatar_url text, at timestamptz, detail jsonb)
language sql stable security definer set search_path = '' as $$
  with mine as (
    select m.group_id from public.group_members m
    where m.user_id = (select auth.uid()) and (gid is null or m.group_id = gid)
  ),
  items as (
    -- an event posted
    select 'event:' || e.id as item_key, 'event' as kind, e.group_id, e.user_id, e.created_at as at,
           jsonb_build_object('title', e.title, 'eventKind', e.kind, 'startsAt', e.starts_at) as detail
    from public.group_events e join mine on mine.group_id = e.group_id
    where e.created_at > now() - interval '30 days'
    union all
    -- someone going (or maybe going) to an event
    select 'rsvp:' || r.event_id || ':' || r.user_id, 'rsvp', e.group_id, r.user_id, r.updated_at,
           jsonb_build_object('title', e.title, 'status', r.status, 'startsAt', e.starts_at, 'eventId', e.id)
    from public.group_event_rsvps r
    join public.group_events e on e.id = r.event_id
    join mine on mine.group_id = e.group_id
    where r.updated_at > now() - interval '30 days' and r.user_id <> e.user_id
    union all
    -- a race added by a member who shares races with this group
    select 'race:' || ra.id, 'race', m.group_id, ra.user_id, ra.created_at,
           jsonb_build_object('name', ra.name, 'date', ra.date, 'priority', ra.priority)
    from public.group_members m
    join mine on mine.group_id = m.group_id
    join public.races ra on ra.user_id = m.user_id
    where m.share_races and ra.created_at > now() - interval '30 days' and ra.date >= current_date
    union all
    -- a finished ride of a member who shares rides with this group, since they turned it on
    select 'ride:' || a.id, 'ride', m.group_id, a.user_id, a.start_time,
           jsonb_build_object('movingS', a.moving_time_s, 'distanceM', a.distance_m,
                              'climbM', a.elevation_gain_m, 'indoor', coalesce(a.trainer, a.sport_type = 'virtual_ride'))
    from public.group_members m
    join mine on mine.group_id = m.group_id
    join public.activities a on a.user_id = m.user_id
    where m.share_rides and m.share_rides_since is not null
      and a.start_time >= m.share_rides_since
      and a.start_time > now() - interval '30 days'
      and a.source in ('zwift', 'upload', 'manual', 'cadenceiq')
      and a.sport = 'cycling'
  )
  select i.item_key, i.kind, i.group_id, g.name, i.user_id,
         nullif(btrim(p.first_name), ''), nullif(left(btrim(coalesce(p.last_name, '')), 1), ''), p.avatar_url,
         i.at, i.detail
  from items i
  join public.groups g on g.id = i.group_id
  join public.profiles p on p.id = i.user_id
  join auth.users u on u.id = i.user_id
  where (u.banned_until is null or u.banned_until < now())
    and exists (select 1 from public.group_members still where still.group_id = i.group_id and still.user_id = i.user_id)
  order by i.at desc
  limit 150;
$$;
