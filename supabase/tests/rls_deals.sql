-- CIQ-275: who sees a deal; CIQ-277: reports, held deals, the owner's queue, blocking a poster.
-- Run after any change to deals, deal_reports or friendships. Makes riders A (poster), F (A's
-- friend), C and G (strangers), an owner (app_admins) and always ends with an exception that rolls everything back:
-- 'DEALS OK: …' or 'DEALS FAILED: …'.
do $$
declare
  a    uuid := gen_random_uuid();
  f    uuid := gen_random_uuid();
  c    uuid := gen_random_uuid();
  g    uuid := gen_random_uuid();   -- another stranger
  adm  uuid := gen_random_uuid();   -- an owner (app_admins)
  rid  uuid;   -- f's deal that gets reported
  fid  uuid;   -- for friends
  eid  uuid;   -- for everyone
  code text;
  n    bigint;
  problems text[] := '{}';
begin
  insert into auth.users (id, email) values (a, a || '@test.invalid'), (f, f || '@test.invalid'), (c, c || '@test.invalid'),
    (g, g || '@test.invalid'), (adm, adm || '@test.invalid');
  insert into public.app_admins (user_id) values (adm);
  update public.profiles set first_name = 'Alex', last_name = 'Rivera' where id = a;

  perform set_config('request.jwt.claims', json_build_object('sub', a, 'role', 'authenticated')::text, true);
  set local role authenticated;
  code := public.friend_code();
  insert into public.deals (kind, title, item_type, price, condition, area, audience)
    values ('listing', 'Race wheels', 'Wheels', 900, 'good', 'Boulder', 'friends') returning id into fid;
  insert into public.deals (kind, title, item_type, price, url, audience)
    values ('link', 'Chain sale', 'Chain', 25, 'https://shop.example/chain', 'everyone') returning id into eid;
  begin
    insert into public.deals (kind, title, item_type, url) values ('link', 'Bad', 'Chain', 'http://shop.example/x');
    problems := problems || 'took an http link';
  exception when check_violation then null; end;
  begin
    insert into public.deals (kind, title, item_type, url) values ('link', 'Bad', 'Chain', 'https://me@evil.example/x');
    problems := problems || 'took a link with a user name';
  exception when check_violation then null; end;
  begin
    insert into public.deals (user_id, kind, title, item_type, url) values (c, 'link', 'Spoof', 'Chain', 'https://shop.example/x');
    problems := problems || 'posted as someone else';
  exception when insufficient_privilege then null; end;
  update public.deals set expires_at = now() + interval '1 year' where id = eid;
  select count(*) into n from public.deals where id = eid and expires_at > now() + interval '31 days';
  if n > 0 then problems := problems || 'renewed past 30 days'; end if;
  reset role;

  perform set_config('request.jwt.claims', json_build_object('sub', c, 'role', 'authenticated')::text, true);
  set local role authenticated;
  select count(*) into n from public.deals; if n <> 1 then problems := problems || format('stranger sees %s deals, not 1', n); end if;
  select count(*) into n from public.deals where id = fid; if n > 0 then problems := problems || 'stranger sees a friends-only deal'; end if;
  select count(*) into n from public.deal_riders(array[fid]); if n > 0 then problems := problems || 'stranger gets the name from a friends deal'; end if;
  select count(*) into n from public.deal_riders(array[eid]) r where r.first_name = 'Alex' and r.last_initial = 'R';
  if n <> 1 then problems := problems || 'stranger misses the name on a public deal'; end if;
  update public.deals set price = 1 where id = eid; get diagnostics n = row_count;
  if n > 0 then problems := problems || 'stranger changed the deal'; end if;
  delete from public.deals where id = eid; get diagnostics n = row_count;
  if n > 0 then problems := problems || 'stranger deleted the deal'; end if;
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
  select count(*) into n from public.deals; if n <> 2 then problems := problems || format('friend sees %s deals, not 2', n); end if;
  reset role;

  -- Sold deals and expired ones leave everyone's list but the poster's.
  perform set_config('request.jwt.claims', json_build_object('sub', a, 'role', 'authenticated')::text, true);
  set local role authenticated;
  update public.deals set status = 'sold' where id = fid;
  select count(*) into n from public.deals; if n <> 2 then problems := problems || 'poster lost a sold deal'; end if;
  reset role;
  -- A stranger blocks a deal's poster from the card (CIQ-277: block_rider() takes a deal's poster).
  perform set_config('request.jwt.claims', json_build_object('sub', c, 'role', 'authenticated')::text, true);
  set local role authenticated;
  perform public.block_rider(a);
  reset role;

  perform set_config('request.jwt.claims', json_build_object('sub', f, 'role', 'authenticated')::text, true);
  set local role authenticated;
  select count(*) into n from public.deals where id = fid; if n > 0 then problems := problems || 'friend sees a sold deal'; end if;
  reset role;

  perform set_config('request.jwt.claims', json_build_object('sub', c, 'role', 'authenticated')::text, true);
  set local role authenticated;
  select count(*) into n from public.deals; if n > 0 then problems := problems || 'blocked rider sees the public deal'; end if;
  reset role;

  -- Reports (CIQ-277): f posts for everyone; a, c and g can see it.
  perform set_config('request.jwt.claims', json_build_object('sub', f, 'role', 'authenticated')::text, true);
  set local role authenticated;
  insert into public.deals (kind, title, item_type, price, url, audience)
    values ('link', 'Too good to be true', 'Wheels', 99, 'https://shop.example/w', 'everyone') returning id into rid;
  begin
    insert into public.deal_reports (deal_id, reason) values (rid, 'spam');
    problems := problems || 'poster reported their own deal';
  exception when insufficient_privilege then null; end;
  reset role;
  perform set_config('request.jwt.claims', json_build_object('sub', g, 'role', 'authenticated')::text, true);
  set local role authenticated;
  insert into public.deal_reports (deal_id, reason, note) values (rid, 'scam', 'Price makes no sense');
  begin
    insert into public.deal_reports (deal_id, reason) values (rid, 'spam');
    problems := problems || 'reported the same deal twice';
  exception when unique_violation then null; end;
  begin
    insert into public.deal_reports (deal_id, user_id, reason) values (rid, c, 'spam');
    problems := problems || 'reported as someone else';
  exception when insufficient_privilege then null; end;
  begin
    perform * from public.reported_deals();
    problems := problems || 'a rider read the owner''s queue';
  exception when insufficient_privilege then null; end;
  begin
    perform public.moderate_deal(rid, 'remove', 'scam');
    problems := problems || 'a rider removed a deal';
  exception when insufficient_privilege then null; end;
  reset role;
  perform set_config('request.jwt.claims', json_build_object('sub', a, 'role', 'authenticated')::text, true);
  set local role authenticated;
  insert into public.deal_reports (deal_id, reason) values (rid, 'scam');
  reset role;
  perform set_config('request.jwt.claims', json_build_object('sub', c, 'role', 'authenticated')::text, true);
  set local role authenticated;
  select count(*) into n from public.deals where id = rid; if n <> 1 then problems := problems || 'deal hidden at 2 reports'; end if;
  insert into public.deal_reports (deal_id, reason) values (rid, 'spam');
  select count(*) into n from public.deal_reports; if n <> 1 then problems := problems || format('reporter reads %s reports, not 1', n); end if;
  select count(*) into n from public.deals where id = rid; if n > 0 then problems := problems || 'held deal still shows at 3 reports'; end if;
  reset role;
  perform set_config('request.jwt.claims', json_build_object('sub', f, 'role', 'authenticated')::text, true);
  set local role authenticated;
  select count(*) into n from public.deal_reports; if n > 0 then problems := problems || 'poster sees who reported'; end if;
  select count(*) into n from public.deals where id = rid; if n <> 1 then problems := problems || 'poster lost their held deal'; end if;
  reset role;
  perform set_config('request.jwt.claims', json_build_object('sub', adm, 'role', 'authenticated')::text, true);
  set local role authenticated;
  select count(*) into n from public.reported_deals() q where q.id = rid and q.reports = 3 and q.held
    and (q.reasons ->> 'scam')::int = 2 and (q.reasons ->> 'spam')::int = 1 and q.notes = array['Price makes no sense'];
  if n <> 1 then problems := problems || 'owner''s queue misses the held deal or its counts'; end if;
  perform public.moderate_deal(rid, 'keep');
  select count(*) into n from public.reported_deals() q where q.id = rid; if n > 0 then problems := problems || 'kept deal still queued'; end if;
  reset role;
  perform set_config('request.jwt.claims', json_build_object('sub', g, 'role', 'authenticated')::text, true);
  set local role authenticated;
  select count(*) into n from public.deals where id = rid; if n <> 1 then problems := problems || 'kept deal stays hidden'; end if;
  reset role;
  perform set_config('request.jwt.claims', json_build_object('sub', adm, 'role', 'authenticated')::text, true);
  set local role authenticated;
  perform public.moderate_deal(rid, 'remove', 'scam');
  reset role;
  perform set_config('request.jwt.claims', json_build_object('sub', g, 'role', 'authenticated')::text, true);
  set local role authenticated;
  select count(*) into n from public.deals where id = rid; if n > 0 then problems := problems || 'removed deal still shows'; end if;
  reset role;
  perform set_config('request.jwt.claims', json_build_object('sub', f, 'role', 'authenticated')::text, true);
  set local role authenticated;
  select count(*) into n from public.deals where id = rid and removed_reason = 'scam'; if n <> 1 then problems := problems || 'poster isn''t told why it went'; end if;
  begin
    update public.deals set status = 'active', expires_at = now() + interval '30 days' where id = rid;
    problems := problems || 'poster renewed a removed deal';
  exception when raise_exception then null; end;
  begin
    update public.deals set removed_at = null where id = rid;
    problems := problems || 'poster un-removed a deal';
  exception when insufficient_privilege then null; end;
  delete from public.deals where id = rid; get diagnostics n = row_count;
  if n <> 1 then problems := problems || 'poster couldn''t delete a removed deal'; end if;
  reset role;

  -- A removed rider's deals go from everyone's list.
  update auth.users set banned_until = now() + interval '100 years' where id = a;
  perform set_config('request.jwt.claims', json_build_object('sub', f, 'role', 'authenticated')::text, true);
  set local role authenticated;
  select count(*) into n from public.deals; if n > 0 then problems := problems || 'removed rider''s deal still shows'; end if;
  reset role;

  if cardinality(problems) > 0 then
    raise exception 'DEALS FAILED: %', array_to_string(problems, '; ');
  end if;
  raise exception 'DEALS OK: poster, stranger, friend, sold, blocked, reports, held, kept, removed deals and removed riders checked';
end
$$;
