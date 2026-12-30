-- CIQ-317 / CIQ-318: follows that need approval, and events, segments, times and the scoreboard
-- without a group. Run like rls_groups.sql after any change to them. Makes riders A (poster), F
-- (follows A), C (a stranger) and always ends with an exception that rolls everything back:
-- 'FOLLOWS OK: …' or 'FOLLOWS FAILED: …'.
do $$
declare
  a    uuid := gen_random_uuid();
  f    uuid := gen_random_uuid();
  c    uuid := gen_random_uuid();
  eid  uuid;
  rid  uuid;
  sid  uuid;
  code text;
  n    bigint;
  problems text[] := '{}';
begin
  insert into auth.users (id, email) values (a, a || '@test.invalid'), (f, f || '@test.invalid'), (c, c || '@test.invalid');
  update public.profiles set first_name = 'Alex', last_name = 'Rivera' where id = a;
  update public.profiles set first_name = 'Fran', last_name = 'Lee' where id = f;

  perform set_config('request.jwt.claims', json_build_object('sub', a, 'role', 'authenticated')::text, true);
  set local role authenticated;
  code := public.friend_code();
  insert into public.group_routes (name, line, length_m) values ('Loop', '_p~iF~ps|U', 20000) returning id into rid;
  insert into public.group_segments (route_id, name, start_m, end_m, line, grade)
    values (rid, 'Climb', 1000, 2000, '_p~iF~ps|U', 3) returning id into sid;
  insert into public.group_events (title, kind, starts_at, route_id) values ('Hills', 'ride', now() + interval '2 days', rid)
    returning id into eid;
  insert into public.group_event_segments (event_id, segment_id) values (eid, sid);
  reset role;

  perform set_config('request.jwt.claims', json_build_object('sub', f, 'role', 'authenticated')::text, true);
  set local role authenticated;
  if public.follow_rider(invite => code) <> 'sent' then problems := problems || 'follow not sent'::text; end if;
  select count(*) into n from public.group_events; if n > 0 then problems := problems || 'unapproved follower sees the event'::text; end if;
  begin
    perform public.accept_follow(f);
    problems := problems || 'approved their own follow'::text;
  exception when others then null; end;
  begin
    insert into public.follows (follower_id, followee_id, status) values (f, c, 'accepted');
    problems := problems || 'wrote a follow directly'::text;
  exception when insufficient_privilege then null; end;
  begin
    perform public.follow_rider(target => c);
    problems := problems || 'followed a stranger by id'::text;
  exception when others then null; end;
  reset role;

  perform set_config('request.jwt.claims', json_build_object('sub', a, 'role', 'authenticated')::text, true);
  set local role authenticated;
  select count(*) into n from public.follows_list() l where l.follower = 'pending'; if n <> 1 then problems := problems || 'no request to answer'::text; end if;
  perform public.accept_follow(f);
  select count(*) into n from public.follows_list() l where l.follower = 'accepted' and l.following is null;
  if n <> 1 then problems := problems || 'approving also followed back'::text; end if;
  reset role;

  -- The server writes times; the group is filled from the event.
  insert into public.group_ride_times (event_id, segment_id, user_id, elapsed_s, started_at) values (eid, sid, f, 200, now());

  perform set_config('request.jwt.claims', json_build_object('sub', f, 'role', 'authenticated')::text, true);
  set local role authenticated;
  select count(*) into n from public.group_events;         if n <> 1 then problems := problems || 'follower misses the event'::text; end if;
  select count(*) into n from public.group_segments;       if n <> 1 then problems := problems || 'follower misses the segment'::text; end if;
  select count(*) into n from public.group_event_segments; if n <> 1 then problems := problems || 'follower misses the scoring pick'::text; end if;
  select count(*) into n from public.group_ride_times;     if n <> 1 then problems := problems || 'follower misses the times'::text; end if;
  update public.group_event_segments set voided = true where event_id = eid; get diagnostics n = row_count;
  if n > 0 then problems := problems || 'follower voided a segment'::text; end if;
  begin
    insert into public.group_ride_removed_times (event_id, segment_id, user_id) values (eid, sid, f);
    problems := problems || 'follower removed a time'::text;
  exception when insufficient_privilege then null; end;
  select count(*) into n from public.scoreboard_riders(); if n > 0 then problems := problems || 'on the scoreboard without opting in'::text; end if;
  insert into public.ride_sharing (user_id, on_scoreboard) values (f, true);
  select count(*) into n from public.scoreboard_riders(); if n <> 1 then problems := problems || 'misses the opted-in rider'::text; end if;
  reset role;

  perform set_config('request.jwt.claims', json_build_object('sub', c, 'role', 'authenticated')::text, true);
  set local role authenticated;
  select count(*) into n from public.group_segments;    if n > 0 then problems := problems || 'stranger sees a segment'::text; end if;
  select count(*) into n from public.group_ride_times;  if n > 0 then problems := problems || 'stranger sees times'::text; end if;
  select count(*) into n from public.scoreboard_riders(); if n > 0 then problems := problems || 'stranger sees the scoreboard'::text; end if;
  select count(*) into n from public.follows;           if n > 0 then problems := problems || 'stranger reads follows'::text; end if;
  reset role;

  perform set_config('request.jwt.claims', json_build_object('sub', a, 'role', 'authenticated')::text, true);
  set local role authenticated;
  select count(*) into n from public.event_riders(array[eid]) r where r.first_name = 'Fran';
  if n <> 1 then problems := problems || 'poster misses a timed rider''s name'::text; end if;
  perform public.block_rider(f);
  select count(*) into n from public.follows; if n > 0 then problems := problems || 'block left the follow'::text; end if;
  reset role;

  perform set_config('request.jwt.claims', json_build_object('sub', f, 'role', 'authenticated')::text, true);
  set local role authenticated;
  select count(*) into n from public.group_events; if n > 0 then problems := problems || 'blocked rider sees the event'::text; end if;
  reset role;

  if cardinality(problems) > 0 then
    raise exception 'FOLLOWS FAILED: %', array_to_string(problems, '; ');
  end if;
  raise exception 'FOLLOWS OK: request, approval, direction, scoring without a group, scoreboard and blocks checked';
end
$$;
