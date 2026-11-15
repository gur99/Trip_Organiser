-- Callers outside a trip learn nothing about it: not whether it exists, and not whether
-- its permanent deletion has started (M6 Checkpoint 1 review). Every write path and
-- RPC answers a non-member and a revoked session identically for a trip being deleted
-- (X), an ordinary trip (Y) and a trip that does not exist (Z). Participants with a
-- live session still get the meaningful trip_deletion_in_progress, and privileged
-- writes are still refused. Lock behavior is in tests/integration/trip-deletion.test.ts.
--
-- Trip X: Olivia (Owner) and Ethan (Editor), deletion started. Trip Y: Olivia (Owner).
-- Nora belongs to no trip.
begin;
create extension if not exists pgtap with schema extensions;

select plan(36);

-- Fixtures -------------------------------------------------------------------
insert into auth.users (instance_id, id, aud, role, email, raw_user_meta_data, created_at, updated_at)
values
  ('00000000-0000-0000-0000-000000000000', '11111111-1111-1111-1111-111111111111',
   'authenticated', 'authenticated', 'olivia@example.test', '{"display_name": "Olivia"}', now(), now()),
  ('00000000-0000-0000-0000-000000000000', '22222222-2222-2222-2222-222222222222',
   'authenticated', 'authenticated', 'ethan@example.test', '{"display_name": "Ethan"}', now(), now()),
  ('00000000-0000-0000-0000-000000000000', '33333333-3333-3333-3333-333333333333',
   'authenticated', 'authenticated', 'nora@example.test', '{"display_name": "Nora"}', now(), now());

insert into public.trips (id, name, start_date, end_date, timezone, created_by) values
  ('7a000000-0000-4000-8000-00000000000a', 'Going Away', '2026-11-01', '2026-11-03', 'Asia/Jerusalem',
   '11111111-1111-1111-1111-111111111111'),
  ('7b000000-0000-4000-8000-00000000000b', 'Staying', '2026-12-04', '2026-12-06', 'Asia/Jerusalem',
   '11111111-1111-1111-1111-111111111111');
insert into public.trip_members (trip_id, user_id, role) values
  ('7a000000-0000-4000-8000-00000000000a', '11111111-1111-1111-1111-111111111111', 'owner'),
  ('7a000000-0000-4000-8000-00000000000a', '22222222-2222-2222-2222-222222222222', 'editor'),
  ('7b000000-0000-4000-8000-00000000000b', '11111111-1111-1111-1111-111111111111', 'owner');
insert into public.group_items (id, trip_id, name) values
  ('e1000000-0000-4000-8000-00000000000a', '7a000000-0000-4000-8000-00000000000a', 'Tent'),
  ('e1000000-0000-4000-8000-00000000000b', '7b000000-0000-4000-8000-00000000000b', 'Tent');
insert into public.equipment_templates (id, slug, position)
values ('f0000000-0000-4000-8000-000000000001', 'pgtap_fixture', 1000);
insert into public.equipment_template_items (template_id, kind, name, category, position)
values ('f0000000-0000-4000-8000-000000000001', 'personal', 'Headlamp', 'electronics', 1);

-- Acts as a user with a live session (the session id is in the token, as Auth issues it).
create function pg_temp.act_as(user_id uuid, sid uuid default gen_random_uuid()) returns void
language plpgsql as $$
begin
  insert into auth.sessions (id, user_id, created_at, updated_at)
  values (sid, user_id, now(), now()) on conflict (id) do nothing;
  perform set_config('request.jwt.claims',
    json_build_object('sub', user_id, 'role', 'authenticated', 'session_id', sid)::text, true);
  execute 'set local role authenticated';
end;
$$;

-- Acts as a user whose (validly signed) token names a session that no longer exists.
create function pg_temp.act_as_revoked(user_id uuid) returns void
language plpgsql as $$
begin
  perform set_config('request.jwt.claims',
    json_build_object('sub', user_id, 'role', 'authenticated', 'session_id', gen_random_uuid())::text, true);
  execute 'set local role authenticated';
end;
$$;

-- What a statement answers: 'ok', or its SQLSTATE and message.
create function pg_temp.outcome(p_sql text) returns text
language plpgsql as $$
begin
  execute p_sql;
  return 'ok';
exception when others then
  return sqlstate || ': ' || sqlerrm;
end;
$$;

-- The distinct answers to a statement (%1$L = trip id, %2$L = that trip's item id)
-- for trip X (deleting), trip Y (ordinary) and Z (no such trip). One value means the
-- caller cannot tell the three apart.
create function pg_temp.answers(p_template text) returns text
language sql as $$
  select string_agg(distinct answer, ' | ' order by answer)
    from (values
      (pg_temp.outcome(format(p_template, '7a000000-0000-4000-8000-00000000000a', 'e1000000-0000-4000-8000-00000000000a'))),
      (pg_temp.outcome(format(p_template, '7b000000-0000-4000-8000-00000000000b', 'e1000000-0000-4000-8000-00000000000b'))),
      (pg_temp.outcome(format(p_template, '7f000000-0000-4000-8000-00000000000f', 'e1000000-0000-4000-8000-00000000000f')))
    ) a(answer)
$$;
grant execute on function pg_temp.outcome(text) to authenticated;
grant execute on function pg_temp.answers(text) to authenticated;

-- Trip X's deletion starts (and stays unfinished).
select pg_temp.act_as('11111111-1111-1111-1111-111111111111');
select lives_ok($$ select public.begin_trip_deletion('7a000000-0000-4000-8000-00000000000a', 'Going Away') $$,
  'the Owner starts deleting trip X');
reset role;

-- The same checks for an outsider and for a revoked session of X's own Editor.
create function pg_temp.checks(p_who text) returns setof text
language plpgsql as $$
begin
  return next is(pg_temp.answers($q$ insert into public.tasks (trip_id, title) values (%1$L, 'Probe') $q$),
    '42501: new row violates row-level security policy for table "tasks"',
    p_who || ': adding a task answers the same for every trip');
  return next is(pg_temp.answers($q$ insert into public.group_items (trip_id, name) values (%1$L, 'Probe') $q$),
    '42501: new row violates row-level security policy for table "group_items"',
    p_who || ': adding a group item answers the same for every trip');
  return next is(pg_temp.answers($q$ insert into public.personal_items (trip_id, name) values (%1$L, 'Probe') $q$),
    '42501: new row violates row-level security policy for table "personal_items"',
    p_who || ': adding a personal item answers the same for every trip');
  return next is(pg_temp.answers($q$ do $d$ begin
      update public.tasks set title = 'x' where trip_id = %1$L;
      if found then raise exception 'changed'; end if; end $d$ $q$),
    'ok', p_who || ': updates match nothing in any trip');
  return next is(pg_temp.answers($q$ select public.begin_trip_deletion(%1$L, 'Going Away') $q$),
    case p_who when 'outsider' then 'P0002: trip_not_found' else '42501: not authenticated' end,
    p_who || ': starting a deletion answers the same for every trip');
  return next is(pg_temp.answers($q$ select public.delete_trip(%1$L, 'Going Away') $q$),
    case p_who when 'outsider' then 'P0002: trip_not_found' else '42501: not authenticated' end,
    p_who || ': finishing a deletion answers the same for every trip');
  return next is(pg_temp.answers($q$ select * from public.apply_template(%1$L, 'f0000000-0000-4000-8000-000000000001', false, true) $q$),
    case p_who when 'outsider' then 'P0002: trip_not_found' else '42501: not authenticated' end,
    p_who || ': applying a template answers the same for every trip');
  return next is(pg_temp.answers($q$ select public.set_allocation(%2$L, '33333333-3333-3333-3333-333333333333', 1, 0) $q$),
    case p_who when 'outsider' then 'P0002: item_not_found' else '42501: not authenticated' end,
    p_who || ': assigning a share answers the same for every trip');
  return next is(pg_temp.answers($q$ select * from public.create_invite(%1$L) $q$),
    case p_who when 'outsider' then 'P0002: trip_not_found' else '42501: not authenticated' end,
    p_who || ': creating an invite link answers the same for every trip');
  return next is(pg_temp.answers($q$ select public.leave_trip(%1$L) $q$),
    case p_who when 'outsider' then 'P0002: trip_not_found' else '42501: not authenticated' end,
    p_who || ': leaving answers the same for every trip');
  return next is(pg_temp.answers($q$ select public.remove_member(%1$L, '11111111-1111-1111-1111-111111111111') $q$),
    case p_who when 'outsider' then 'P0002: trip_not_found' else '42501: not authenticated' end,
    p_who || ': removing a member answers the same for every trip');
  return next is(pg_temp.answers($q$ select public.transfer_ownership(%1$L, '33333333-3333-3333-3333-333333333333') $q$),
    case p_who when 'outsider' then 'P0002: trip_not_found' else '42501: not authenticated' end,
    p_who || ': transferring ownership answers the same for every trip');
  return next is(pg_temp.answers($q$ do $d$ begin
      if exists (select 1 from public.trip_participants(%1$L)) then raise exception 'visible'; end if; end $d$ $q$),
    'ok', p_who || ': the participant list is empty for every trip');
  return next is(pg_temp.answers($q$ do $d$ begin
      if exists (select 1 from public.trips where id = %1$L) then raise exception 'visible'; end if; end $d$ $q$),
    'ok', p_who || ': reading the trip finds nothing for every trip');
end;
$$;
grant execute on function pg_temp.checks(text) to authenticated;

select pg_temp.act_as('33333333-3333-3333-3333-333333333333');
select * from pg_temp.checks('outsider');
reset role;

select pg_temp.act_as_revoked('22222222-2222-2222-2222-222222222222');
select * from pg_temp.checks('revoked session');
reset role;

-- Participants with a live session still get the meaningful answer -----------------
select pg_temp.act_as('22222222-2222-2222-2222-222222222222');
select throws_ok($$ insert into public.tasks (trip_id, title) values ('7a000000-0000-4000-8000-00000000000a', 'Late') $$,
  '55000', 'trip_deletion_in_progress', 'a participant adding a task is told the deletion has started');
select throws_ok($$ insert into public.group_items (trip_id, name) values ('7a000000-0000-4000-8000-00000000000a', 'Late') $$,
  '55000', 'trip_deletion_in_progress', 'a participant adding a group item is told the deletion has started');
select throws_ok($$ insert into public.personal_items (trip_id, name) values ('7a000000-0000-4000-8000-00000000000a', 'Late') $$,
  '55000', 'trip_deletion_in_progress', 'a participant adding a personal item is told the deletion has started');
select throws_ok($$ select public.set_allocation('e1000000-0000-4000-8000-00000000000a', '22222222-2222-2222-2222-222222222222', 1, 0) $$,
  '55000', 'trip_deletion_in_progress', 'a participant assigning a share is told the deletion has started');
select throws_ok($$ select public.leave_trip('7a000000-0000-4000-8000-00000000000a') $$,
  '55000', 'trip_deletion_in_progress', 'a participant leaving is told the deletion has started');
reset role;

-- Privileged writes (no client role) are refused as before ---------------------------
select throws_ok($$ insert into public.tasks (trip_id, title) values ('7a000000-0000-4000-8000-00000000000a', 'Late') $$,
  '55000', 'trip_deletion_in_progress', 'a privileged task insert is still refused');
select throws_ok($$ insert into public.group_items (trip_id, name) values ('7a000000-0000-4000-8000-00000000000a', 'Late') $$,
  '55000', 'trip_deletion_in_progress', 'a privileged group item insert is still refused');

select * from finish();
rollback;
