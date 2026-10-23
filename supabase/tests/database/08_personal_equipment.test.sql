-- Personal equipment: the privacy matrix, guards, templates and cascades (M6, D16, D17,
-- D20, D21). Trip A: Olivia (Owner), Ethan and Liam (Editors). Trip B: Maya (Owner).
-- Trip D: Olivia (Owner) and Ethan (Editor), used for permanent deletion. Nora belongs
-- to no trip. Real tokens over the API (REST, RPC, Realtime) are in
-- tests/integration/personal-equipment.test.ts.
begin;
create extension if not exists pgtap with schema extensions;

select plan(100);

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

insert into public.personal_items (id, trip_id, user_id, name, category, quantity) values
  -- Ethan's private list in trip A (the Owner must never see it) and in trip D.
  ('a1000000-0000-4000-8000-000000000001', '7a000000-0000-4000-8000-00000000000a',
   '22222222-2222-2222-2222-222222222222', 'Passport', 'documents', 1),
  ('a1000000-0000-4000-8000-000000000002', '7a000000-0000-4000-8000-00000000000a',
   '22222222-2222-2222-2222-222222222222', 'sleeping BAG', 'sleeping', 1),
  ('a1000000-0000-4000-8000-000000000003', '7d000000-0000-4000-8000-00000000000d',
   '22222222-2222-2222-2222-222222222222', 'Sunglasses', 'clothing', 1),
  -- Olivia's own list in trip A.
  ('a2000000-0000-4000-8000-000000000001', '7a000000-0000-4000-8000-00000000000a',
   '11111111-1111-1111-1111-111111111111', 'Headlamp', 'electronics', 1),
  -- Maya's list in trip B.
  ('a4000000-0000-4000-8000-000000000001', '7b000000-0000-4000-8000-00000000000b',
   '44444444-4444-4444-4444-444444444444', 'Swimsuit', 'clothing', 1);

-- A fixture template (the approved five are seeded by the migrations).
insert into public.equipment_templates (id, slug, position)
values ('f0000000-0000-4000-8000-000000000001', 'pgtap_fixture', 1000),
       ('f0000000-0000-4000-8000-000000000002', 'pgtap_other', 1001);
insert into public.equipment_template_items (id, template_id, kind, name, category, default_quantity, position)
values
  ('f1000000-0000-4000-8000-000000000001', 'f0000000-0000-4000-8000-000000000001', 'group', 'Tent', 'shelter', 2, 1),
  ('f1000000-0000-4000-8000-000000000002', 'f0000000-0000-4000-8000-000000000001', 'personal', 'Sleeping bag', 'sleeping', 1, 2),
  ('f1000000-0000-4000-8000-000000000003', 'f0000000-0000-4000-8000-000000000001', 'personal', 'Headlamp', 'electronics', 1, 3),
  ('f1000000-0000-4000-8000-000000000004', 'f0000000-0000-4000-8000-000000000001', 'personal', 'Hiking socks', 'clothing', 3, 4),
  ('f2000000-0000-4000-8000-000000000001', 'f0000000-0000-4000-8000-000000000002', 'personal', 'Swim goggles', 'other', 1, 1);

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

-- A stored row as text (read directly, bypassing RLS; call after `reset role`).
create function pg_temp.item(p_id uuid) returns text
language sql as $$
  select (user_id, trip_id, name, status, quantity, version)::text from public.personal_items where id = p_id
$$;
create function pg_temp.list(p_trip uuid, p_user uuid) returns text[]
language sql as $$
  select coalesce(array_agg(name order by name), '{}') from public.personal_items
   where trip_id = p_trip and user_id = p_user
$$;

-- Privileges and structure -------------------------------------------------------
select ok((select relrowsecurity from pg_class where oid = 'public.personal_items'::regclass),
  'RLS is on for personal items');
select ok(not has_table_privilege('anon', 'public.personal_items', 'SELECT'), 'anonymous visitors cannot read personal items');
select ok(not has_table_privilege('anon', 'public.personal_items', 'INSERT'), 'anonymous visitors cannot add personal items');
select ok(not has_column_privilege('authenticated', 'public.personal_items', 'id', 'INSERT'), 'clients cannot choose an item id');
select ok(not has_column_privilege('authenticated', 'public.personal_items', 'user_id', 'INSERT'),
  'clients cannot choose whose list an item goes to');
select ok(not has_column_privilege('authenticated', 'public.personal_items', 'user_id', 'UPDATE'),
  'clients cannot move an item to someone else''s list');
select ok(not has_column_privilege('authenticated', 'public.personal_items', 'trip_id', 'UPDATE'),
  'clients cannot move an item to another trip');
select ok(not has_column_privilege('authenticated', 'public.personal_items', 'version', 'UPDATE'),
  'clients cannot change an item version');
select ok(has_column_privilege('authenticated', 'public.personal_items', 'status', 'UPDATE'),
  'owners can change an item''s status');
select is_empty(
  $$ select tablename from pg_publication_tables where tablename = 'personal_items' $$,
  'personal items are in no publication, so never sent over Realtime (D17, D41)');
select is(
  (select array_agg(tgname::text order by tgname) from pg_trigger
    where tgrelid = 'public.personal_items'::regclass and not tgisinternal),
  array['personal_items_guard_deletion', 'personal_items_guard_row_update'],
  'personal items have only the two row guards: no change-signal trigger of any kind');
select is((select count(*)::int from pg_trigger where tgfoid = 'private.bump_trip_signal'::regproc
            and tgrelid = 'public.personal_items'::regclass), 0,
  'no personal item change moves a shared trip_signals counter');
select is_empty(
  $$ select view_schema || '.' || view_name from information_schema.view_table_usage
      where table_schema = 'public' and table_name = 'personal_items' $$,
  'no view reads personal items');
select is_empty(
  $$ select n.nspname || '.' || p.proname from pg_proc p join pg_namespace n on n.oid = p.pronamespace
      where n.nspname in ('public', 'private') and p.prosrc ~* 'personal_items'
        and p.proname <> 'apply_template' $$,
  'no function except apply_template touches personal items');
select is_empty(
  $$ select c.relname from pg_class c join pg_namespace n on n.oid = c.relnamespace
      where n.nspname = 'public' and c.relkind = 'v'
        and not coalesce('security_invoker=true' = any (c.reloptions), false) $$,
  'every view runs with security_invoker');
select is((select count(*)::int from pg_policies where schemaname = 'public' and tablename = 'personal_items'), 4,
  'one policy per command');
select is_empty(
  $$ select policyname from pg_policies
      where schemaname = 'public' and tablename = 'personal_items'
        and (roles <> '{authenticated}'
             or (qual is not null and qual !~ '^\(*user_id = \( SELECT private\.current_user_id\(\)')
             or (with_check is not null and with_check !~ '^\(*user_id = \( SELECT private\.current_user_id\(\)')) $$,
  'every policy is for signed-in users and starts with user_id = (select current_user_id())');
select ok(not has_function_privilege('anon', 'public.apply_template(uuid, uuid, boolean, boolean, uuid[], uuid[])', 'EXECUTE'),
  'anonymous visitors cannot call apply_template');
select ok(not exists (select 1 from pg_proc where proname = 'apply_template' and pronargs = 5),
  'the M5 signature is gone, so no caller can bypass the personal selection');

-- The owner manages their own list ---------------------------------------------------
select pg_temp.act_as('22222222-2222-2222-2222-222222222222');
select lives_ok($$ insert into public.personal_items (trip_id, name, quantity, notes)
                    values ('7a000000-0000-4000-8000-00000000000a', 'Hiking socks', 3, 'Wool') $$,
  'an Editor adds an item to their own list');
select is((select (user_id, status, version)::text from public.personal_items where name = 'Hiking socks'),
  '(22222222-2222-2222-2222-222222222222,not_ready,1)', 'it belongs to the caller and starts not ready');
select is((select count(*)::int from public.personal_items), 4, 'the owner sees their items in every trip');
select is(pg_temp.affected($$ update public.personal_items set name = 'Hiking socks (wool)' where name = 'Hiking socks' $$), 1,
  'the owner edits an item');
select is(pg_temp.affected($$ update public.personal_items set status = 'packed' where name = 'Hiking socks (wool)' $$), 1,
  'the owner changes its status');
select is((select (status, version)::text from public.personal_items where name = 'Hiking socks (wool)'), '(packed,3)',
  'every change bumps the version');
select throws_ok($$ insert into public.personal_items (trip_id, name, category, custom_category)
                     values ('7a000000-0000-4000-8000-00000000000a', 'Rope', 'tools', 'Climbing') $$,
  '23514', null, 'an item has a built-in category or a custom one, not both (D19)');
select throws_ok($$ insert into public.personal_items (trip_id, name) values ('7a000000-0000-4000-8000-00000000000a', ' Rope') $$,
  '23514', null, 'item names are trimmed');
select throws_ok($$ insert into public.personal_items (trip_id, name, quantity) values ('7a000000-0000-4000-8000-00000000000a', 'Rope', 0) $$,
  '23514', null, 'the quantity is at least 1');
select throws_ok($$ insert into public.personal_items (trip_id, name, quantity) values ('7a000000-0000-4000-8000-00000000000a', 'Rope', 10000) $$,
  '23514', null, 'the quantity is at most 9999');
select lives_ok($$ insert into public.personal_items (trip_id, name, custom_category)
                    values ('7a000000-0000-4000-8000-00000000000a', 'משקפי שמש', 'אישי') $$,
  'Hebrew names and custom categories are stored as typed (D12)');
select is(pg_temp.affected($$ delete from public.personal_items where name = 'משקפי שמש' $$), 1, 'the owner deletes an item');
select throws_ok($$ insert into public.personal_items (trip_id, user_id, name)
                     values ('7a000000-0000-4000-8000-00000000000a', '11111111-1111-1111-1111-111111111111', 'Gift') $$,
  '42501', null, 'nobody can add an item to someone else''s list');
select throws_ok($$ update public.personal_items set user_id = '11111111-1111-1111-1111-111111111111'
                     where id = 'a1000000-0000-4000-8000-000000000001' $$,
  '42501', null, 'nobody can hand their item to someone else');
select throws_ok($$ insert into public.personal_items (trip_id, name) values ('7b000000-0000-4000-8000-00000000000b', 'Intruder') $$,
  '42501', 'new row violates row-level security policy for table "personal_items"',
  'a participant cannot add items in a trip they are not in');
reset role;

-- The Trip Owner cannot see or touch another participant's list (D16) ----------------
select pg_temp.act_as('11111111-1111-1111-1111-111111111111');
select results_eq($$ select name from public.personal_items order by name $$, $$ values ('Headlamp') $$,
  'the Trip Owner sees only their own personal items');
select is_empty($$ select id from public.personal_items where id = 'a1000000-0000-4000-8000-000000000001' $$,
  'the Trip Owner cannot read an Editor''s item by id');
select is((select count(*)::int from public.personal_items where trip_id = '7a000000-0000-4000-8000-00000000000a'), 1,
  'counting the trip''s personal items counts only the Owner''s own');
select is(pg_temp.affected($$ update public.personal_items set name = 'Hacked' where id = 'a1000000-0000-4000-8000-000000000001' $$), 0,
  'the Trip Owner cannot edit an Editor''s item');
select is(pg_temp.affected($$ update public.personal_items set status = 'packed' where user_id = '22222222-2222-2222-2222-222222222222' $$), 0,
  'the Trip Owner cannot change the status of an Editor''s items');
select is(pg_temp.affected($$ delete from public.personal_items where trip_id = '7a000000-0000-4000-8000-00000000000a'
                               and user_id <> '11111111-1111-1111-1111-111111111111' $$), 0,
  'the Trip Owner cannot delete an Editor''s items');
select throws_ok($$ insert into public.personal_items (trip_id, user_id, name)
                     values ('7a000000-0000-4000-8000-00000000000a', '22222222-2222-2222-2222-222222222222', 'Planted') $$,
  '42501', null, 'the Trip Owner cannot add an item to an Editor''s list');
-- No WHERE clause, so the SELECT policy does not apply: only the UPDATE policy limits it.
select is(pg_temp.affected($$ update public.personal_items set status = 'ready' $$), 1,
  'an unfiltered update by the Trip Owner changes only their own item');
reset role;
select is(pg_temp.item('a1000000-0000-4000-8000-000000000001'),
  '(22222222-2222-2222-2222-222222222222,7a000000-0000-4000-8000-00000000000a,Passport,not_ready,1,1)',
  'the Editor''s item is untouched');

-- The policy alone also refuses, even if the column grant were ever widened.
grant insert (user_id) on public.personal_items to authenticated;
select pg_temp.act_as('11111111-1111-1111-1111-111111111111');
select throws_ok($$ insert into public.personal_items (trip_id, user_id, name)
                     values ('7a000000-0000-4000-8000-00000000000a', '22222222-2222-2222-2222-222222222222', 'Planted') $$,
  '42501', 'new row violates row-level security policy for table "personal_items"',
  'with user_id insertable, the policy still refuses an item for someone else');
reset role;
revoke insert (user_id) on public.personal_items from authenticated;

-- Other participants and outsiders ------------------------------------------------------
select pg_temp.act_as('55555555-5555-5555-5555-555555555555');
select is_empty($$ select id from public.personal_items $$, 'another Editor sees no one''s items');
select is(pg_temp.affected($$ update public.personal_items set name = 'Hacked' where trip_id = '7a000000-0000-4000-8000-00000000000a' $$), 0,
  'another Editor cannot edit anyone''s items');
select is(pg_temp.affected($$ delete from public.personal_items where trip_id = '7a000000-0000-4000-8000-00000000000a' $$), 0,
  'another Editor cannot delete anyone''s items');
-- No WHERE clause: only the DELETE policy limits it.
select is(pg_temp.affected($$ delete from public.personal_items $$), 0,
  'an unfiltered delete by another Editor deletes nobody''s items');
reset role;

select pg_temp.act_as('33333333-3333-3333-3333-333333333333');
select is_empty($$ select id from public.personal_items $$, 'a non-member sees nothing');
select throws_ok($$ insert into public.personal_items (trip_id, name) values ('7a000000-0000-4000-8000-00000000000a', 'Intruder') $$,
  '42501', 'new row violates row-level security policy for table "personal_items"', 'a non-member cannot add items');
reset role;

select pg_temp.act_as('44444444-4444-4444-4444-444444444444');
select results_eq($$ select name from public.personal_items $$, $$ values ('Swimsuit') $$,
  'a member of another trip sees only their own list');
select throws_ok($$ insert into public.personal_items (trip_id, name) values ('7a000000-0000-4000-8000-00000000000a', 'Intruder') $$,
  '42501', null, 'a member of another trip cannot add items to this one');
reset role;

-- Immutable columns (guard behind the column grants) ------------------------------------
select throws_ok($$ update public.personal_items set user_id = '11111111-1111-1111-1111-111111111111'
                     where id = 'a1000000-0000-4000-8000-000000000001' $$,
  '42501', 'personal_items.user_id cannot be changed', 'user_id is immutable even for privileged writes');
select throws_ok($$ update public.personal_items set trip_id = '7d000000-0000-4000-8000-00000000000d'
                     where id = 'a1000000-0000-4000-8000-000000000001' $$,
  '42501', 'personal_items.trip_id cannot be changed', 'trip_id is immutable even for privileged writes');

-- A revoked session ------------------------------------------------------------------
select pg_temp.act_as_revoked('22222222-2222-2222-2222-222222222222');
select is_empty($$ select id from public.personal_items $$, 'a revoked session sees not even its own items');
select throws_ok($$ insert into public.personal_items (trip_id, name) values ('7a000000-0000-4000-8000-00000000000a', 'Late') $$,
  '42501', null, 'a revoked session cannot add items');
select is(pg_temp.affected($$ update public.personal_items set status = 'packed' where id = 'a1000000-0000-4000-8000-000000000001' $$), 0,
  'a revoked session cannot edit its items');
select is(pg_temp.affected($$ delete from public.personal_items where id = 'a1000000-0000-4000-8000-000000000001' $$), 0,
  'a revoked session cannot delete its items');
select throws_ok($$ select * from public.apply_template('7a000000-0000-4000-8000-00000000000a',
                     'f0000000-0000-4000-8000-000000000001', false, true) $$,
  '42501', null, 'a revoked session cannot apply a template');
reset role;

-- Templates: personal items go to the caller's list only (D20) ---------------------------
create temp table signal_before as
  select equipment_version from public.trip_signals where trip_id = '7a000000-0000-4000-8000-00000000000a';
grant select on signal_before to authenticated;

select pg_temp.act_as('11111111-1111-1111-1111-111111111111');
select results_eq(
  $$ select added, skipped, personal_added, personal_skipped from public.apply_template(
       '7a000000-0000-4000-8000-00000000000a', 'f0000000-0000-4000-8000-000000000001', false, true) $$,
  $$ values (0, 0, 2, 1) $$,
  'the Owner adds the personal part: Headlamp is skipped (theirs); Ethan''s own Sleeping bag changes nothing');
reset role;
select is(pg_temp.list('7a000000-0000-4000-8000-00000000000a', '11111111-1111-1111-1111-111111111111'),
  array['Headlamp', 'Hiking socks', 'Sleeping bag'], 'the items went to the caller''s list');
select is(pg_temp.list('7a000000-0000-4000-8000-00000000000a', '22222222-2222-2222-2222-222222222222'),
  array['Hiking socks (wool)', 'Passport', 'sleeping BAG'], 'nobody else''s list changed');
select is(pg_temp.list('7a000000-0000-4000-8000-00000000000a', '55555555-5555-5555-5555-555555555555'),
  '{}'::text[], 'not even an empty list of another participant received items');
select is_empty($$ select id from public.group_items where trip_id = '7a000000-0000-4000-8000-00000000000a' $$,
  'with the group part off, nothing is added to the shared list');
select is((select (category, quantity, status, version)::text from public.personal_items
            where user_id = '11111111-1111-1111-1111-111111111111' and name = 'Hiking socks'),
  '(clothing,3,not_ready,1)', 'template items keep their English name, category and quantity, and start not ready');

select pg_temp.act_as('11111111-1111-1111-1111-111111111111');
select results_eq(
  $$ select personal_added, personal_skipped from public.apply_template(
       '7a000000-0000-4000-8000-00000000000a', 'f0000000-0000-4000-8000-000000000001', false, true) $$,
  $$ values (0, 3) $$, 'applying it again adds nothing');
reset role;

set constraints all immediate;
select is((select equipment_version from public.trip_signals where trip_id = '7a000000-0000-4000-8000-00000000000a'),
  (select equipment_version from signal_before), 'the personal part moves no shared change counter');

select pg_temp.act_as('55555555-5555-5555-5555-555555555555');
select results_eq(
  $$ select personal_added, personal_skipped from public.apply_template(
       '7a000000-0000-4000-8000-00000000000a', 'f0000000-0000-4000-8000-000000000001', false, true,
       null, array['f1000000-0000-4000-8000-000000000003']::uuid[]) $$,
  $$ values (1, 0) $$, 'a selection adds only the kept personal items');
select results_eq($$ select name from public.personal_items $$, $$ values ('Headlamp') $$,
  'Liam''s list holds only the kept item; nobody else''s Headlamp was skipped against');
select results_eq(
  $$ select personal_added, personal_skipped from public.apply_template(
       '7a000000-0000-4000-8000-00000000000a', 'f0000000-0000-4000-8000-000000000001', false, true, null, '{}'::uuid[]) $$,
  $$ values (0, 0) $$, 'an empty personal selection adds nothing');
select results_eq(
  $$ select personal_added, personal_skipped from public.apply_template(
       '7a000000-0000-4000-8000-00000000000a', 'f0000000-0000-4000-8000-000000000001', true, false,
       null, array['f1000000-0000-4000-8000-000000000002']::uuid[]) $$,
  $$ values (0, 0) $$, 'with the personal part off, a personal selection adds nothing (the group part adds Tent)');
select throws_ok($$ select * from public.apply_template('7a000000-0000-4000-8000-00000000000a',
                     'f0000000-0000-4000-8000-000000000001', false, true,
                     null, array['f1000000-0000-4000-8000-000000000001']::uuid[]) $$,
  '22023', 'invalid_selection', 'a group item cannot be selected as a personal item');
select throws_ok($$ select * from public.apply_template('7a000000-0000-4000-8000-00000000000a',
                     'f0000000-0000-4000-8000-000000000001', false, true,
                     null, array['f2000000-0000-4000-8000-000000000001']::uuid[]) $$,
  '22023', 'invalid_selection', 'another template''s personal item cannot be selected');
select throws_ok($$ select * from public.apply_template('7a000000-0000-4000-8000-00000000000a',
                     'f0000000-0000-4000-8000-000000000001', false, true, null, array[null]::uuid[]) $$,
  '22023', 'invalid_selection', 'a null in the personal selection is refused');
reset role;

select pg_temp.act_as('22222222-2222-2222-2222-222222222222');
select results_eq(
  $$ select added, skipped, personal_added, personal_skipped from public.apply_template(
       '7a000000-0000-4000-8000-00000000000a', 'f0000000-0000-4000-8000-000000000001', true, true) $$,
  $$ values (0, 1, 2, 1) $$,
  'both parts at once: Tent is already shared; Headlamp and Hiking socks go to Ethan''s own list, his sleeping BAG is skipped (any case)');
reset role;
select is(pg_temp.list('7a000000-0000-4000-8000-00000000000a', '22222222-2222-2222-2222-222222222222'),
  array['Headlamp', 'Hiking socks', 'Hiking socks (wool)', 'Passport', 'sleeping BAG'],
  'Ethan''s list gained only the two new items');
select is(pg_temp.list('7a000000-0000-4000-8000-00000000000a', '11111111-1111-1111-1111-111111111111'),
  array['Headlamp', 'Hiking socks', 'Sleeping bag'], 'the Owner''s list is unchanged');

select pg_temp.act_as('33333333-3333-3333-3333-333333333333');
select throws_ok($$ select * from public.apply_template('7a000000-0000-4000-8000-00000000000a',
                     'f0000000-0000-4000-8000-000000000001', false, true) $$,
  'P0002', 'trip_not_found', 'a non-member cannot apply a template');
reset role;
select pg_temp.act_as('44444444-4444-4444-4444-444444444444');
select throws_ok($$ select * from public.apply_template('7a000000-0000-4000-8000-00000000000a',
                     'f0000000-0000-4000-8000-000000000001', false, true) $$,
  'P0002', 'trip_not_found', 'a member of another trip cannot apply a template to this one');
reset role;

-- Removal and leaving delete the user's items (D21) ----------------------------------
select pg_temp.act_as('11111111-1111-1111-1111-111111111111');
select lives_ok($$ select public.remove_member('7a000000-0000-4000-8000-00000000000a',
                                               '22222222-2222-2222-2222-222222222222') $$,
  'the Owner removes Ethan');
reset role;
select is(pg_temp.list('7a000000-0000-4000-8000-00000000000a', '22222222-2222-2222-2222-222222222222'),
  '{}'::text[], 'removal deletes the removed participant''s personal items in that trip');
select is(pg_temp.list('7d000000-0000-4000-8000-00000000000d', '22222222-2222-2222-2222-222222222222'),
  array['Sunglasses'], 'their personal items in other trips stay');
select is(pg_temp.list('7a000000-0000-4000-8000-00000000000a', '11111111-1111-1111-1111-111111111111'),
  array['Headlamp', 'Hiking socks', 'Sleeping bag'], 'the Owner''s own items stay');
select is(pg_temp.list('7a000000-0000-4000-8000-00000000000a', '55555555-5555-5555-5555-555555555555'),
  array['Headlamp'], 'other participants'' items stay');

select pg_temp.act_as('22222222-2222-2222-2222-222222222222');
select throws_ok($$ insert into public.personal_items (trip_id, name) values ('7a000000-0000-4000-8000-00000000000a', 'Back again') $$,
  '42501', null, 'a removed participant cannot add items to the trip');
reset role;

select pg_temp.act_as('55555555-5555-5555-5555-555555555555');
select lives_ok($$ select public.leave_trip('7a000000-0000-4000-8000-00000000000a') $$, 'Liam leaves the trip');
reset role;
select is(pg_temp.list('7a000000-0000-4000-8000-00000000000a', '55555555-5555-5555-5555-555555555555'),
  '{}'::text[], 'leaving deletes the leaver''s personal items');
select is(pg_temp.list('7a000000-0000-4000-8000-00000000000a', '11111111-1111-1111-1111-111111111111'),
  array['Headlamp', 'Hiking socks', 'Sleeping bag'], 'and only theirs');

select pg_temp.act_as('11111111-1111-1111-1111-111111111111');
select lives_ok($$ select public.transfer_ownership('7d000000-0000-4000-8000-00000000000d',
                                                    '22222222-2222-2222-2222-222222222222') $$,
  'Olivia makes Ethan the Owner of trip D');
reset role;
select pg_temp.act_as('22222222-2222-2222-2222-222222222222');
select results_eq($$ select name from public.personal_items $$, $$ values ('Sunglasses') $$,
  'becoming the Owner grants no access to anyone else''s list');
select lives_ok($$ select public.transfer_ownership('7d000000-0000-4000-8000-00000000000d',
                                                    '11111111-1111-1111-1111-111111111111') $$,
  'and hands it back');
reset role;

-- Permanent deletion: no writes once it has started; the cascade removes every list ---
select pg_temp.act_as('11111111-1111-1111-1111-111111111111');
select lives_ok($$ select public.begin_trip_deletion('7d000000-0000-4000-8000-00000000000d', 'Old Plans') $$,
  'the Owner starts deleting trip D');
reset role;
select pg_temp.act_as('22222222-2222-2222-2222-222222222222');
select throws_ok($$ insert into public.personal_items (trip_id, name) values ('7d000000-0000-4000-8000-00000000000d', 'Late') $$,
  '55000', 'trip_deletion_in_progress', 'no items can be added once deletion has started');
select is(pg_temp.affected($$ update public.personal_items set status = 'packed' where id = 'a1000000-0000-4000-8000-000000000003' $$), 0,
  'no items can be edited once deletion has started');
select is(pg_temp.affected($$ delete from public.personal_items where id = 'a1000000-0000-4000-8000-000000000003' $$), 0,
  'no items can be deleted once deletion has started');
select throws_ok($$ select * from public.apply_template('7d000000-0000-4000-8000-00000000000d',
                     'f0000000-0000-4000-8000-000000000001', false, true) $$,
  '55000', 'trip_deletion_in_progress', 'no personal template items can be added once deletion has started');
reset role;
select throws_ok($$ update public.personal_items set status = 'packed' where id = 'a1000000-0000-4000-8000-000000000003' $$,
  '55000', 'trip_deletion_in_progress', 'the trigger refuses even privileged writes');

set constraints all deferred;
select pg_temp.act_as('11111111-1111-1111-1111-111111111111');
select lives_ok($$ select public.delete_trip('7d000000-0000-4000-8000-00000000000d', 'Old Plans') $$,
  'the Owner deletes trip D, cascading through every participant''s list');
reset role;
select is_empty($$ select id from public.personal_items where trip_id = '7d000000-0000-4000-8000-00000000000d' $$,
  'deleting the trip deletes every participant''s personal items');
select is(pg_temp.list('7b000000-0000-4000-8000-00000000000b', '44444444-4444-4444-4444-444444444444'),
  array['Swimsuit'], 'other trips'' lists are untouched');

select * from finish();
rollback;
