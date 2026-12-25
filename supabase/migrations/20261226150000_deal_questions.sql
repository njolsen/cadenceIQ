-- CIQ-279: questions and answers on a deal.
-- A rider who can see a deal (not its poster) asks a question under it; the deal's poster, or
-- whoever asked, answers in that question's thread. Everyone who can see the deal sees them, except
-- questions and answers by a rider either side has blocked, or by a removed rider. The writer
-- deletes their own; the deal's poster can delete any on their deal. No edits. Deleting the deal
-- deletes its questions, and an account its rider's. 30 a day per rider, 5 in any minute
-- (`question_limit`). Names come through deal_question_riders(): first name, last initial, photo.
-- CadenceIQ never shows an email or phone number; the app keeps them out of what's posted.

-- Whether the caller may see what this rider wrote: their own, or anyone not removed and not
-- blocked either way.
create function private.can_see_writer(writer uuid)
returns boolean language sql stable security definer set search_path = '' as $$
  select writer = (select auth.uid()) or (
    not exists (select 1 from auth.users u where u.id = writer and u.banned_until > now())
    and not private.has_blocked(writer, (select auth.uid()))
    and not private.has_blocked((select auth.uid()), writer));
$$;
revoke execute on function private.can_see_writer(uuid) from public, anon;
grant execute on function private.can_see_writer(uuid) to authenticated;

create table public.deal_questions (
  id         uuid primary key default gen_random_uuid(),
  deal_id    uuid not null references public.deals (id) on delete cascade,
  user_id    uuid not null default auth.uid() references auth.users (id) on delete cascade,
  parent_id  uuid references public.deal_questions (id) on delete cascade,
  body       text not null check (char_length(btrim(body)) between 1 and 500),
  created_at timestamptz not null default now()
);
create index deal_questions_deal_idx on public.deal_questions (deal_id, created_at);
create index deal_questions_user_idx on public.deal_questions (user_id, created_at);
create index deal_questions_parent_idx on public.deal_questions (parent_id);

-- A thread is one level: an answer's parent is a question on the same deal. Rate limits.
create function private.deal_questions_guard() returns trigger language plpgsql security definer set search_path = '' as $$
declare
  parent public.deal_questions;
begin
  if new.parent_id is not null then
    select * into parent from public.deal_questions q where q.id = new.parent_id;
    if parent.id is null or parent.deal_id <> new.deal_id or parent.parent_id is not null then
      raise exception 'question_thread' using errcode = 'P0001', hint = 'Answer a question on the same deal';
    end if;
  end if;
  if (select count(*) from public.deal_questions q where q.user_id = new.user_id and q.created_at > now() - interval '1 day') >= 30 then
    raise exception 'question_limit' using errcode = 'P0001', hint = 'At most 30 questions and answers a day';
  end if;
  if (select count(*) from public.deal_questions q where q.user_id = new.user_id and q.created_at > now() - interval '1 minute') >= 5 then
    raise exception 'question_limit' using errcode = 'P0001', hint = 'At most 5 in a minute';
  end if;
  new.body := btrim(new.body);
  new.created_at := now();
  return new;
end $$;
revoke execute on function private.deal_questions_guard() from public, anon, authenticated;
create trigger deal_questions_guard before insert on public.deal_questions
  for each row execute function private.deal_questions_guard();

alter table public.deal_questions enable row level security;
revoke all on public.deal_questions from anon, authenticated;
grant select, delete on public.deal_questions to authenticated;
grant insert (deal_id, parent_id, body) on public.deal_questions to authenticated;

-- Read: on a deal the rider can see (the deals read policy applies inside), by a writer they may see.
create policy "Riders read questions on deals they may see" on public.deal_questions for select to authenticated
  using (exists (select 1 from public.deals d where d.id = deal_id) and private.can_see_writer(user_id));

-- Ask: on an active, unexpired deal the rider can see that isn't theirs. Answer: the deal's poster
-- or whoever asked, while the deal is active.
create policy "Riders ask and answer" on public.deal_questions for insert to authenticated
  with check (
    user_id = (select auth.uid())
    and exists (select 1 from public.deals d
                where d.id = deal_id and d.status = 'active' and d.expires_at > now() and d.removed_at is null
                  and ((parent_id is null and d.user_id <> (select auth.uid()))
                       or (parent_id is not null and (d.user_id = (select auth.uid())
                           or exists (select 1 from public.deal_questions p where p.id = parent_id and p.user_id = (select auth.uid())))))));

-- Delete: your own, or any on your deal.
create policy "Writers and posters delete" on public.deal_questions for delete to authenticated
  using (user_id = (select auth.uid())
         or exists (select 1 from public.deals d where d.id = deal_id and d.user_id = (select auth.uid())));

-- Names of the riders who wrote the questions the caller can read on these deals.
create function public.deal_question_riders(ids uuid[])
returns table (user_id uuid, first_name text, last_initial text, avatar_url text)
language sql stable security definer set search_path = '' as $$
  select distinct p.id,
         nullif(btrim(p.first_name), ''), nullif(left(btrim(coalesce(p.last_name, '')), 1), ''), p.avatar_url
  from public.deal_questions q
  join public.deals d on d.id = q.deal_id
  join public.profiles p on p.id = q.user_id
  where q.deal_id = any(ids[1:200])
    and private.can_see_writer(q.user_id)
    and (d.user_id = (select auth.uid())
         or (d.status = 'active' and d.expires_at > now() and d.removed_at is null
             and private.can_see_deal(d.user_id, d.audience) and not private.deal_held(d.id, d.reviewed_at)));
$$;
revoke execute on function public.deal_question_riders(uuid[]) from public, anon;
grant execute on function public.deal_question_riders(uuid[]) to authenticated;
