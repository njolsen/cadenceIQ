-- The feed always shows the rider their own rides, shared or not, from every source (Garmin,
-- Wahoo and Strava ones to them alone: their terms keep those off anyone else's screen).
-- Others see exactly what they saw before. New columns: shared, device, strava_id.
drop function public.ride_feed(uuid, text, timestamptz, integer, uuid);

create function public.ride_feed(viewer uuid, scope text default 'all', before timestamptz default null,
                                 lim integer default 20, only_id uuid default null)
returns table (id uuid, user_id uuid, first_name text, last_initial text, avatar_url text, mine boolean,
               hidden boolean, group_names text[], friend boolean, at timestamptz, source text, name text,
               indoor boolean, moving_s integer, distance_m numeric, climb_m numeric, avg_power numeric,
               avg_hr numeric, tss numeric, workout jsonb, route text, has_settings boolean,
               show_route boolean, privacy_m integer, show_power boolean, show_hr boolean,
               kudos bigint, kudoed boolean, comments bigint,
               shared boolean, device text, strava_id text)
language sql stable security definer set search_path = '' as $$
  with friends as (
    select case when f.user_id = viewer then f.friend_id else f.user_id end as other
    from public.friendships f
    where f.status = 'accepted' and viewer in (f.user_id, f.friend_id)
  ),
  seen as (
    select a.*,
      (select array_agg(distinct g.name) from public.group_members o
         join public.group_members v on v.group_id = o.group_id and v.user_id = viewer
         join public.groups g on g.id = o.group_id
        where o.user_id = a.user_id and o.share_rides and a.start_time >= o.share_rides_since) as via_groups,
      exists (select 1 from public.ride_sharing s
        where s.user_id = a.user_id and s.share_friends and a.start_time >= s.friends_since
          and (a.user_id = viewer or a.user_id in (select other from friends))) as via_friends
    from public.activities a
    where a.sport = 'cycling'
      -- Others' rides: only sources that may be shared. The viewer's own: every source.
      and (a.source in ('cadenceiq', 'zwift', 'upload', 'manual')
           or (a.user_id = viewer and a.source in ('garmin', 'wahoo', 'strava')))
      and (only_id is null or a.id = only_id)
      and (before is null or a.start_time < before)
      and (a.user_id = viewer
           or a.user_id in (select other from friends)
           or a.user_id in (select o.user_id from public.group_members v
                              join public.group_members o on o.group_id = v.group_id and o.share_rides
                             where v.user_id = viewer))
  ),
  visible as (
    select s.*, exists (select 1 from public.activities h
             where h.user_id = s.user_id and h.feed_hidden
               and h.start_time between s.start_time - interval '15 minutes' and s.start_time + interval '15 minutes') as is_hidden,
      case s.source when 'cadenceiq' then 0 when 'zwift' then 1 when 'upload' then 2 when 'manual' then 3
                    when 'garmin' then 4 when 'wahoo' then 5 else 6 end as rank,
      s.source in ('cadenceiq', 'zwift', 'upload', 'manual') and (s.via_groups is not null or s.via_friends) as is_shared
    from seen s
    where (s.user_id = viewer or s.via_groups is not null or s.via_friends)
      and case coalesce(scope, 'all')
            when 'groups' then s.via_groups is not null
            when 'friends' then s.user_id <> viewer and s.user_id in (select other from friends) and s.via_friends
            when 'mine' then s.user_id = viewer
            else true end
      and not exists (select 1 from public.rider_blocks b
             where (b.user_id = viewer and b.blocked_id = s.user_id) or (b.user_id = s.user_id and b.blocked_id = viewer))
  )
  select r.id, r.user_id,
         nullif(btrim(p.first_name), ''), nullif(left(btrim(coalesce(p.last_name, '')), 1), ''), p.avatar_url,
         r.user_id = viewer, r.is_hidden, case when r.is_shared then coalesce(r.via_groups, '{}') else '{}' end,
         r.via_friends and r.user_id <> viewer,
         r.start_time, r.source, r.name, coalesce(r.trainer, r.sport_type = 'virtual_ride', false),
         r.moving_time_s::integer, r.distance_m::numeric, r.elevation_gain_m::numeric, r.avg_power::numeric,
         r.avg_hr::numeric, r.tss::numeric,
         (select w.structure -> 'blocks' from public.workouts w
           where w.user_id = r.user_id and w.id::text = r.raw -> 'workout' ->> 'id'),
         coalesce(r.route, (select c.route from public.activities c
           where c.user_id = r.user_id and c.route is not null and c.sport = 'cycling'
             and (c.source in ('cadenceiq', 'zwift', 'upload', 'manual') or (r.user_id = viewer and c.source in ('garmin', 'wahoo')))
             and c.start_time between r.start_time - interval '15 minutes' and r.start_time + interval '15 minutes' limit 1)),
         s.user_id is not null, coalesce(s.show_route, true), coalesce(s.privacy_m, 500),
         coalesce(s.show_power, false), coalesce(s.show_hr, false),
         (select count(*) from public.ride_kudos k where k.activity_id = r.id),
         exists (select 1 from public.ride_kudos k where k.activity_id = r.id and k.user_id = viewer),
         (select count(*) from public.ride_comments c where c.activity_id = r.id
             and not exists (select 1 from public.rider_blocks b
               where (b.user_id = viewer and b.blocked_id = c.user_id) or (b.user_id = c.user_id and b.blocked_id = viewer))),
         r.is_shared, r.device, case when r.user_id = viewer and r.source = 'strava' then r.external_id end
  from visible r
  join public.profiles p on p.id = r.user_id
  join auth.users u on u.id = r.user_id
  left join public.ride_sharing s on s.user_id = r.user_id
  where (r.user_id = viewer or not r.is_hidden)
    and (u.banned_until is null or u.banned_until < now())
    and not exists (
      select 1 from public.activities d
      where d.user_id = r.user_id and d.id <> r.id and d.sport = 'cycling'
        and (d.source in ('cadenceiq', 'zwift', 'upload', 'manual') or (r.user_id = viewer and d.source in ('garmin', 'wahoo', 'strava')))
        and d.start_time > r.start_time - interval '15 minutes' and d.start_time < r.start_time + interval '15 minutes'
        and (case d.source when 'cadenceiq' then 0 when 'zwift' then 1 when 'upload' then 2 when 'manual' then 3
                           when 'garmin' then 4 when 'wahoo' then 5 else 6 end, d.id) < (r.rank, r.id))
  order by r.start_time desc
  limit least(greatest(coalesce(lim, 20), 1), 50);
$$;
revoke execute on function public.ride_feed(uuid, text, timestamptz, integer, uuid) from public, anon, authenticated;
grant execute on function public.ride_feed(uuid, text, timestamptz, integer, uuid) to service_role;
