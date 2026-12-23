-- CIQ-55: what group members can and can't see of each other (and the feed, CIQ-194). Run it like rls_own_rows.sql
-- (SQL editor or the Supabase MCP execute_sql) after any change to the social tables. It makes
-- two throwaway riders, A and B, and always ends with an exception that rolls everything back:
--   'GROUPS OK: …'      every check passed
--   'GROUPS FAILED: …'  what failed
do $$
declare
  a    uuid := gen_random_uuid();
  b    uuid := gen_random_uuid();
  gid  uuid;
  eid  uuid;
  rid  uuid;
  sid  uuid;
  past uuid;
  code text;
  n    bigint;
  problems text[] := '{}';
begin
  insert into auth.users (id, email) values (a, a || '@test.invalid'), (b, b || '@test.invalid');
  update public.profiles set first_name = 'Alex', last_name = 'Rivera' where id = a;
  insert into public.races (user_id, name, date) values (a, 'Test race', current_date + 10);
  -- A's rides (CIQ-194): one before sharing is on, and Strava / Garmin ones that must never show.
  insert into public.activities (user_id, source, external_id, sport, start_time, date, moving_time_s, distance_m) values
    (a, 'upload', 'feed-before', 'cycling', now() - interval '1 day', current_date - 1, 3600, 30000),
    (a, 'upload', 'feed-after',  'cycling', now(), current_date, 3600, 30000),
    (a, 'strava', 'feed-strava', 'cycling', now(), current_date, 3600, 30000),
    (a, 'garmin', 'feed-garmin', 'cycling', now(), current_date, 3600, 30000);

  -- A makes a group and posts an event.
  perform set_config('request.jwt.claims', json_build_object('sub', a, 'role', 'authenticated')::text, true);
  set local role authenticated;
  gid := public.create_group('Tuesday crew', null);
  select invite_code into code from public.groups where id = gid;
  insert into public.group_events (group_id, title, starts_at) values (gid, 'Hill reps', now() + interval '2 days')
    returning id into eid;
  -- A's group ride (CIQ-251): a route, a segment on it, the event that scores it, and one gone by.
  insert into public.group_routes (group_id, name, line, length_m) values (gid, 'Canyon loop', '_p~iF~ps|U', 20000) returning id into rid;
  insert into public.group_segments (route_id, group_id, name, start_m, end_m, line, grade) values (rid, gid, 'The wall', 1000, 2000, '_p~iF~ps|U', 6) returning id into sid;
  update public.group_events set route_id = rid where id = eid;
  insert into public.group_events (group_id, title, starts_at, route_id) values (gid, 'Last week', now() - interval '7 days', rid) returning id into past;
  begin
    insert into public.group_segments (route_id, group_id, name, start_m, end_m, line, grade) values (rid, gid, 'Drop', 3000, 4000, '_p~iF~ps|U', -6);
    problems := problems || 'a descent became a segment';
  exception when check_violation then null; end;
  begin
    insert into public.group_event_segments (event_id, segment_id, group_id) values (past, sid, gid);
    problems := problems || 'picked a segment after the ride started';
  exception when insufficient_privilege then null; end;
  reset role;

  -- B, not a member yet.
  perform set_config('request.jwt.claims', json_build_object('sub', b, 'role', 'authenticated')::text, true);
  set local role authenticated;
  select count(*) into n from public.groups;            if n > 0 then problems := problems || 'outsider sees the group'; end if;
  select count(*) into n from public.group_members;     if n > 0 then problems := problems || 'outsider sees members'; end if;
  select count(*) into n from public.group_events;      if n > 0 then problems := problems || 'outsider sees events'; end if;
  select count(*) into n from public.group_routes;      if n > 0 then problems := problems || 'outsider sees routes'; end if;
  select count(*) into n from public.group_segments;    if n > 0 then problems := problems || 'outsider sees segments'; end if;
  select count(*) into n from public.group_ride_times;  if n > 0 then problems := problems || 'outsider sees ride times'; end if;
  select count(*) into n from public.group_ride_removed_times; if n > 0 then problems := problems || 'outsider sees removed times'; end if;
  begin
    insert into public.group_routes (group_id, name, line, length_m) values (gid, 'Spam', '_p~iF~ps|U', 2000);
    problems := problems || 'outsider added a route';
  exception when insufficient_privilege then null; end;
  select count(*) into n from public.group_roster(gid); if n > 0 then problems := problems || 'outsider reads the roster'; end if;
  select count(*) into n from public.group_feed(gid);   if n > 0 then problems := problems || 'outsider reads the feed'; end if;
  select count(*) into n from public.group_feed();      if n > 0 then problems := problems || 'outsider''s feed shows the group'; end if;
  begin
    insert into public.group_feed_reactions (group_id, item_key, kind) values (gid, 'event:' || eid, 'nice');
    problems := problems || 'outsider reacted';
  exception when insufficient_privilege then null; end;
  begin
    insert into public.group_events (group_id, title, starts_at) values (gid, 'Spam', now());
    problems := problems || 'outsider posted an event';
  exception when insufficient_privilege then null; end;
  begin
    insert into public.group_event_rsvps (event_id, status) values (eid, 'going');
    problems := problems || 'outsider answered an event';
  exception when insufficient_privilege then null; end;
  begin
    perform public.join_group('000000000000');
    problems := problems || 'joined with a wrong code';
  exception when others then null; end;
  begin
    perform public.new_invite_code(gid);
    problems := problems || 'outsider changed the code';
  exception when others then null; end;

  begin
    perform private.add_group_owner();
    problems := problems || 'called the owner trigger';
  exception when others then null; end;

  -- B joins with the code.
  perform public.join_group(upper(code));
  select count(*) into n from public.group_roster(gid);  if n <> 2 then problems := problems || format('roster has %s, not 2', n); end if;
  select count(*) into n from public.group_roster(gid) r where r.last_initial = 'R' and r.first_name = 'Alex';
  if n <> 1 then problems := problems || 'roster shows more or less than first name + initial'; end if;
  select count(*) into n from public.group_shared_races(gid); if n > 0 then problems := problems || 'races shown without sharing'; end if;
  select count(*) into n from public.races where user_id = a; if n > 0 then problems := problems || 'member reads races directly'; end if;
  select count(*) into n from public.profiles where id = a;   if n > 0 then problems := problems || 'member reads a profile directly'; end if;
  select count(*) into n from public.group_events;            if n <> 2 then problems := problems || 'member can''t see the events'; end if;
  insert into public.group_event_rsvps (event_id, status) values (eid, 'going');
  select count(*) into n from public.group_segments; if n <> 1 then problems := problems || 'member can''t see the segment'; end if;
  begin
    insert into public.group_event_segments (event_id, segment_id, group_id) values (eid, sid, gid);
    problems := problems || 'member picked segments for someone else''s ride';
  exception when insufficient_privilege then null; end;
  delete from public.group_routes where id = rid; get diagnostics n = row_count;
  if n > 0 then problems := problems || 'member removed someone else''s route'; end if;
  delete from public.group_segments where id = sid; get diagnostics n = row_count;
  if n > 0 then problems := problems || 'member removed someone else''s segment'; end if;
  select count(*) into n from public.group_feed() f where f.kind = 'event'; if n <> 2 then problems := problems || 'feed misses the events'; end if;
  select count(*) into n from public.group_feed() f where f.kind in ('ride', 'race'); if n > 0 then problems := problems || 'feed shows rides or races without sharing'; end if;
  insert into public.group_feed_reactions (group_id, item_key, kind) values (gid, 'event:' || eid, 'fire');
  begin
    insert into public.group_feed_reactions (group_id, item_key, user_id, kind) values (gid, 'event:' || eid, a, 'nice');
    problems := problems || 'reacted for someone else';
  exception when insufficient_privilege then null; end;
  update public.group_members set share_rides = true where group_id = gid and user_id = a; get diagnostics n = row_count;
  if n > 0 then problems := problems || 'member turned on someone else''s ride sharing'; end if;
  update public.group_members set on_scoreboard = true where group_id = gid and user_id = a; get diagnostics n = row_count;
  if n > 0 then problems := problems || 'member put someone else on the scoreboard'; end if;
  update public.group_members set on_scoreboard = true where group_id = gid and user_id = b; get diagnostics n = row_count;
  if n <> 1 then problems := problems || 'member couldn''t join the scoreboard'; end if;
  begin
    update public.group_members set share_rides_since = now() - interval '1 year' where user_id = b;
    problems := problems || 'member moved their sharing start';
  exception when insufficient_privilege then null; end;
  begin
    insert into public.group_event_rsvps (event_id, user_id, status) values (eid, a, 'maybe');
    problems := problems || 'answered for someone else';
  exception when insufficient_privilege then null; end;
  begin
    update public.group_members set role = 'owner' where user_id = b;
    problems := problems || 'member made themselves owner';
  exception when insufficient_privilege then null; end;
  delete from public.group_members where user_id = a;  get diagnostics n = row_count;
  if n > 0 then problems := problems || 'member removed the owner'; end if;
  delete from public.groups where id = gid;            get diagnostics n = row_count;
  if n > 0 then problems := problems || 'member deleted the group'; end if;
  update public.group_events set title = 'Mine now' where id = eid; get diagnostics n = row_count;
  if n > 0 then problems := problems || 'member edited someone else''s event'; end if;
  reset role;

  -- A shares races; B sees them. A can't leave their own group.
  perform set_config('request.jwt.claims', json_build_object('sub', a, 'role', 'authenticated')::text, true);
  set local role authenticated;
  update public.group_members set share_races = true where group_id = gid and user_id = a;
  update public.group_members set share_rides = true where group_id = gid and user_id = a;
  insert into public.group_event_segments (event_id, segment_id, group_id) values (eid, sid, gid);
  select count(*) into n from public.group_event_segments where event_id = eid; if n <> 1 then problems := problems || 'poster couldn''t pick a segment'; end if;
  select count(*) into n from public.group_feed_reactions where group_id = gid; if n <> 1 then problems := problems || 'owner can''t see the reaction'; end if;
  delete from public.group_members where group_id = gid and user_id = a; get diagnostics n = row_count;
  if n > 0 then problems := problems || 'owner left their group'; end if;
  reset role;

  -- Group ride scores (CIQ-252): the server saves A's time; members read it, only A removes it.
  insert into public.group_ride_times (event_id, segment_id, group_id, user_id, elapsed_s, started_at) values (eid, sid, gid, a, 245.3, now());
  perform set_config('request.jwt.claims', json_build_object('sub', b, 'role', 'authenticated')::text, true);
  set local role authenticated;
  select count(*) into n from public.group_ride_times; if n <> 1 then problems := problems || 'member can''t read ride times'; end if;
  begin
    insert into public.group_ride_times (event_id, segment_id, group_id, user_id, elapsed_s, started_at) values (eid, sid, gid, b, 1, now());
    problems := problems || 'member wrote their own time';
  exception when insufficient_privilege then null; end;
  delete from public.group_ride_times where user_id = a; get diagnostics n = row_count;
  if n > 0 then problems := problems || 'member removed someone else''s time'; end if;
  update public.group_event_segments set voided = true where event_id = eid; get diagnostics n = row_count;
  if n > 0 then problems := problems || 'member voided a segment'; end if;
  begin
    insert into public.group_ride_removed_times (event_id, segment_id, group_id, user_id) values (eid, sid, gid, a);
    problems := problems || 'member removed someone''s time from the results';
  exception when insufficient_privilege then null; end;
  reset role;

  perform set_config('request.jwt.claims', json_build_object('sub', a, 'role', 'authenticated')::text, true);
  set local role authenticated;
  update public.group_event_segments set voided = true where event_id = eid; get diagnostics n = row_count;
  if n <> 1 then problems := problems || 'organiser couldn''t void a segment'; end if;
  insert into public.group_ride_removed_times (event_id, segment_id, group_id, user_id) values (eid, sid, gid, a);
  select count(*) into n from public.group_ride_removed_times; if n <> 1 then problems := problems || 'organiser couldn''t remove a time'; end if;
  begin
    insert into public.group_ride_removed_times (event_id, segment_id, group_id, user_id) values (eid, sid, gid, b);
    problems := problems || 'removed a time that isn''t there';
  exception when insufficient_privilege then null; end;
  delete from public.group_routes where id = rid; get diagnostics n = row_count;
  if n > 0 then problems := problems || 'deleted a route that has results'; end if;
  delete from public.group_segments where id = sid; get diagnostics n = row_count;
  if n > 0 then problems := problems || 'deleted a segment that has results'; end if;
  reset role;

  perform set_config('request.jwt.claims', json_build_object('sub', b, 'role', 'authenticated')::text, true);
  set local role authenticated;
  select count(*) into n from public.group_shared_races(gid); if n <> 1 then problems := problems || 'shared race not seen'; end if;
  select count(*) into n from public.group_feed(gid) f where f.kind = 'race'; if n <> 1 then problems := problems || 'feed misses the shared race'; end if;
  select count(*) into n from public.group_feed(gid) f where f.kind = 'ride'; if n <> 1 then problems := problems || format('feed shows %s rides, not 1 (after sharing, not Strava or Garmin)', n); end if;
  select count(*) into n from public.group_feed(gid) f where f.kind = 'ride' and f.detail ?| array['tss', 'avgHr', 'power', 'name'];
  if n > 0 then problems := problems || 'feed ride carries more than time, distance and climbing'; end if;
  delete from public.group_members where group_id = gid and user_id = b; get diagnostics n = row_count;
  if n <> 1 then problems := problems || 'member could not leave'; end if;
  select count(*) into n from public.group_routes;            if n > 0 then problems := problems || 'routes still seen after leaving'; end if;
  select count(*) into n from public.group_ride_times;        if n > 0 then problems := problems || 'ride times still seen after leaving'; end if;
  select count(*) into n from public.group_events;            if n > 0 then problems := problems || 'events still seen after leaving'; end if;
  select count(*) into n from public.group_feed();             if n > 0 then problems := problems || 'feed still seen after leaving'; end if;
  select count(*) into n from public.group_feed_reactions;     if n > 0 then problems := problems || 'reactions still seen after leaving'; end if;
  reset role;

  if cardinality(problems) > 0 then
    raise exception 'GROUPS FAILED: %', array_to_string(problems, '; ');
  end if;
  raise exception 'GROUPS OK: outsider, member, owner, feed and leaving checked';
end
$$;
