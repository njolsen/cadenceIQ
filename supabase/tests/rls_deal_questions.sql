-- CIQ-279: questions and answers on deals. Run after any change to deals or deal_questions.
-- Makes riders A (poster), B and C (other riders) and D (blocked by A), a deal for everyone and a
-- friends-only one, and always ends with an exception that rolls everything back:
-- 'DEAL QUESTIONS OK: …' or 'DEAL QUESTIONS FAILED: …'.
do $$
declare
  a    uuid := gen_random_uuid();
  b    uuid := gen_random_uuid();
  c    uuid := gen_random_uuid();
  d    uuid := gen_random_uuid();
  pub  uuid;   -- a's deal for everyone
  fr   uuid;   -- a's deal for friends (nobody is a's friend)
  qb   uuid;   -- b's question on pub
  qd   uuid;   -- d's question on pub, from before a blocked d
  ans  uuid;
  n    bigint;
  problems text[] := '{}';
begin
  insert into auth.users (id, email) values (a, a || '@test.invalid'), (b, b || '@test.invalid'), (c, c || '@test.invalid'), (d, d || '@test.invalid');
  update public.profiles set first_name = 'Bee', last_name = 'Rider' where id = b;

  perform set_config('request.jwt.claims', json_build_object('sub', a, 'role', 'authenticated')::text, true);
  set local role authenticated;
  insert into public.deals (kind, title, item_type, price, condition, audience) values ('listing', 'Wheels', 'Wheels', 500, 'good', 'everyone') returning id into pub;
  insert into public.deals (kind, title, item_type, price, condition, audience) values ('listing', 'Saddle', 'Saddle', 50, 'good', 'friends') returning id into fr;
  begin
    insert into public.deal_questions (deal_id, body) values (pub, 'Asking myself');
    problems := problems || 'poster asked a question on their own deal';
  exception when insufficient_privilege then null; end;
  reset role;

  -- d asks first, then a blocks d.
  perform set_config('request.jwt.claims', json_build_object('sub', d, 'role', 'authenticated')::text, true);
  set local role authenticated;
  insert into public.deal_questions (deal_id, body) values (pub, 'Still for sale?') returning id into qd;
  reset role;
  insert into public.rider_blocks (user_id, blocked_id) values (a, d);

  perform set_config('request.jwt.claims', json_build_object('sub', b, 'role', 'authenticated')::text, true);
  set local role authenticated;
  insert into public.deal_questions (deal_id, body) values (pub, '  What size?  ') returning id into qb;
  select count(*) into n from public.deal_questions where id = qb and body = 'What size?';
  if n <> 1 then problems := problems || 'body not trimmed'; end if;
  begin
    insert into public.deal_questions (deal_id, body) values (fr, 'Can I see it?');
    problems := problems || 'asked on a friends-only deal they can''t see';
  exception when insufficient_privilege then null; end;
  begin
    insert into public.deal_questions (deal_id, user_id, body) values (pub, c, 'Spoofed');
    problems := problems || 'wrote as someone else';
  exception when insufficient_privilege then null; end;
  begin
    insert into public.deal_questions (deal_id, body) values (pub, '   ');
    problems := problems || 'took an empty question';
  exception when check_violation then null; end;
  reset role;

  -- c reads b's question and can't answer it or delete it.
  perform set_config('request.jwt.claims', json_build_object('sub', c, 'role', 'authenticated')::text, true);
  set local role authenticated;
  select count(*) into n from public.deal_questions where deal_id = pub;
  if n <> 2 then problems := problems || format('rider sees %s questions on a deal for everyone, not 2', n); end if;
  select count(*) into n from public.deal_question_riders(array[pub]) r where r.first_name = 'Bee' and r.last_initial = 'R';
  if n <> 1 then problems := problems || 'names: asker not named'; end if;
  begin
    insert into public.deal_questions (deal_id, parent_id, body) values (pub, qb, 'Butting in');
    problems := problems || 'a third rider answered someone else''s question';
  exception when insufficient_privilege then null; end;
  delete from public.deal_questions where id = qb;
  get diagnostics n = row_count;
  if n <> 0 then problems := problems || 'a rider deleted someone else''s question'; end if;
  reset role;

  -- a answers b; a doesn't see d's question (blocked); a deletes d's anyway? Not visible, so no.
  perform set_config('request.jwt.claims', json_build_object('sub', a, 'role', 'authenticated')::text, true);
  set local role authenticated;
  insert into public.deal_questions (deal_id, parent_id, body) values (pub, qb, '58 cm') returning id into ans;
  select count(*) into n from public.deal_questions where id = qd;
  if n <> 0 then problems := problems || 'poster sees a question by a rider they blocked'; end if;
  begin
    insert into public.deal_questions (deal_id, parent_id, body) values (pub, ans, 'Nested');
    problems := problems || 'answered an answer';
  exception when raise_exception then null; end;
  begin
    insert into public.deal_questions (deal_id, parent_id, body) values (fr, qb, 'Wrong deal');
    problems := problems || 'answered a question from another deal';
  exception when raise_exception then null; end;
  reset role;

  -- b follows up in their own thread; d still sees nothing (can't see the deal now).
  perform set_config('request.jwt.claims', json_build_object('sub', b, 'role', 'authenticated')::text, true);
  set local role authenticated;
  insert into public.deal_questions (deal_id, parent_id, body) values (pub, qb, 'Thanks, I''ll take it');
  reset role;
  perform set_config('request.jwt.claims', json_build_object('sub', d, 'role', 'authenticated')::text, true);
  set local role authenticated;
  select count(*) into n from public.deal_questions where deal_id = pub;
  if n <> 0 then problems := problems || 'blocked rider still reads the deal''s questions'; end if;
  reset role;

  -- c blocks b: c no longer sees b's question or b's follow-up, still sees a's answer.
  insert into public.rider_blocks (user_id, blocked_id) values (c, b);
  perform set_config('request.jwt.claims', json_build_object('sub', c, 'role', 'authenticated')::text, true);
  set local role authenticated;
  select count(*) into n from public.deal_questions where deal_id = pub and user_id = b;
  if n <> 0 then problems := problems || 'reads questions by a rider they blocked'; end if;
  select count(*) into n from public.deal_question_riders(array[pub]) r where r.user_id = b;
  if n <> 0 then problems := problems || 'names: a blocked rider named'; end if;
  reset role;

  -- Rate limit: 5 in a minute.
  perform set_config('request.jwt.claims', json_build_object('sub', c, 'role', 'authenticated')::text, true);
  set local role authenticated;
  begin
    for i in 1..6 loop insert into public.deal_questions (deal_id, body) values (pub, 'Q ' || i); end loop;
    problems := problems || 'took 6 questions in a minute';
  exception when raise_exception then null; end;
  reset role;

  -- Sold: no new questions.
  update public.deals set status = 'sold' where id = pub;
  perform set_config('request.jwt.claims', json_build_object('sub', b, 'role', 'authenticated')::text, true);
  set local role authenticated;
  begin
    insert into public.deal_questions (deal_id, body) values (pub, 'Too late?');
    problems := problems || 'asked on a sold deal';
  exception when insufficient_privilege then null; end;
  reset role;

  -- The poster deletes b's question (and with it the thread); b's own delete works on their rows.
  perform set_config('request.jwt.claims', json_build_object('sub', a, 'role', 'authenticated')::text, true);
  set local role authenticated;
  delete from public.deal_questions where id = qb;
  get diagnostics n = row_count;
  if n <> 1 then problems := problems || 'poster couldn''t delete a question on their deal'; end if;
  reset role;
  select count(*) into n from public.deal_questions where parent_id = qb;
  if n <> 0 then problems := problems || 'answers stayed after their question was deleted'; end if;

  -- Deleting the deal deletes its questions.
  delete from public.deals where id = pub;
  select count(*) into n from public.deal_questions where deal_id = pub;
  if n <> 0 then problems := problems || 'questions stayed after the deal was deleted'; end if;

  if cardinality(problems) > 0 then
    raise exception 'DEAL QUESTIONS FAILED: %', array_to_string(problems, '; ');
  end if;
  raise exception 'DEAL QUESTIONS OK: ask, answer, threads, names, blocks, spoofing, limits, sold and deletes checked';
end
$$;
