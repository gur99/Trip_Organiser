-- Shared trip tasks (M4).
-- Trip A: Olivia (Owner), Ethan and Liam (Editors). Trip B: Maya (Owner).
-- Trip D: Olivia (Owner) and Ethan (Editor), used for permanent deletion.
-- Nora belongs to no trip. Races between transactions (field-level last write wins,
-- assignment vs removal, writes vs deletion) are in tests/integration/tasks.test.ts.
begin;
create extension if not exists pgtap with schema extensions;
-- Change signals are deferred to commit (D51); this file checks counters mid-transaction.
set constraints all immediate;

select plan(99);

-- Fixtures -------------------------------------------------------------------
insert into auth.users (instance_id, id, aud, role, email, raw_user_meta_data, created_at, updated_at)
values
  ('00000000-0000-0000-0000-000000000000', '11111111-1111-1111-1111-111111111111',
   'authenticated', 'authenticated', 'olivia@example.test', '{"display_name": "Olivia"}', now(), now()),
  ('00000000-0000-0000-0000-000000000000', '22222222-2222-2222-2222-222222222222',
   'authenticated', 'authenticated', 'ethan@example.test', '{"display_name": "Ethan"}', now(), now()),
  ('00000000-0000-0000-0000-000000000000', '33333333-3333-3333-3333-333333333333',
   'authenticated', 'authenticated', 'nora@example.test', '{"display_name": "Nora"}', now(), now()),
  ('00000000-0000-0000-0000-000000000000', '44444444-4444-4444-4444-444444444444',
   'authenticated', 'authenticated', 'maya@example.test', '{"display_name": "Maya"}', now(), now()),
  ('00000000-0000-0000-0000-000000000000', '55555555-5555-5555-5555-555555555555',
   'authenticated', 'authenticated', 'liam@example.test', '{"display_name": "Liam"}', now(), now());

insert into public.trips (id, name, start_date, end_date, timezone, created_by) values
  ('7a000000-0000-4000-8000-00000000000a', 'Negev Trek', '2026-11-01', '2026-11-03', 'Asia/Jerusalem',
   '11111111-1111-1111-1111-111111111111'),
  ('7b000000-0000-4000-8000-00000000000b', 'Lisbon Weekend', '2026-12-04', '2026-12-06', 'Europe/Lisbon',
   '44444444-4444-4444-4444-444444444444'),
  ('7d000000-0000-4000-8000-00000000000d', 'Old Plans', '2026-12-10', '2026-12-11', 'Asia/Jerusalem',
   '11111111-1111-1111-1111-111111111111');
insert into public.trip_members (trip_id, user_id, role) values
  ('7a000000-0000-4000-8000-00000000000a', '11111111-1111-1111-1111-111111111111', 'owner'),
  ('7a000000-0000-4000-8000-00000000000a', '22222222-2222-2222-2222-222222222222', 'editor'),
  ('7a000000-0000-4000-8000-00000000000a', '55555555-5555-5555-5555-555555555555', 'editor'),
  ('7b000000-0000-4000-8000-00000000000b', '44444444-4444-4444-4444-444444444444', 'owner'),
  ('7d000000-0000-4000-8000-00000000000d', '11111111-1111-1111-1111-111111111111', 'owner'),
  ('7d000000-0000-4000-8000-00000000000d', '22222222-2222-2222-2222-222222222222', 'editor');

insert into public.tasks (id, trip_id, title, assignee_id, status) values
  ('a1000000-0000-4000-8000-000000000001', '7a000000-0000-4000-8000-00000000000a', 'Book the jeep',
   '22222222-2222-2222-2222-222222222222', 'todo'),
  ('a1000000-0000-4000-8000-000000000002', '7a000000-0000-4000-8000-00000000000a', 'Buy gas canisters',
   '22222222-2222-2222-2222-222222222222', 'in_progress'),
  ('a1000000-0000-4000-8000-000000000003', '7a000000-0000-4000-8000-00000000000a', 'Print the trail map',
   '55555555-5555-5555-5555-555555555555', 'todo'),
  ('a1000000-0000-4000-8000-000000000004', '7a000000-0000-4000-8000-00000000000a', 'Check the weather',
   null, 'todo'),
  ('b1000000-0000-4000-8000-000000000001', '7b000000-0000-4000-8000-00000000000b', 'Reserve the tram tour',
   '44444444-4444-4444-4444-444444444444', 'todo'),
  ('d1000000-0000-4000-8000-000000000001', '7d000000-0000-4000-8000-00000000000d', 'Cancel the hut',
   '22222222-2222-2222-2222-222222222222', 'todo');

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

-- Acts as a user whose (validly signed) token names a session that no longer exists,
-- as after a password change or sign-out everywhere.
create function pg_temp.act_as_revoked(user_id uuid) returns void
language plpgsql as $$
begin
  perform set_config('request.jwt.claims',
    json_build_object('sub', user_id, 'role', 'authenticated', 'session_id', gen_random_uuid())::text, true);
  execute 'set local role authenticated';
end;
$$;

-- Runs a statement as the current role and returns how many rows it changed.
create function pg_temp.affected(p_sql text) returns integer
language plpgsql as $$
declare
  n integer;
begin
  execute p_sql;
  get diagnostics n = row_count;
  return n;
end;
$$;
grant execute on function pg_temp.affected(text) to authenticated, anon;

-- Adds a task as the current role (clients cannot choose ids) and remembers its id
-- under test.<name>; pg_temp.task(<name>) returns it.
create function pg_temp.add_task(p_name text, p_sql text) returns void
language plpgsql as $$
declare
  new_id uuid;
begin
  execute p_sql || ' returning id' into new_id;
  perform set_config('test.' || p_name, new_id::text, true);
end;
$$;
grant execute on function pg_temp.add_task(text, text) to authenticated;

create function pg_temp.task(p_name text) returns uuid
language sql as $$ select current_setting('test.' || p_name)::uuid $$;
grant execute on function pg_temp.task(text) to authenticated;

create function pg_temp.tasks_version(p_trip uuid) returns bigint
language sql as $$ select tasks_version from public.trip_signals where trip_id = p_trip $$;

-- Privileges --------------------------------------------------------------------
select ok((select relrowsecurity from pg_class where oid = 'public.tasks'::regclass), 'RLS is on for tasks');
select ok(not has_table_privilege('anon', 'public.tasks', 'SELECT'), 'anonymous visitors cannot read tasks');
select ok(not has_table_privilege('anon', 'public.tasks', 'INSERT'), 'anonymous visitors cannot add tasks');
select ok(not has_column_privilege('authenticated', 'public.tasks', 'id', 'INSERT'), 'clients cannot choose a task id');
select ok(not has_column_privilege('authenticated', 'public.tasks', 'completed_at', 'INSERT'),
  'clients cannot set the completion time when adding');
select ok(not has_column_privilege('authenticated', 'public.tasks', 'completed_at', 'UPDATE'),
  'clients cannot set the completion time when editing');
select ok(not has_column_privilege('authenticated', 'public.tasks', 'version', 'INSERT'), 'clients cannot set version');
select ok(not has_column_privilege('authenticated', 'public.tasks', 'version', 'UPDATE'), 'clients cannot change version');
select ok(not has_column_privilege('authenticated', 'public.tasks', 'created_by', 'INSERT'),
  'clients cannot claim someone else created a task');
select ok(not has_column_privilege('authenticated', 'public.tasks', 'trip_id', 'UPDATE'),
  'clients cannot move a task to another trip');
select ok(not has_column_privilege('authenticated', 'public.tasks', 'updated_at', 'UPDATE'),
  'clients cannot set timestamps');
select is_empty(
  $$ select tablename from pg_publication_tables where pubname = 'supabase_realtime' and tablename = 'tasks' $$,
  'tasks are never published to Realtime (D41)');
select ok(has_column_privilege('authenticated', 'public.trip_signals', 'tasks_version', 'SELECT'),
  'members can read the tasks change counter');


-- Owner and Editor: full access to every task of their trip -------------------------
select pg_temp.act_as('11111111-1111-1111-1111-111111111111');
select is((select count(*)::int from public.tasks where trip_id = '7a000000-0000-4000-8000-00000000000a'), 4,
  'the Owner sees every task of the trip');
select is_empty($$ select id from public.tasks where trip_id = '7b000000-0000-4000-8000-00000000000b' $$,
  'the Owner sees no tasks of a trip they are not in');
select lives_ok(
  $$ select pg_temp.add_task('first_aid', $q$ insert into public.tasks (trip_id, title)
       values ('7a000000-0000-4000-8000-00000000000a', 'Pack the first-aid kit') $q$) $$,
  'the Owner adds a task');
reset role;
select is((select created_by from public.tasks where id = pg_temp.task('first_aid')),
  '11111111-1111-1111-1111-111111111111'::uuid, 'created_by records the caller');
select is((select status::text from public.tasks where id = pg_temp.task('first_aid')), 'todo',
  'a new task starts as To do');
select is((select assignee_id from public.tasks where id = pg_temp.task('first_aid')), null,
  'a new task starts unassigned');

select pg_temp.act_as('22222222-2222-2222-2222-222222222222');
select is((select count(*)::int from public.tasks where trip_id = '7a000000-0000-4000-8000-00000000000a'), 5,
  'an Editor sees every task of the trip, including other people''s');
select lives_ok(
  $$ select pg_temp.add_task('sleeping_bags', $q$ insert into public.tasks (trip_id, title, description, assignee_id, due_date)
       values ('7a000000-0000-4000-8000-00000000000a', 'Rent sleeping bags', 'Two adult, one child',
               '11111111-1111-1111-1111-111111111111', '2026-10-30') $q$) $$,
  'an Editor adds a task assigned to the Owner');
select is(pg_temp.affected($$ update public.tasks set title = 'Pack the first-aid kit (big one)'
                               where id = pg_temp.task('first_aid') $$), 1,
  'an Editor edits a task the Owner created');
select is(pg_temp.affected($$ update public.tasks set assignee_id = '22222222-2222-2222-2222-222222222222'
                               where id = 'a1000000-0000-4000-8000-000000000004' $$), 1,
  'an Editor assigns an unassigned task to themselves');
select is(pg_temp.affected($$ update public.tasks set assignee_id = null
                               where id = 'a1000000-0000-4000-8000-000000000003' $$), 1,
  'an Editor unassigns someone else''s task');
select is(pg_temp.affected($$ update public.tasks set status = 'completed'
                               where id = pg_temp.task('sleeping_bags') $$), 1,
  'an Editor completes a task assigned to someone else');
select is(pg_temp.affected($$ delete from public.tasks where id = pg_temp.task('first_aid') $$), 1,
  'an Editor deletes a task the Owner created');
select throws_ok(
  $$ insert into public.tasks (trip_id, title) values ('7b000000-0000-4000-8000-00000000000b', 'Sneak in') $$,
  '42501', null, 'an Editor cannot add a task to a trip they are not in');
select is(pg_temp.affected($$ update public.tasks set title = 'Hijacked'
                               where id = 'b1000000-0000-4000-8000-000000000001' $$), 0,
  'an Editor cannot edit another trip''s task');
select throws_ok(
  $$ update public.tasks set trip_id = '7b000000-0000-4000-8000-00000000000b'
      where id = 'a1000000-0000-4000-8000-000000000001' $$,
  '42501', null, 'a task cannot be moved to another trip');
select throws_ok(
  $$ update public.tasks set completed_at = now() where id = 'a1000000-0000-4000-8000-000000000001' $$,
  '42501', null, 'the completion time cannot be written directly');
select throws_ok(
  $$ insert into public.tasks (trip_id, title, created_by) values ('7a000000-0000-4000-8000-00000000000a', 'Spoof',
       '11111111-1111-1111-1111-111111111111') $$,
  '42501', null, 'created_by cannot be supplied');
reset role;

-- Non-members, anonymous visitors and revoked sessions see and change nothing ----------
select pg_temp.act_as('33333333-3333-3333-3333-333333333333');
select is_empty($$ select id from public.tasks $$, 'a non-member sees no tasks');
select throws_ok(
  $$ insert into public.tasks (trip_id, title) values ('7a000000-0000-4000-8000-00000000000a', 'Intruder') $$,
  '42501', null, 'a non-member cannot add a task');
select is(pg_temp.affected($$ update public.tasks set title = 'Defaced'
                               where id = 'a1000000-0000-4000-8000-000000000001' $$), 0,
  'a non-member cannot edit a task');
select is(pg_temp.affected($$ update public.tasks set status = 'completed'
                               where id = 'a1000000-0000-4000-8000-000000000001' $$), 0,
  'a non-member cannot complete a task');
select is(pg_temp.affected($$ delete from public.tasks where id = 'a1000000-0000-4000-8000-000000000001' $$), 0,
  'a non-member cannot delete a task');
select is_empty($$ select tasks_version from public.trip_signals where trip_id = '7a000000-0000-4000-8000-00000000000a' $$,
  'a non-member cannot read the trip''s task counter');
reset role;

set local role anon;
select throws_ok($$ select id from public.tasks $$, '42501', null, 'anonymous visitors are refused');
reset role;

select pg_temp.act_as_revoked('22222222-2222-2222-2222-222222222222');
select is_empty($$ select id from public.tasks $$, 'a revoked session sees no tasks');
select throws_ok(
  $$ insert into public.tasks (trip_id, title) values ('7a000000-0000-4000-8000-00000000000a', 'After sign-out') $$,
  '42501', null, 'a revoked session cannot add a task');
select is(pg_temp.affected($$ update public.tasks set title = 'After sign-out'
                               where id = 'a1000000-0000-4000-8000-000000000001' $$), 0,
  'a revoked session cannot edit a task');
select is(pg_temp.affected($$ delete from public.tasks where id = 'a1000000-0000-4000-8000-000000000001' $$), 0,
  'a revoked session cannot delete a task');
reset role;
select is((select count(*)::int from public.tasks where trip_id = '7a000000-0000-4000-8000-00000000000a'), 5,
  'nothing was changed by refused callers');
select is((select title from public.tasks where id = 'a1000000-0000-4000-8000-000000000001'), 'Book the jeep',
  'the task title is untouched');

-- The assignee must be a participant of the same trip ----------------------------------
select pg_temp.act_as('22222222-2222-2222-2222-222222222222');
select throws_ok(
  $$ insert into public.tasks (trip_id, title, assignee_id) values ('7a000000-0000-4000-8000-00000000000a',
       'For a stranger', '33333333-3333-3333-3333-333333333333') $$,
  '23503', null, 'a task cannot be assigned to someone outside every trip');
select throws_ok(
  $$ insert into public.tasks (trip_id, title, assignee_id) values ('7a000000-0000-4000-8000-00000000000a',
       'For another trip''s member', '44444444-4444-4444-4444-444444444444') $$,
  '23503', null, 'a task cannot be assigned to a member of another trip');
select throws_ok(
  $$ update public.tasks set assignee_id = '33333333-3333-3333-3333-333333333333'
      where id = 'a1000000-0000-4000-8000-000000000001' $$,
  '23503', null, 'a task cannot be reassigned to a non-participant');
select throws_ok(
  $$ update public.tasks set assignee_id = '44444444-4444-4444-4444-444444444444'
      where id = 'a1000000-0000-4000-8000-000000000001' $$,
  '23503', null, 'a task cannot be reassigned to a member of another trip');
select lives_ok(
  $$ update public.tasks set assignee_id = '55555555-5555-5555-5555-555555555555'
      where id = 'a1000000-0000-4000-8000-000000000003' $$,
  'a task can be reassigned to another participant');
reset role;

-- Validation ------------------------------------------------------------------------
select pg_temp.act_as('22222222-2222-2222-2222-222222222222');
select throws_ok($$ insert into public.tasks (trip_id, title) values ('7a000000-0000-4000-8000-00000000000a', '') $$,
  '23514', null, 'an empty title is rejected');
select throws_ok($$ insert into public.tasks (trip_id, title) values ('7a000000-0000-4000-8000-00000000000a', ' Pad ') $$,
  '23514', null, 'an untrimmed title is rejected');
select throws_ok(
  $$ insert into public.tasks (trip_id, title) values ('7a000000-0000-4000-8000-00000000000a', repeat('x', 201)) $$,
  '23514', null, 'a title over 200 characters is rejected');
select lives_ok(
  $$ insert into public.tasks (trip_id, title) values ('7a000000-0000-4000-8000-00000000000a', repeat('x', 200)) $$,
  'a 200-character title is accepted');
select throws_ok(
  $$ insert into public.tasks (trip_id, title) values ('7a000000-0000-4000-8000-00000000000a', 'Cafe' || chr(769)) $$,
  '23514', null, 'a title that is not NFC-normalized is rejected');
select throws_ok(
  $$ insert into public.tasks (trip_id, title, description) values ('7a000000-0000-4000-8000-00000000000a', 'T', '') $$,
  '23514', null, 'an empty description is stored as null, never as an empty string');
select throws_ok(
  $$ insert into public.tasks (trip_id, title, description)
     values ('7a000000-0000-4000-8000-00000000000a', 'T', repeat('x', 2001)) $$,
  '23514', null, 'a description over 2000 characters is rejected');
select throws_ok(
  $$ insert into public.tasks (trip_id, title, due_date) values ('7a000000-0000-4000-8000-00000000000a', 'T', '10000-01-01') $$,
  '23514', null, 'a due date beyond the four-digit-year range is rejected');
select throws_ok(
  $$ insert into public.tasks (trip_id, title, status) values ('7a000000-0000-4000-8000-00000000000a', 'T', 'done') $$,
  '22P02', null, 'only the three statuses exist');
reset role;

-- Row guards: completion time, version, immutable columns -----------------------------
select pg_temp.act_as('22222222-2222-2222-2222-222222222222');
select lives_ok(
  $$ select pg_temp.add_task('already_done', $q$ insert into public.tasks (trip_id, title, status)
       values ('7a000000-0000-4000-8000-00000000000a', 'Already done', 'completed') $q$) $$,
  'a task can be added as completed');
reset role;
select isnt((select completed_at from public.tasks where id = pg_temp.task('already_done')), null,
  'adding a completed task sets its completion time');

-- completed_at is backdated (bypassing its trigger, which even privileged code cannot
-- otherwise get past) so a later change could be noticed.
alter table public.tasks disable trigger tasks_set_completed_at;
update public.tasks set completed_at = '2026-01-01 10:00+00' where id = pg_temp.task('sleeping_bags');
alter table public.tasks enable trigger tasks_set_completed_at;
select pg_temp.act_as('22222222-2222-2222-2222-222222222222');
select lives_ok($$ update public.tasks set title = 'Rent sleeping bags (3)' where id = pg_temp.task('sleeping_bags') $$,
  'a completed task can be edited');
reset role;
select is((select completed_at from public.tasks where id = pg_temp.task('sleeping_bags')),
  '2026-01-01 10:00+00'::timestamptz, 'editing a completed task keeps its completion time');

select pg_temp.act_as('22222222-2222-2222-2222-222222222222');
select lives_ok($$ update public.tasks set status = 'todo' where id = pg_temp.task('sleeping_bags') $$,
  'a completed task can be reopened');
reset role;
select is((select completed_at from public.tasks where id = pg_temp.task('sleeping_bags')), null,
  'reopening clears the completion time');

select pg_temp.act_as('22222222-2222-2222-2222-222222222222');
select lives_ok($$ update public.tasks set status = 'in_progress' where id = 'a1000000-0000-4000-8000-000000000001' $$,
  'a task can be marked In progress');
reset role;
select is((select completed_at from public.tasks where id = 'a1000000-0000-4000-8000-000000000001'), null,
  'In progress has no completion time');

select is((select version from public.tasks where id = 'a1000000-0000-4000-8000-000000000001'), 2,
  'a real change bumps version');
select pg_temp.act_as('22222222-2222-2222-2222-222222222222');
select is(pg_temp.affected($$ update public.tasks set title = title where id = 'a1000000-0000-4000-8000-000000000001' $$), 1,
  'a no-op update still matches the row');
reset role;
select is((select version from public.tasks where id = 'a1000000-0000-4000-8000-000000000001'), 2,
  'a no-op update does not bump version');
select throws_ok($$ update public.tasks set created_at = now() - interval '1 day' where id = 'a1000000-0000-4000-8000-000000000001' $$,
  '42501', 'tasks.created_at cannot be changed', 'created_at is immutable, even for privileged code');
select throws_ok(
  $$ update public.tasks set trip_id = '7b000000-0000-4000-8000-00000000000b' where id = 'a1000000-0000-4000-8000-000000000001' $$,
  '42501', 'tasks.trip_id cannot be changed', 'trip_id is immutable, even for privileged code');

-- Change signals ---------------------------------------------------------------------
create temporary table signal_before as
  select details_version, members_version, tasks_version
    from public.trip_signals where trip_id = '7a000000-0000-4000-8000-00000000000a';
grant select on signal_before to authenticated;

select pg_temp.act_as('22222222-2222-2222-2222-222222222222');
select pg_temp.add_task('water', $q$ insert into public.tasks (trip_id, title)
  values ('7a000000-0000-4000-8000-00000000000a', 'Fill the water jugs') $q$);
select is((select tasks_version from public.trip_signals where trip_id = '7a000000-0000-4000-8000-00000000000a'),
  (select tasks_version + 1 from signal_before), 'adding a task moves the tasks counter');
update public.tasks set due_date = '2026-10-31' where id = pg_temp.task('water');
select is((select tasks_version from public.trip_signals where trip_id = '7a000000-0000-4000-8000-00000000000a'),
  (select tasks_version + 2 from signal_before), 'editing a task moves the tasks counter');
delete from public.tasks where id = pg_temp.task('water');
select is((select tasks_version from public.trip_signals where trip_id = '7a000000-0000-4000-8000-00000000000a'),
  (select tasks_version + 3 from signal_before), 'deleting a task moves the tasks counter');
select is((select (details_version, members_version)::text from public.trip_signals
            where trip_id = '7a000000-0000-4000-8000-00000000000a'),
  (select (details_version, members_version)::text from signal_before),
  'task changes leave the details and membership counters alone');
reset role;
select is(pg_temp.tasks_version('7b000000-0000-4000-8000-00000000000b'), 2::bigint,
  'other trips'' counters do not move (trip B''s one fixture task moved it once)');

-- Removal and leaving unassign, and the tasks stay -------------------------------------
select is((select count(*)::int from public.tasks where assignee_id = '22222222-2222-2222-2222-222222222222'
            and trip_id = '7a000000-0000-4000-8000-00000000000a'), 3,
  'Ethan has three tasks before removal');
delete from signal_before;
insert into signal_before
  select details_version, members_version, tasks_version
    from public.trip_signals where trip_id = '7a000000-0000-4000-8000-00000000000a';
create temporary table versions_before as
  select id, version from public.tasks where assignee_id = '22222222-2222-2222-2222-222222222222'
     and trip_id = '7a000000-0000-4000-8000-00000000000a';

select pg_temp.act_as('11111111-1111-1111-1111-111111111111');
select lives_ok($$ select public.remove_member('7a000000-0000-4000-8000-00000000000a',
                                               '22222222-2222-2222-2222-222222222222') $$,
  'the Owner removes Ethan');
reset role;
select is_empty(
  $$ select id from public.tasks where assignee_id = '22222222-2222-2222-2222-222222222222'
      and trip_id = '7a000000-0000-4000-8000-00000000000a' $$,
  'removal unassigns all of the removed participant''s tasks');
select is((select count(*)::int from public.tasks t join versions_before v on v.id = t.id where t.assignee_id is null), 3,
  'the unassigned tasks remain in the trip');
select is((select count(*)::int from public.tasks t join versions_before v on v.id = t.id where t.version = v.version + 1), 3,
  'each unassigned task''s version moves');
select ok((select tasks_version from public.trip_signals where trip_id = '7a000000-0000-4000-8000-00000000000a')
          > (select tasks_version from signal_before),
  'removal moves the tasks counter, so open task lists refetch');
select is((select count(*)::int from public.tasks where assignee_id = '22222222-2222-2222-2222-222222222222'
            and trip_id = '7d000000-0000-4000-8000-00000000000d'), 1,
  'removal from one trip leaves the person''s tasks in other trips assigned');

select pg_temp.act_as('22222222-2222-2222-2222-222222222222');
select is_empty($$ select id from public.tasks where trip_id = '7a000000-0000-4000-8000-00000000000a' $$,
  'the removed participant no longer sees the trip''s tasks');
select is(pg_temp.affected($$ update public.tasks set title = 'Too late'
                               where id = 'a1000000-0000-4000-8000-000000000001' $$), 0,
  'the removed participant can no longer edit them');
reset role;

select pg_temp.act_as('11111111-1111-1111-1111-111111111111');
select throws_ok(
  $$ update public.tasks set assignee_id = '22222222-2222-2222-2222-222222222222'
      where id = 'a1000000-0000-4000-8000-000000000001' $$,
  '23503', null, 'a removed participant cannot be assigned again');
reset role;

select pg_temp.act_as('55555555-5555-5555-5555-555555555555');
select lives_ok($$ select public.leave_trip('7a000000-0000-4000-8000-00000000000a') $$, 'Liam leaves the trip');
reset role;
select is_empty(
  $$ select id from public.tasks where assignee_id = '55555555-5555-5555-5555-555555555555' $$,
  'leaving unassigns all of the leaver''s tasks');
select is((select count(*)::int from public.tasks where id = 'a1000000-0000-4000-8000-000000000003'), 1,
  'the leaver''s tasks remain in the trip');

-- Permanent deletion: no task writes once it has started; the cascade still removes all --
select pg_temp.act_as('11111111-1111-1111-1111-111111111111');
select lives_ok($$ select public.begin_trip_deletion('7d000000-0000-4000-8000-00000000000d', 'Old Plans') $$,
  'the Owner starts deleting trip D');
select throws_ok(
  $$ insert into public.tasks (trip_id, title) values ('7d000000-0000-4000-8000-00000000000d', 'Late addition') $$,
  '55000', 'trip_deletion_in_progress', 'no task can be added once deletion has started');
select throws_ok(
  $$ update public.tasks set title = 'Late edit' where id = 'd1000000-0000-4000-8000-000000000001' $$,
  '55000', 'trip_deletion_in_progress', 'no task can be edited once deletion has started');
select throws_ok(
  $$ delete from public.tasks where id = 'd1000000-0000-4000-8000-000000000001' $$,
  '55000', 'trip_deletion_in_progress', 'no task can be deleted once deletion has started');
reset role;
select pg_temp.act_as('22222222-2222-2222-2222-222222222222');
select throws_ok(
  $$ update public.tasks set status = 'completed' where id = 'd1000000-0000-4000-8000-000000000001' $$,
  '55000', 'trip_deletion_in_progress', 'an Editor cannot complete a task once deletion has started');
reset role;
select pg_temp.act_as('11111111-1111-1111-1111-111111111111');
select lives_ok($$ select public.delete_trip('7d000000-0000-4000-8000-00000000000d', 'Old Plans') $$,
  'the Owner finishes the deletion (the cascade passes the task guard)');
reset role;
select is_empty($$ select id from public.tasks where trip_id = '7d000000-0000-4000-8000-00000000000d' $$,
  'the trip''s tasks are removed with it');
select is((select count(*)::int from public.tasks where trip_id = '7a000000-0000-4000-8000-00000000000a') > 0, true,
  'other trips'' tasks are untouched');

-- Server-side admin code (service_role) ---------------------------------------------
select set_config('request.jwt.claims', '{"role": "service_role"}', true);
set local role service_role;
select lives_ok(
  $$ insert into public.tasks (trip_id, title) values ('7b000000-0000-4000-8000-00000000000b', 'Added by server code') $$,
  'server-side admin code (service_role) can add a task');
reset role;
select is((select created_by from public.tasks where title = 'Added by server code'), null,
  'a task added without a user session has no creator');
delete from public.tasks where title = 'Added by server code';

select * from finish();
rollback;
