-- CIQ-55: what group members can and can't see of each other. Run it like rls_own_rows.sql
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
  code text;
  n    bigint;
  problems text[] := '{}';
begin
  insert into auth.users (id, email) values (a, a || '@test.invalid'), (b, b || '@test.invalid');
  update public.profiles set first_name = 'Alex', last_name = 'Rivera' where id = a;
  insert into public.races (user_id, name, date) values (a, 'Test race', current_date + 10);

  -- A makes a group and posts an event.
  perform set_config('request.jwt.claims', json_build_object('sub', a, 'role', 'authenticated')::text, true);
  set local role authenticated;
  gid := public.create_group('Tuesday crew', null);
  select invite_code into code from public.groups where id = gid;
  insert into public.group_events (group_id, title, starts_at) values (gid, 'Hill reps', now() + interval '2 days')
    returning id into eid;
  reset role;

  -- B, not a member yet.
  perform set_config('request.jwt.claims', json_build_object('sub', b, 'role', 'authenticated')::text, true);
  set local role authenticated;
  select count(*) into n from public.groups;            if n > 0 then problems := problems || 'outsider sees the group'; end if;
  select count(*) into n from public.group_members;     if n > 0 then problems := problems || 'outsider sees members'; end if;
  select count(*) into n from public.group_events;      if n > 0 then problems := problems || 'outsider sees events'; end if;
  select count(*) into n from public.group_roster(gid); if n > 0 then problems := problems || 'outsider reads the roster'; end if;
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
  select count(*) into n from public.group_events;            if n <> 1 then problems := problems || 'member can''t see the event'; end if;
  insert into public.group_event_rsvps (event_id, status) values (eid, 'going');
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
  delete from public.group_members where group_id = gid and user_id = a; get diagnostics n = row_count;
  if n > 0 then problems := problems || 'owner left their group'; end if;
  reset role;

  perform set_config('request.jwt.claims', json_build_object('sub', b, 'role', 'authenticated')::text, true);
  set local role authenticated;
  select count(*) into n from public.group_shared_races(gid); if n <> 1 then problems := problems || 'shared race not seen'; end if;
  delete from public.group_members where group_id = gid and user_id = b; get diagnostics n = row_count;
  if n <> 1 then problems := problems || 'member could not leave'; end if;
  select count(*) into n from public.group_events;            if n > 0 then problems := problems || 'events still seen after leaving'; end if;
  reset role;

  if cardinality(problems) > 0 then
    raise exception 'GROUPS FAILED: %', array_to_string(problems, '; ');
  end if;
  raise exception 'GROUPS OK: outsider, member, owner and leaving checked';
end
$$;
