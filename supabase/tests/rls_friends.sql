-- CIQ-253: what friends and blocked riders can and can't do. Run like rls_groups.sql after any
-- change to friendships, blocks or invite codes. Makes throwaway riders A, B and C and always
-- ends with an exception that rolls everything back: 'FRIENDS OK: …' or 'FRIENDS FAILED: …'.
do $$
declare
  a    uuid := gen_random_uuid();
  b    uuid := gen_random_uuid();
  c    uuid := gen_random_uuid();
  gid  uuid;
  code text;
  gcode text;
  n    bigint;
  r    text;
  problems text[] := '{}';
begin
  insert into auth.users (id, email) values (a, a || '@test.invalid'), (b, b || '@test.invalid'), (c, c || '@test.invalid');
  update public.profiles set first_name = 'Alex', last_name = 'Rivera' where id = a;
  insert into public.races (user_id, name, date) values (a, 'Test race', current_date + 10);

  -- A makes an invite code and a group.
  perform set_config('request.jwt.claims', json_build_object('sub', a, 'role', 'authenticated')::text, true);
  set local role authenticated;
  code := public.friend_code();
  if code <> public.friend_code() then problems := problems || 'code changes on every read'; end if;
  gid := public.create_group('Crew', null);
  select invite_code into gcode from public.groups where id = gid;
  update public.group_members set share_races = true where group_id = gid and user_id = a;
  reset role;

  -- C, a stranger.
  perform set_config('request.jwt.claims', json_build_object('sub', c, 'role', 'authenticated')::text, true);
  set local role authenticated;
  select count(*) into n from public.friend_codes;  if n > 0 then problems := problems || 'stranger reads codes'; end if;
  begin
    perform public.request_friend(target => a);
    problems := problems || 'asked without a shared group or code';
  exception when others then null; end;
  begin
    insert into public.friendships (user_id, friend_id, status) values (c, a, 'accepted');
    problems := problems || 'wrote a friendship directly';
  exception when insufficient_privilege then null; end;
  begin
    perform public.block_rider(a);
    problems := problems || 'blocked a rider they don''t know';
  exception when others then null; end;
  reset role;

  -- B asks with the link; B can't accept their own request.
  perform set_config('request.jwt.claims', json_build_object('sub', b, 'role', 'authenticated')::text, true);
  set local role authenticated;
  select count(*) into n from public.friend_preview(upper(code)) p where p.first_name = 'Alex' and p.last_initial = 'R' and not p.is_me;
  if n <> 1 then problems := problems || 'preview wrong'; end if;
  r := public.request_friend(invite => code); if r <> 'sent' then problems := problems || 'request not sent'; end if;
  begin
    perform public.accept_friend(a);
    problems := problems || 'accepted own request';
  exception when others then null; end;
  begin
    update public.friendships set status = 'accepted' where user_id = b;
    problems := problems || 'changed a status directly';
  exception when insufficient_privilege then null; end;
  select count(*) into n from public.profiles where id = a; if n > 0 then problems := problems || 'reads a profile directly'; end if;
  reset role;

  -- C sees nothing of it.
  perform set_config('request.jwt.claims', json_build_object('sub', c, 'role', 'authenticated')::text, true);
  set local role authenticated;
  select count(*) into n from public.friendships; if n > 0 then problems := problems || 'stranger sees friendships'; end if;
  reset role;

  -- A accepts.
  perform set_config('request.jwt.claims', json_build_object('sub', a, 'role', 'authenticated')::text, true);
  set local role authenticated;
  select count(*) into n from public.friends_list() f where f.state = 'incoming'; if n <> 1 then problems := problems || 'request not seen'; end if;
  perform public.accept_friend(b);
  select count(*) into n from public.friends_list() f where f.state = 'friend'; if n <> 1 then problems := problems || 'not friends after accepting'; end if;
  reset role;

  -- B joins the group and sees the shared race; then A blocks B.
  perform set_config('request.jwt.claims', json_build_object('sub', b, 'role', 'authenticated')::text, true);
  set local role authenticated;
  perform public.join_group(gcode);
  select count(*) into n from public.group_shared_races(gid); if n <> 1 then problems := problems || 'member misses the race'; end if;
  reset role;

  perform set_config('request.jwt.claims', json_build_object('sub', a, 'role', 'authenticated')::text, true);
  set local role authenticated;
  perform public.block_rider(b);
  select count(*) into n from public.friendships; if n > 0 then problems := problems || 'block kept the friendship'; end if;
  select count(*) into n from public.friends_list() f where f.state = 'blocked'; if n <> 1 then problems := problems || 'block not listed'; end if;
  reset role;

  perform set_config('request.jwt.claims', json_build_object('sub', b, 'role', 'authenticated')::text, true);
  set local role authenticated;
  select count(*) into n from public.rider_blocks;               if n > 0 then problems := problems || 'blocked rider sees the block'; end if;
  select count(*) into n from public.friend_preview(code);       if n > 0 then problems := problems || 'blocked rider previews the link'; end if;
  select count(*) into n from public.group_shared_races(gid);    if n > 0 then problems := problems || 'blocked rider sees the race'; end if;
  select count(*) into n from public.group_feed(gid) f where f.kind in ('race', 'ride'); if n > 0 then problems := problems || 'blocked rider sees it in the feed'; end if;
  begin
    perform public.request_friend(invite => code);
    problems := problems || 'blocked rider asked with the link';
  exception when others then null; end;
  perform public.request_friend(target => a); -- silent: no error, and A never sees it
  delete from public.rider_blocks where user_id = a; get diagnostics n = row_count;
  if n > 0 then problems := problems || 'blocked rider unblocked themselves'; end if;
  reset role;

  perform set_config('request.jwt.claims', json_build_object('sub', a, 'role', 'authenticated')::text, true);
  set local role authenticated;
  select count(*) into n from public.friends_list() f where f.state = 'incoming'; if n > 0 then problems := problems || 'blocked rider''s request shows'; end if;
  begin
    perform public.accept_friend(b);
    problems := problems || 'accepted a blocked rider';
  exception when others then null; end;
  delete from public.rider_blocks where blocked_id = b; get diagnostics n = row_count;
  if n <> 1 then problems := problems || 'could not unblock'; end if;
  perform public.friend_code(true);
  reset role;

  perform set_config('request.jwt.claims', json_build_object('sub', c, 'role', 'authenticated')::text, true);
  set local role authenticated;
  select count(*) into n from public.friend_preview(code); if n > 0 then problems := problems || 'old link still works'; end if;
  reset role;

  -- CIQ-315: beta testers see each other's names and can ask without a group; others can't.
  insert into public.entitlements (user_id, tier, source) values (a, 'base', 'beta'), (c, 'base', 'beta');
  update public.profiles set first_name = 'Casey' where id = c;
  perform set_config('request.jwt.claims', json_build_object('sub', b, 'role', 'authenticated')::text, true);
  set local role authenticated;
  select count(*) into n from public.beta_riders(); if n > 0 then problems := problems || 'non-tester lists testers'; end if;
  reset role;

  perform set_config('request.jwt.claims', json_build_object('sub', c, 'role', 'authenticated')::text, true);
  set local role authenticated;
  select count(*) into n from public.beta_riders() t where t.user_id = a and t.first_name = 'Alex' and t.last_initial = 'R';
  if n <> 1 then problems := problems || 'tester misses a tester'; end if;
  select count(*) into n from public.beta_riders() t where t.user_id in (b, c); if n > 0 then problems := problems || 'lists self or a non-tester'; end if;
  r := public.request_friend(target => a); if r <> 'sent' then problems := problems || 'tester could not ask a tester'; end if;
  begin
    perform public.request_friend(target => b);
    problems := problems || 'tester asked a non-tester without a group';
  exception when others then null; end;
  reset role;

  -- A blocks C: neither lists the other, and C can't ask again.
  perform set_config('request.jwt.claims', json_build_object('sub', a, 'role', 'authenticated')::text, true);
  set local role authenticated;
  perform public.block_rider(c);
  select count(*) into n from public.beta_riders() t where t.user_id = c; if n > 0 then problems := problems || 'blocker still lists them'; end if;
  reset role;

  perform set_config('request.jwt.claims', json_build_object('sub', c, 'role', 'authenticated')::text, true);
  set local role authenticated;
  select count(*) into n from public.beta_riders() t where t.user_id = a; if n > 0 then problems := problems || 'blocked tester still lists them'; end if;
  begin
    perform public.request_friend(target => a);
    problems := problems || 'blocked tester asked';
  exception when others then null; end;
  reset role;

  if cardinality(problems) > 0 then
    raise exception 'FRIENDS FAILED: %', array_to_string(problems, '; ');
  end if;
  raise exception 'FRIENDS OK: stranger, request, accept, block, new code and beta testers checked';
end
$$;
