-- Group invitations (CIQ-316). Rolls back; ends 'INVITES OK' or 'INVITES FAILED'.
do $$
declare
  a uuid := gen_random_uuid(); b uuid := gen_random_uuid(); c uuid := gen_random_uuid();
  gid uuid; n bigint; problems text[] := '{}';
begin
  insert into auth.users (id, email) values (a, a || '@test.invalid'), (b, b || '@test.invalid'), (c, c || '@test.invalid');
  update public.profiles set first_name = 'Alex', last_name = 'Rivera' where id = a;
  insert into public.friendships (user_id, friend_id, status) values (a, b, 'accepted');

  perform set_config('request.jwt.claims', json_build_object('sub', a, 'role', 'authenticated')::text, true);
  set local role authenticated;
  gid := public.create_group('Crew', null);
  begin perform public.invite_to_group(gid, c); problems := problems || 'invited a non-friend'; exception when others then null; end;
  perform public.invite_to_group(gid, b);
  perform public.invite_to_group(gid, b); -- twice is once
  select count(*) into n from public.group_invites; if n <> 1 then problems := problems || 'inviter misses the invite'; end if;
  reset role;

  perform set_config('request.jwt.claims', json_build_object('sub', c, 'role', 'authenticated')::text, true);
  set local role authenticated;
  select count(*) into n from public.group_invites; if n > 0 then problems := problems || 'stranger sees invites'; end if;
  select count(*) into n from public.my_group_invites(); if n > 0 then problems := problems || 'stranger has invites'; end if;
  begin perform public.accept_group_invite(gid); problems := problems || 'joined without an invite'; exception when others then null; end;
  begin perform public.invite_to_group(gid, a); problems := problems || 'non-member invited'; exception when others then null; end;
  begin insert into public.group_invites (group_id, user_id, invited_by) values (gid, c, a); problems := problems || 'wrote an invite directly'; exception when insufficient_privilege then null; end;
  reset role;

  perform set_config('request.jwt.claims', json_build_object('sub', b, 'role', 'authenticated')::text, true);
  set local role authenticated;
  select count(*) into n from public.my_group_invites() i where i.group_name = 'Crew' and i.first_name = 'Alex' and i.last_initial = 'R';
  if n <> 1 then problems := problems || 'invitee misses the invite'; end if;
  select count(*) into n from public.groups; if n > 0 then problems := problems || 'invitee reads the group before joining'; end if;
  perform public.accept_group_invite(gid);
  select count(*) into n from public.group_members m where m.group_id = gid and m.user_id = b and m.role <> 'owner' and not m.share_rides and not m.share_races;
  if n <> 1 then problems := problems || 'not a plain member after joining'; end if;
  select count(*) into n from public.group_invites; if n > 0 then problems := problems || 'invite left after joining'; end if;
  reset role;

  if cardinality(problems) > 0 then raise exception 'INVITES FAILED: %', array_to_string(problems, '; '); end if;
  raise exception 'INVITES OK: friends only, the invitee decides, strangers see nothing';
end
$$;
