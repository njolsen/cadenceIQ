-- CIQ-125: who the ride feed shows a ride to, and what riders can't do themselves. Run like
-- rls_groups.sql after any change to ride_feed(), ride sharing, kudos or comments. Makes
-- throwaway riders A, B and C and always ends with an exception that rolls everything back:
-- 'FEED OK: …' or 'FEED FAILED: …'.
do $$
declare
  a    uuid := gen_random_uuid();
  b    uuid := gen_random_uuid();
  c    uuid := gen_random_uuid();
  gid  uuid;
  gcode text;
  ride uuid;
  n    bigint;
  problems text[] := '{}';
begin
  insert into auth.users (id, email) values (a, a || '@test.invalid'), (b, b || '@test.invalid'), (c, c || '@test.invalid');

  perform set_config('request.jwt.claims', json_build_object('sub', a, 'role', 'authenticated')::text, true);
  set local role authenticated;
  gid := public.create_group('Crew', null);
  select invite_code into gcode from public.groups where id = gid;
  reset role;
  perform set_config('request.jwt.claims', json_build_object('sub', b, 'role', 'authenticated')::text, true);
  set local role authenticated;
  perform public.join_group(gcode);
  reset role;

  insert into public.activities (user_id, source, external_id, sport, date, start_time, moving_time_s)
    values (a, 'upload', '1', 'cycling', current_date, now() - interval '2 hours', 3600);
  select count(*) into n from public.ride_feed(b); if n > 0 then problems := problems || 'seen before sharing'; end if;

  -- Group sharing is off while groups are away (CIQ-318): only an approved follower sees.
  update public.group_members set share_rides = true where group_id = gid and user_id = a;
  select count(*) into n from public.ride_feed(b); if n > 0 then problems := problems || 'group member sees a ride'::text; end if;
  insert into public.ride_sharing (user_id, share_friends) values (a, true);
  -- (the trigger stamps the start; set it behind the trigger's back for the test)
  alter table public.ride_sharing disable trigger stamp_share_friends;
  update public.ride_sharing set friends_since = now() - interval '1 day' where user_id = a;
  alter table public.ride_sharing enable trigger stamp_share_friends;
  insert into public.follows (follower_id, followee_id) values (b, a);
  select count(*) into n from public.ride_feed(b); if n > 0 then problems := problems || 'unapproved follower sees a ride'::text; end if;
  update public.follows set status = 'accepted' where follower_id = b;
  insert into public.activities (user_id, source, external_id, sport, date, start_time, moving_time_s, route)
    values (a, 'zwift', '2', 'cycling', current_date, now() - interval '2 hours' + interval '1 minute', 3600, 'abc');
  insert into public.activities (user_id, source, external_id, sport, date, start_time)
    values (a, 'garmin', '3', 'cycling', current_date, now() - interval '5 hours'),
           (a, 'strava', '4', 'cycling', current_date, now() - interval '8 hours');
  select count(*) into n from public.ride_feed(b); if n <> 1 then problems := problems || format('follower sees %s rides, not 1', n); end if;
  select r.id into ride from public.ride_feed(b) r where r.source = 'zwift';
  if ride is null then problems := problems || 'wrong copy chosen'; end if;
  select count(*) into n from public.ride_feed(c); if n > 0 then problems := problems || 'stranger sees a ride'; end if;
  -- the owner sees every source; the private ones are marked unshared
  select count(*) into n from public.ride_feed(a); if n <> 3 then problems := problems || format('owner sees %s rides, not 3', n); end if;
  select count(*) into n from public.ride_feed(a) r where r.shared and r.source in ('garmin', 'strava');
  if n > 0 then problems := problems || 'private source marked shared'; end if;

  -- A Strava copy's route (CIQ-336) reaches its rider's card only, never a follower's.
  update public.activities set route = null where user_id = a and external_id = '2';
  insert into public.activities (user_id, source, external_id, sport, date, start_time, route)
    values (a, 'strava', '5', 'cycling', current_date, now() - interval '2 hours', 'from-strava');
  select count(*) into n from public.ride_feed(a) r where r.route = 'from-strava';
  if n <> 1 then problems := problems || 'owner misses the Strava route'::text; end if;
  select count(*) into n from public.ride_feed(b) r where r.route is not null;
  if n > 0 then problems := problems || 'follower sees a Strava route'::text; end if;
  delete from public.activities where user_id = a and external_id = '5';
  update public.activities set route = 'abc' where user_id = a and external_id = '2';

  -- A following C shows C nothing of A's; C following A does.
  insert into public.follows (follower_id, followee_id, status) values (a, c, 'accepted');
  select count(*) into n from public.ride_feed(c); if n > 0 then problems := problems || 'followed rider sees the follower''s rides'::text; end if;
  insert into public.follows (follower_id, followee_id, status) values (c, a, 'accepted');
  select count(*) into n from public.ride_feed(c, 'friends'); if n <> 1 then problems := problems || 'follower misses the ride'::text; end if;

  update public.activities set feed_hidden = true where user_id = a and external_id = '1';
  select count(*) into n from public.ride_feed(b); if n > 0 then problems := problems || 'hidden ride seen'; end if;
  select count(*) into n from public.ride_feed(a, 'mine') r where r.hidden; if n <> 1 then problems := problems || 'owner misses hidden ride'; end if;
  update public.activities set feed_hidden = false where user_id = a;

  insert into public.rider_blocks (user_id, blocked_id) values (b, a);
  select count(*) into n from public.ride_feed(b); if n > 0 then problems := problems || 'seen across a block'; end if;

  -- as a rider: no direct calls, no writing kudos or comments, nobody else's settings
  insert into public.ride_kudos (activity_id, user_id) values (ride, b);
  perform set_config('request.jwt.claims', json_build_object('sub', c, 'role', 'authenticated')::text, true);
  set local role authenticated;
  begin
    perform public.ride_feed(a);
    problems := problems || 'rider called ride_feed';
  exception when insufficient_privilege then null; end;
  begin
    perform public.ride_comment_list(c, ride);
    problems := problems || 'rider called ride_comment_list';
  exception when insufficient_privilege then null; end;
  begin
    insert into public.ride_kudos (activity_id, user_id) values (ride, c);
    problems := problems || 'rider wrote kudos';
  exception when insufficient_privilege then null; end;
  begin
    insert into public.ride_comments (activity_id, user_id, body) values (ride, c, 'hi');
    problems := problems || 'rider wrote a comment';
  exception when insufficient_privilege then null; end;
  select count(*) into n from public.ride_sharing; if n > 0 then problems := problems || 'reads another''s settings'; end if;
  select count(*) into n from public.ride_kudos;   if n > 0 then problems := problems || 'reads another''s kudos'; end if;
  select count(*) into n from public.activities;   if n > 0 then problems := problems || 'reads another''s rides'; end if;
  begin
    insert into public.ride_sharing (user_id, share_friends) values (b, true);
    problems := problems || 'wrote another''s settings';
  exception when others then null; end;
  reset role;

  if cardinality(problems) > 0 then
    raise exception 'FEED FAILED: %', array_to_string(problems, '; ');
  end if;
  raise exception 'FEED OK: followers, sources, copies, hiding, blocks and direct access checked';
end
$$;
