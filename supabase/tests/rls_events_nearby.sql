-- CIQ-328 to CIQ-330: who sees an event with a start point, and what "near me" finds. Run like
-- rls_events.sql. Makes riders A (poster), C (a stranger) and ends with an exception that rolls
-- everything back: 'NEARBY OK: …' or 'NEARBY FAILED: …'.
do $$
declare
  a    uuid := gen_random_uuid();
  c    uuid := gen_random_uuid();
  eid  uuid;
  rid  uuid;
  n    bigint;
  problems text[] := '{}';
begin
  insert into auth.users (id, email) values (a, a || '@test.invalid'), (c, c || '@test.invalid');
  update public.profiles set first_name = 'Alex', last_name = 'Rivera' where id = a;

  perform set_config('request.jwt.claims', json_build_object('sub', a, 'role', 'authenticated')::text, true);
  set local role authenticated;
  insert into public.group_routes (group_id, name, line, length_m) values (null, 'Loop', '_p~iF~ps|U', 20000) returning id into rid;
  insert into public.group_events (title, kind, starts_at, route_id, start_lat, start_lng)
    values ('Open ride', 'ride', now() + interval '2 days', rid, 26.25, -81.8) returning id into eid;
  insert into public.group_events (title, starts_at) values ('Followers only', now() + interval '2 days');
  begin
    insert into public.group_events (title, starts_at, start_lat) values ('Half', now() + interval '1 day', 26);
    problems := problems || 'took half a start point';
  exception when check_violation then null; end;
  reset role;

  perform set_config('request.jwt.claims', json_build_object('sub', c, 'role', 'authenticated')::text, true);
  set local role authenticated;
  select count(*) into n from public.group_events; if n <> 1 then problems := problems || format('stranger sees %s events, not 1', n); end if;
  select count(*) into n from public.group_routes; if n <> 1 then problems := problems || 'stranger misses the open route'; end if;
  select count(*) into n from public.event_riders(array[eid]) r where r.first_name = 'Alex'; if n <> 1 then problems := problems || 'stranger misses the poster'; end if;
  select count(*) into n from public.events_near(26.3, -81.8, 16000, now()); if n <> 1 then problems := problems || 'not found nearby'; end if;
  select count(*) into n from public.events_near(27.9, -81.8, 16000, now()); if n <> 0 then problems := problems || 'found from too far'; end if;
  select count(*) into n from public.my_events(now()); if n <> 0 then problems := problems || 'open event in a stranger''s own list'; end if;
  insert into public.group_event_rsvps (event_id, status) values (eid, 'going');
  select count(*) into n from public.my_events(now()); if n <> 1 then problems := problems || 'joined event missing from own list'; end if;
  update public.group_events set start_lat = 0 where id = eid; get diagnostics n = row_count;
  if n > 0 then problems := problems || 'stranger moved the start'; end if;
  begin
    insert into public.group_segments (route_id, name, line, start_m, end_m) values (rid, 'Mine', '_p~iF~ps|U', 0, 500);
    problems := problems || 'stranger marked a segment';
  exception when insufficient_privilege then null; end;
  perform public.block_rider(a);
  select count(*) into n from public.group_events; if n <> 0 then problems := problems || 'blocker still sees the event'; end if;
  select count(*) into n from public.group_routes; if n <> 0 then problems := problems || 'blocker still sees the route'; end if;
  reset role;

  if cardinality(problems) > 0 then
    raise exception 'NEARBY FAILED: %', array_to_string(problems, '; ');
  end if;
  raise exception 'NEARBY OK: stranger, search, joining and blocking checked';
end
$$;
