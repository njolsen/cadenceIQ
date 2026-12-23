-- CIQ-270: who sees an event posted outside a group, its route and its answers. Run like
-- rls_groups.sql after any change to events, routes or friendships. Makes riders A (poster),
-- F (A's friend), C (a stranger) and always ends with an exception that rolls everything back:
-- 'EVENTS OK: …' or 'EVENTS FAILED: …'.
do $$
declare
  a    uuid := gen_random_uuid();
  f    uuid := gen_random_uuid();
  c    uuid := gen_random_uuid();
  eid  uuid;
  rid  uuid;
  gid  uuid;
  grid uuid;
  code text;
  n    bigint;
  problems text[] := '{}';
begin
  insert into auth.users (id, email) values (a, a || '@test.invalid'), (f, f || '@test.invalid'), (c, c || '@test.invalid');
  update public.profiles set first_name = 'Alex', last_name = 'Rivera' where id = a;

  perform set_config('request.jwt.claims', json_build_object('sub', a, 'role', 'authenticated')::text, true);
  set local role authenticated;
  code := public.friend_code();
  insert into public.group_routes (group_id, name, line, length_m) values (null, 'Airport loop', '_p~iF~ps|U', 20000) returning id into rid;
  insert into public.group_events (title, kind, starts_at, route_id, category, speed_min)
    values ('New Year ride', 'invite', now() + interval '2 days', rid, 'A', 10) returning id into eid;
  select count(*) into n from public.group_events; if n <> 1 then problems := problems || 'poster misses their own event'; end if;
  gid := public.create_group('Crew', null);
  insert into public.group_routes (group_id, name, line, length_m) values (gid, 'Club loop', '_p~iF~ps|U', 20000) returning id into grid;
  begin
    insert into public.group_events (title, starts_at, route_id) values ('Leak', now() + interval '1 day', grid);
    problems := problems || 'put a group''s route on an event outside it';
  exception when foreign_key_violation then null; end;
  begin
    insert into public.group_events (title, starts_at, category, speed_min, speed_max) values ('x', now() + interval '1 day', 'A', 9, 10);
    problems := problems || 'A took a speed range';
  exception when check_violation then null; end;
  reset role;

  perform set_config('request.jwt.claims', json_build_object('sub', c, 'role', 'authenticated')::text, true);
  set local role authenticated;
  select count(*) into n from public.group_events;  if n > 0 then problems := problems || 'stranger sees the event'; end if;
  select count(*) into n from public.group_routes;  if n > 0 then problems := problems || 'stranger sees the route'; end if;
  select count(*) into n from public.event_riders(array[eid]); if n > 0 then problems := problems || 'stranger gets the poster''s name'; end if;
  begin
    insert into public.group_event_rsvps (event_id, status) values (eid, 'going');
    problems := problems || 'stranger answered';
  exception when insufficient_privilege then null; end;
  begin
    insert into public.group_events (title, starts_at, route_id) values ('Borrowed', now() + interval '1 day', rid);
    problems := problems || 'stranger took the route';
  exception when foreign_key_violation then null; end;
  reset role;

  perform set_config('request.jwt.claims', json_build_object('sub', f, 'role', 'authenticated')::text, true);
  set local role authenticated;
  perform public.request_friend(invite => code);
  reset role;
  perform set_config('request.jwt.claims', json_build_object('sub', a, 'role', 'authenticated')::text, true);
  set local role authenticated;
  perform public.accept_friend(f);
  reset role;

  perform set_config('request.jwt.claims', json_build_object('sub', f, 'role', 'authenticated')::text, true);
  set local role authenticated;
  select count(*) into n from public.group_events; if n <> 1 then problems := problems || 'friend misses the event'; end if;
  select count(*) into n from public.group_routes; if n <> 1 then problems := problems || format('friend sees %s routes, not 1', n); end if;
  select count(*) into n from public.event_riders(array[eid]) r where r.first_name = 'Alex'; if n <> 1 then problems := problems || 'friend misses the name'; end if;
  insert into public.group_event_rsvps (event_id, status) values (eid, 'going');
  update public.group_events set title = 'Mine now' where id = eid; get diagnostics n = row_count;
  if n > 0 then problems := problems || 'friend edited the event'; end if;
  delete from public.group_events where id = eid; get diagnostics n = row_count;
  if n > 0 then problems := problems || 'friend deleted the event'; end if;
  reset role;

  perform set_config('request.jwt.claims', json_build_object('sub', a, 'role', 'authenticated')::text, true);
  set local role authenticated;
  delete from public.group_routes where id = rid;
  select count(*) into n from public.group_events where id = eid and route_id is null; if n <> 1 then problems := problems || 'deleted route left on the event'; end if;
  perform public.block_rider(f);
  reset role;

  perform set_config('request.jwt.claims', json_build_object('sub', f, 'role', 'authenticated')::text, true);
  set local role authenticated;
  select count(*) into n from public.group_events; if n > 0 then problems := problems || 'blocked rider sees the event'; end if;
  reset role;

  if cardinality(problems) > 0 then
    raise exception 'EVENTS FAILED: %', array_to_string(problems, '; ');
  end if;
  raise exception 'EVENTS OK: poster, stranger, friend and blocked rider checked';
end
$$;
