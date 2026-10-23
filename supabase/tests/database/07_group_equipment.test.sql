-- Group equipment, allocations, templates and deferred change signals (M5, D18, D51).
-- Trip A: Olivia (Owner), Ethan and Liam (Editors). Trip B: Maya (Owner).
-- Trip D: Olivia (Owner) and Ethan (Editor), used for permanent deletion.
-- Nora belongs to no trip. Races between transactions (the item lock, deadlock
-- reproductions, removal and deletion racing allocations, the soak test) are in
-- tests/integration/group-equipment.test.ts.
--
-- Change signals are deferred to commit (D51) and pgTAP never commits, so counters stay
-- put until the "Change signals" section runs `set constraints all immediate`.
begin;
create extension if not exists pgtap with schema extensions;

select plan(167);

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

insert into public.group_items (id, trip_id, name, category, quantity_required) values
  ('e1000000-0000-4000-8000-000000000001', '7a000000-0000-4000-8000-00000000000a', 'Tent', 'shelter', 4),
  ('e1000000-0000-4000-8000-000000000002', '7a000000-0000-4000-8000-00000000000a', 'Stove', 'cooking', 4),
  ('e1000000-0000-4000-8000-000000000003', '7a000000-0000-4000-8000-00000000000a', 'Chairs', null, 6),
  ('e1000000-0000-4000-8000-000000000004', '7a000000-0000-4000-8000-00000000000a', 'Lantern', 'electronics', 2),
  ('e1000000-0000-4000-8000-000000000005', '7a000000-0000-4000-8000-00000000000a', 'camp STOVE', 'cooking', 1),
  ('e2000000-0000-4000-8000-000000000001', '7b000000-0000-4000-8000-00000000000b', 'Picnic blanket', null, 1),
  ('e4000000-0000-4000-8000-000000000001', '7d000000-0000-4000-8000-00000000000d', 'Cooler', 'food_water', 2);
insert into public.group_allocations (trip_id, item_id, user_id, quantity) values
  ('7b000000-0000-4000-8000-00000000000b', 'e2000000-0000-4000-8000-000000000001',
   '44444444-4444-4444-4444-444444444444', 1),
  ('7d000000-0000-4000-8000-00000000000d', 'e4000000-0000-4000-8000-000000000001',
   '22222222-2222-2222-2222-222222222222', 1);

-- Ethan has a task in trip A, so removing him moves the tasks counter as well.
insert into public.tasks (trip_id, title, assignee_id) values
  ('7a000000-0000-4000-8000-00000000000a', 'Pack the first-aid kit', '22222222-2222-2222-2222-222222222222');

-- A fixture template (the approved five are seeded by the migrations).
insert into public.equipment_templates (id, slug, position)
values ('f0000000-0000-4000-8000-000000000001', 'pgtap_fixture', 1000);
insert into public.equipment_template_items (id, template_id, kind, name, category, default_quantity, position)
values
  ('f1000000-0000-4000-8000-000000000001', 'f0000000-0000-4000-8000-000000000001', 'group', 'Tent', 'shelter', 2, 1),
  ('f1000000-0000-4000-8000-000000000002', 'f0000000-0000-4000-8000-000000000001', 'group', 'Camp stove', 'cooking', 1, 2),
  ('f1000000-0000-4000-8000-000000000003', 'f0000000-0000-4000-8000-000000000001', 'group', 'Water filter', 'food_water', 1, 3),
  ('f1000000-0000-4000-8000-000000000004', 'f0000000-0000-4000-8000-000000000001', 'group', 'Folding table', 'other', 1, 4),
  ('f1000000-0000-4000-8000-000000000005', 'f0000000-0000-4000-8000-000000000001', 'personal', 'Sleeping bag', 'sleeping', 1, 5);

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

-- The stored allocation (read directly, bypassing RLS; call after `reset role`).
create function pg_temp.share(p_item uuid, p_user uuid) returns integer
language sql as $$
  select quantity from public.group_allocations where item_id = p_item and user_id = p_user
$$;
create function pg_temp.share_status(p_item uuid, p_user uuid) returns text
language sql as $$
  select status::text from public.group_allocations where item_id = p_item and user_id = p_user
$$;
create function pg_temp.assigned(p_item uuid) returns integer
language sql as $$
  select coalesce(sum(quantity), 0)::integer from public.group_allocations where item_id = p_item
$$;
create function pg_temp.counters(p_trip uuid) returns text
language sql as $$
  select (details_version, members_version, tasks_version, equipment_version)::text
    from public.trip_signals where trip_id = p_trip
$$;
create function pg_temp.equipment_version(p_trip uuid) returns bigint
language sql as $$ select equipment_version from public.trip_signals where trip_id = p_trip $$;
grant execute on function pg_temp.equipment_version(uuid) to authenticated;

-- Privileges and structure -------------------------------------------------------
select ok((select relrowsecurity from pg_class where oid = 'public.group_items'::regclass), 'RLS is on for group items');
select ok((select relrowsecurity from pg_class where oid = 'public.group_allocations'::regclass), 'RLS is on for allocations');
select ok((select relrowsecurity from pg_class where oid = 'public.equipment_templates'::regclass), 'RLS is on for templates');
select ok((select relrowsecurity from pg_class where oid = 'public.equipment_template_items'::regclass), 'RLS is on for template items');
select ok(not has_table_privilege('anon', 'public.group_items', 'SELECT'), 'anonymous visitors cannot read group items');
select ok(not has_table_privilege('anon', 'public.group_allocations', 'SELECT'), 'anonymous visitors cannot read allocations');
select ok(not has_table_privilege('anon', 'public.equipment_templates', 'SELECT'), 'anonymous visitors cannot read templates');
select ok(not has_column_privilege('authenticated', 'public.group_items', 'id', 'INSERT'), 'clients cannot choose an item id');
select ok(not has_column_privilege('authenticated', 'public.group_items', 'version', 'UPDATE'), 'clients cannot change an item version');
select ok(not has_column_privilege('authenticated', 'public.group_items', 'created_by', 'INSERT'), 'clients cannot set created_by');
select ok(not has_column_privilege('authenticated', 'public.group_items', 'trip_id', 'UPDATE'), 'clients cannot move an item to another trip');
select ok(not has_table_privilege('authenticated', 'public.group_allocations', 'INSERT'), 'clients cannot insert allocations (D18)');
select ok(not has_table_privilege('authenticated', 'public.group_allocations', 'DELETE'), 'clients cannot delete allocations (D18)');
select ok(not has_column_privilege('authenticated', 'public.group_allocations', 'quantity', 'UPDATE'),
  'clients cannot change an allocation''s quantity (D18)');
select ok(has_column_privilege('authenticated', 'public.group_allocations', 'status', 'UPDATE'),
  'clients can change an allocation''s status');
select ok(not has_column_privilege('authenticated', 'public.group_allocations', 'user_id', 'UPDATE'), 'clients cannot reassign an allocation');
select ok(not has_column_privilege('authenticated', 'public.group_allocations', 'version', 'UPDATE'), 'clients cannot change an allocation version');
select ok(not has_table_privilege('authenticated', 'public.equipment_templates', 'INSERT'), 'templates are read-only');
select ok(not has_table_privilege('authenticated', 'public.equipment_template_items', 'UPDATE'), 'template items are read-only');
select ok(not has_table_privilege('authenticated', 'public.equipment_template_items', 'DELETE'), 'template items cannot be deleted');
select is_empty(
  $$ select tablename from pg_publication_tables where pubname = 'supabase_realtime'
      and tablename in ('group_items', 'group_allocations', 'equipment_templates', 'equipment_template_items') $$,
  'equipment tables are never published to Realtime (D41)');
select ok(has_column_privilege('authenticated', 'public.trip_signals', 'equipment_version', 'SELECT'),
  'members can read the equipment change counter');
select ok(not has_function_privilege('anon', 'public.set_allocation(uuid, uuid, integer, integer)', 'EXECUTE'),
  'anonymous visitors cannot call set_allocation');
select ok(not has_function_privilege('anon', 'public.set_allocations(uuid, jsonb)', 'EXECUTE'),
  'anonymous visitors cannot call set_allocations');
select ok(not has_function_privilege('anon', 'public.transfer_allocation(uuid, uuid, uuid, integer)', 'EXECUTE'),
  'anonymous visitors cannot call transfer_allocation');
select ok(not has_function_privilege('anon', 'public.apply_template(uuid, uuid, boolean, boolean, uuid[], uuid[])', 'EXECUTE'),
  'anonymous visitors cannot call apply_template');
select ok(not has_function_privilege('authenticated', 'private.apply_allocation_changes(uuid, jsonb)', 'EXECUTE'),
  'clients cannot call the allocation helper directly');
select is_empty(
  $$ select tgrelid::regclass::text || '.' || tgname from pg_trigger
      where tgname like '%\_bump\_signal' and not (tgconstraint <> 0 and tgdeferrable and tginitdeferred) $$,
  'every change-signal bump is a deferred constraint trigger (D51)');
select is((select count(*)::int from pg_trigger where tgname like '%\_bump\_signal'), 5,
  'trips, trip_members, tasks, group_items and group_allocations bump signals');
select ok((select not tgdeferrable from pg_trigger where tgname = 'trips_create_signal'),
  'creating a trip''s signal row stays immediate');

-- Items: every participant manages every item -------------------------------------
select pg_temp.act_as('22222222-2222-2222-2222-222222222222');
select lives_ok($$ insert into public.group_items (trip_id, name, quantity_required, notes)
                    values ('7a000000-0000-4000-8000-00000000000a', 'Water jugs', 3, 'Two of them are 20 L') $$,
  'an Editor adds a group item');
select is((select created_by from public.group_items where name = 'Water jugs'),
  '22222222-2222-2222-2222-222222222222'::uuid, 'created_by records who added it');
select throws_ok($$ insert into public.group_items (trip_id, name, category, custom_category)
                     values ('7a000000-0000-4000-8000-00000000000a', 'Rope', 'tools', 'Climbing') $$,
  '23514', null, 'an item has a built-in category or a custom one, not both (D19)');
select throws_ok($$ insert into public.group_items (trip_id, name) values ('7a000000-0000-4000-8000-00000000000a', ' Rope') $$,
  '23514', null, 'item names are trimmed');
select throws_ok($$ insert into public.group_items (trip_id, name, quantity_required)
                     values ('7a000000-0000-4000-8000-00000000000a', 'Rope', 0) $$,
  '23514', null, 'the required quantity is at least 1');
select throws_ok($$ insert into public.group_items (trip_id, name, quantity_required)
                     values ('7a000000-0000-4000-8000-00000000000a', 'Rope', 10000) $$,
  '23514', null, 'the required quantity is at most 9999');
select lives_ok($$ insert into public.group_items (trip_id, name, custom_category)
                    values ('7a000000-0000-4000-8000-00000000000a', 'אוהל', 'ציוד ערב') $$,
  'Hebrew names and custom categories are stored as typed (D12)');
reset role;

select pg_temp.act_as('55555555-5555-5555-5555-555555555555');
select is(pg_temp.affected($$ update public.group_items set name = 'Water jugs (2 × 20 L)' where name = 'Water jugs' $$), 1,
  'another Editor edits it');
select is((select version from public.group_items where name = 'Water jugs (2 × 20 L)'), 2, 'the edit bumps the version');
select is(pg_temp.affected($$ delete from public.group_items where name = 'אוהל' $$), 1, 'an Editor deletes an item');
reset role;

select pg_temp.act_as('11111111-1111-1111-1111-111111111111');
select is((select count(*)::int from public.group_items where trip_id = '7a000000-0000-4000-8000-00000000000a'), 6,
  'the Owner sees every item of the trip');
reset role;

select pg_temp.act_as('33333333-3333-3333-3333-333333333333');
select is_empty($$ select id from public.group_items where trip_id = '7a000000-0000-4000-8000-00000000000a' $$,
  'a non-member sees no items');
select is_empty($$ select id from public.group_allocations where trip_id = '7b000000-0000-4000-8000-00000000000b' $$,
  'a non-member sees no allocations');
select throws_ok($$ insert into public.group_items (trip_id, name) values ('7a000000-0000-4000-8000-00000000000a', 'Intruder') $$,
  '42501', null, 'a non-member cannot add items');
select is(pg_temp.affected($$ update public.group_items set name = 'Hacked' where id = 'e1000000-0000-4000-8000-000000000001' $$), 0,
  'a non-member cannot edit items');
select is(pg_temp.affected($$ delete from public.group_items where id = 'e1000000-0000-4000-8000-000000000001' $$), 0,
  'a non-member cannot delete items');
reset role;

select pg_temp.act_as('44444444-4444-4444-4444-444444444444');
select is_empty($$ select id from public.group_items where trip_id = '7a000000-0000-4000-8000-00000000000a' $$,
  'a member of another trip sees none of this trip''s items');
reset role;

select pg_temp.act_as_revoked('22222222-2222-2222-2222-222222222222');
select is_empty($$ select id from public.group_items $$, 'a revoked session sees no items');
select is_empty($$ select id from public.equipment_templates $$, 'a revoked session cannot read templates');
select throws_ok($$ insert into public.group_items (trip_id, name) values ('7a000000-0000-4000-8000-00000000000a', 'Late') $$,
  '42501', null, 'a revoked session cannot add items');
select throws_ok($$ select public.set_allocation('e1000000-0000-4000-8000-000000000001',
                                                 '22222222-2222-2222-2222-222222222222', 1, 0) $$,
  '42501', null, 'a revoked session cannot assign quantities');
reset role;

-- Allocations through the locking RPCs (PRD §7.2 examples) --------------------------
select pg_temp.act_as('22222222-2222-2222-2222-222222222222');
-- Example A: a tent needing 4 split A:2, B:1, C:1.
select is(public.set_allocation('e1000000-0000-4000-8000-000000000001', '11111111-1111-1111-1111-111111111111', 2, 0), 'ok',
  'Ethan assigns 2 tents to Olivia');
select is(public.set_allocation('e1000000-0000-4000-8000-000000000001', '22222222-2222-2222-2222-222222222222', 1, 0), 'ok',
  'Ethan takes 1 tent himself');
select is(public.set_allocation('e1000000-0000-4000-8000-000000000001', '55555555-5555-5555-5555-555555555555', 1, 0), 'ok',
  'and assigns 1 to Liam');
select is((select sum(quantity)::int from public.group_allocations where item_id = 'e1000000-0000-4000-8000-000000000001'), 4,
  'example A: 4 = 2 + 1 + 1, nothing remaining');
select throws_ok($$ select public.set_allocation('e1000000-0000-4000-8000-000000000001',
                                                 '55555555-5555-5555-5555-555555555555', 2, 1) $$,
  '23514', 'exceeds_remaining', 'assigning more than the remaining quantity fails');
select throws_ok($$ select public.set_allocation('e1000000-0000-4000-8000-000000000001',
                                                 '55555555-5555-5555-5555-555555555555', 0, 2) $$,
  '55000', 'allocation_changed', 'a stale expected quantity is rejected');
-- Example B: one person brings everything.
select is(public.set_allocation('e1000000-0000-4000-8000-000000000002', '55555555-5555-5555-5555-555555555555', 4, 0), 'ok',
  'Liam brings all 4 stoves');
select is((select sum(quantity)::int from public.group_allocations where item_id = 'e1000000-0000-4000-8000-000000000002'), 4,
  'example B: 4 = 4');
-- Example C: 6 chairs with A:2, B:1 leaves 3.
select is(public.set_allocation('e1000000-0000-4000-8000-000000000003', '11111111-1111-1111-1111-111111111111', 2, 0), 'ok',
  'Olivia brings 2 chairs');
select is(public.set_allocation('e1000000-0000-4000-8000-000000000003', '22222222-2222-2222-2222-222222222222', 1, 0), 'ok',
  'Ethan brings 1 chair');
select is((select 6 - sum(quantity)::int from public.group_allocations where item_id = 'e1000000-0000-4000-8000-000000000003'), 3,
  'example C: 3 chairs remain unassigned');

select throws_ok($$ select public.set_allocation('e1000000-0000-4000-8000-000000000003',
                                                 '33333333-3333-3333-3333-333333333333', 1, 0) $$,
  '23503', 'not_a_participant', 'a non-participant cannot be assigned');
select throws_ok($$ select public.set_allocation('e1000000-0000-4000-8000-000000000003',
                                                 '44444444-4444-4444-4444-444444444444', 1, 0) $$,
  '23503', 'not_a_participant', 'a participant of another trip cannot be assigned');

select throws_ok($$ select * from public.set_allocations('e1000000-0000-4000-8000-000000000003',
  '[{"user_id": "11111111-1111-1111-1111-111111111111", "quantity": 1, "expected_quantity": 2},
    {"user_id": "11111111-1111-1111-1111-111111111111", "quantity": 3, "expected_quantity": 2}]') $$,
  '22023', 'invalid_changes', 'a batch cannot name the same person twice');
select throws_ok($$ select * from public.set_allocations('e1000000-0000-4000-8000-000000000003', '{}') $$,
  '22023', 'invalid_changes', 'a batch must be an array');
select throws_ok($$ select * from public.set_allocations('e1000000-0000-4000-8000-000000000003', '[]') $$,
  '22023', 'invalid_changes', 'a batch cannot be empty');
select throws_ok($$ select * from public.set_allocations('e1000000-0000-4000-8000-000000000003',
  '[{"user_id": "11111111-1111-1111-1111-111111111111", "quantity": -1, "expected_quantity": 2}]') $$,
  '22023', 'invalid_changes', 'quantities cannot be negative');
select throws_ok($$ select * from public.set_allocations('e1000000-0000-4000-8000-000000000003',
  '[{"user_id": "not-a-uuid", "quantity": 1, "expected_quantity": 0}]') $$,
  '22023', 'invalid_changes', 'malformed ids are rejected');
select throws_ok($$ select * from public.set_allocations('e1000000-0000-4000-8000-000000000003',
  '[{"user_id": "11111111-1111-1111-1111-111111111111", "quantity": 3}]') $$,
  '22023', 'invalid_changes', 'every entry needs the quantity the user saw');

-- All or nothing (D50): one failing entry leaves every share as it was.
select throws_ok($$ select * from public.set_allocations('e1000000-0000-4000-8000-000000000003',
  '[{"user_id": "11111111-1111-1111-1111-111111111111", "quantity": 3, "expected_quantity": 2},
    {"user_id": "55555555-5555-5555-5555-555555555555", "quantity": 4, "expected_quantity": 0}]') $$,
  '23514', 'exceeds_remaining', 'a batch that would exceed the required quantity fails');
select throws_ok($$ select * from public.set_allocations('e1000000-0000-4000-8000-000000000003',
  '[{"user_id": "11111111-1111-1111-1111-111111111111", "quantity": 3, "expected_quantity": 2},
    {"user_id": "22222222-2222-2222-2222-222222222222", "quantity": 2, "expected_quantity": 5}]') $$,
  '55000', 'allocation_changed', 'a batch with one stale entry fails');
reset role;
select is(pg_temp.share('e1000000-0000-4000-8000-000000000003', '11111111-1111-1111-1111-111111111111'), 2,
  'after failed batches, Olivia still brings 2 chairs (nothing partial was applied)');
select pg_temp.act_as('22222222-2222-2222-2222-222222222222');
-- Releasing and claiming in one Save: decreases are applied first.
select lives_ok($$ select * from public.set_allocations('e1000000-0000-4000-8000-000000000003',
  '[{"user_id": "55555555-5555-5555-5555-555555555555", "quantity": 5, "expected_quantity": 0},
    {"user_id": "11111111-1111-1111-1111-111111111111", "quantity": 0, "expected_quantity": 2}]') $$,
  'a batch can move the whole remaining quantity at once');
reset role;
select is(pg_temp.share('e1000000-0000-4000-8000-000000000003', '11111111-1111-1111-1111-111111111111'), null::int,
  'a share set to 0 is removed');
select is(pg_temp.share('e1000000-0000-4000-8000-000000000003', '55555555-5555-5555-5555-555555555555'), 5,
  'released quantity was reassigned in the same Save');
select is(pg_temp.assigned('e1000000-0000-4000-8000-000000000003'), 6, 'all 6 chairs are now assigned');

-- Direct writes: status only -----------------------------------------------------
select pg_temp.act_as('22222222-2222-2222-2222-222222222222');
select throws_ok($$ insert into public.group_allocations (trip_id, item_id, user_id, quantity)
                     values ('7a000000-0000-4000-8000-00000000000a', 'e1000000-0000-4000-8000-000000000004',
                             '22222222-2222-2222-2222-222222222222', 1) $$,
  '42501', null, 'clients cannot insert allocations directly');
select throws_ok($$ delete from public.group_allocations where item_id = 'e1000000-0000-4000-8000-000000000001' $$,
  '42501', null, 'clients cannot delete allocations directly');
select throws_ok($$ update public.group_allocations set quantity = 3 where item_id = 'e1000000-0000-4000-8000-000000000001' $$,
  '42501', null, 'clients cannot change quantities directly');
select is(pg_temp.affected($$ update public.group_allocations set status = 'packed'
                               where item_id = 'e1000000-0000-4000-8000-000000000001'
                                 and user_id = '11111111-1111-1111-1111-111111111111' $$), 1,
  'any participant sets the status of anyone''s allocation');
select is(pg_temp.affected($$ update public.group_allocations set status = 'ready'
                               where item_id = 'e1000000-0000-4000-8000-000000000001'
                                 and user_id = '55555555-5555-5555-5555-555555555555' and version = 1 $$), 1,
  'a status change conditional on the version the user saw succeeds');
select is((select version from public.group_allocations where item_id = 'e1000000-0000-4000-8000-000000000001'
            and user_id = '55555555-5555-5555-5555-555555555555'), 1,
  'status changes do not move the allocation version');
reset role;

-- The tent example: A: 2 Packed, B: 2 Ready. Raising a Ready share resets it -----------
select pg_temp.act_as('55555555-5555-5555-5555-555555555555');
select results_eq(
  $$ select user_id from public.set_allocations('e1000000-0000-4000-8000-000000000001',
       '[{"user_id": "22222222-2222-2222-2222-222222222222", "quantity": 0, "expected_quantity": 1},
         {"user_id": "55555555-5555-5555-5555-555555555555", "quantity": 2, "expected_quantity": 1}]') $$,
  $$ values ('55555555-5555-5555-5555-555555555555'::uuid) $$,
  'raising a Ready share reports that its status was reset');
reset role;
select is(pg_temp.share_status('e1000000-0000-4000-8000-000000000001', '55555555-5555-5555-5555-555555555555'), 'not_ready',
  'the raised share is Not ready again');
select is((select version from public.group_allocations where item_id = 'e1000000-0000-4000-8000-000000000001'
            and user_id = '55555555-5555-5555-5555-555555555555'), 2,
  'a quantity change moves the allocation version');
select is(pg_temp.share_status('e1000000-0000-4000-8000-000000000001', '11111111-1111-1111-1111-111111111111'), 'packed',
  'untouched shares keep their status');

select pg_temp.act_as('22222222-2222-2222-2222-222222222222');
select is(pg_temp.affected($$ update public.group_allocations set status = 'packed'
                               where item_id = 'e1000000-0000-4000-8000-000000000001'
                                 and user_id = '55555555-5555-5555-5555-555555555555' and version = 1 $$), 0,
  'a status change based on a stale share matches nothing');
select is(pg_temp.affected($$ update public.group_items set quantity_required = 5
                               where id = 'e1000000-0000-4000-8000-000000000001' and quantity_required = 4 $$), 1,
  'raising the required quantity (compare-and-set) succeeds');
select is(public.set_allocation('e1000000-0000-4000-8000-000000000001', '11111111-1111-1111-1111-111111111111', 3, 2),
  'status_reset', 'raising a Packed share returns status_reset');
select is(public.set_allocation('e1000000-0000-4000-8000-000000000001', '11111111-1111-1111-1111-111111111111', 2, 3),
  'ok', 'lowering a share does not reset anything');
select throws_ok($$ update public.group_items set quantity_required = 3 where id = 'e1000000-0000-4000-8000-000000000001' $$,
  '23514', 'required_below_assigned', 'lowering the required quantity below the assigned total fails');
select is(pg_temp.affected($$ update public.group_items set quantity_required = 4
                               where id = 'e1000000-0000-4000-8000-000000000001' and quantity_required = 5 $$), 1,
  'lowering it to exactly the assigned total succeeds');
select is(pg_temp.affected($$ update public.group_items set quantity_required = 6
                               where id = 'e1000000-0000-4000-8000-000000000001' and quantity_required = 5 $$), 0,
  'a required-quantity change based on a stale value matches nothing');
reset role;

-- Transfers ----------------------------------------------------------------------
select pg_temp.act_as('22222222-2222-2222-2222-222222222222');
select is(public.set_allocation('e1000000-0000-4000-8000-000000000004', '11111111-1111-1111-1111-111111111111', 2, 0), 'ok',
  'Olivia brings both lanterns');
select is(public.transfer_allocation('e1000000-0000-4000-8000-000000000004', '11111111-1111-1111-1111-111111111111',
                                     '22222222-2222-2222-2222-222222222222', 1), 'ok',
  'one lantern moves from Olivia to Ethan');
select is(public.transfer_allocation('e1000000-0000-4000-8000-000000000004', '11111111-1111-1111-1111-111111111111',
                                     '22222222-2222-2222-2222-222222222222', 1), 'ok',
  'and the second one');
reset role;
select is(pg_temp.share('e1000000-0000-4000-8000-000000000004', '11111111-1111-1111-1111-111111111111'), null::int,
  'a transfer removes the source when it reaches 0');
select is(pg_temp.share('e1000000-0000-4000-8000-000000000004', '22222222-2222-2222-2222-222222222222'), 2,
  'the target received both');
select is(pg_temp.assigned('e1000000-0000-4000-8000-000000000004'), 2, 'transfers keep the total unchanged');
select pg_temp.act_as('22222222-2222-2222-2222-222222222222');
select throws_ok($$ select public.transfer_allocation('e1000000-0000-4000-8000-000000000004',
                     '11111111-1111-1111-1111-111111111111', '22222222-2222-2222-2222-222222222222', 1) $$,
  '22023', 'insufficient_source', 'a transfer cannot move more than the source has');
select throws_ok($$ select public.transfer_allocation('e1000000-0000-4000-8000-000000000004',
                     '22222222-2222-2222-2222-222222222222', '33333333-3333-3333-3333-333333333333', 1) $$,
  '23503', 'not_a_participant', 'a transfer cannot go to a non-participant');
select throws_ok($$ select public.transfer_allocation('e1000000-0000-4000-8000-000000000004',
                     '22222222-2222-2222-2222-222222222222', '22222222-2222-2222-2222-222222222222', 1) $$,
  '22023', 'invalid_transfer', 'a transfer needs two different people');
select throws_ok($$ select public.transfer_allocation('e1000000-0000-4000-8000-000000000004',
                     '22222222-2222-2222-2222-222222222222', '55555555-5555-5555-5555-555555555555', 0) $$,
  '22023', 'invalid_transfer', 'a transfer moves at least 1');
select is(public.transfer_allocation('e1000000-0000-4000-8000-000000000004', '22222222-2222-2222-2222-222222222222',
                                     '55555555-5555-5555-5555-555555555555', 1), 'ok',
  'Ethan hands one lantern to Liam');
select is(pg_temp.affected($$ update public.group_allocations set status = 'packed'
                               where item_id = 'e1000000-0000-4000-8000-000000000004'
                                 and user_id = '55555555-5555-5555-5555-555555555555' $$), 1,
  'Liam''s lantern is packed');
select is(public.transfer_allocation('e1000000-0000-4000-8000-000000000004', '22222222-2222-2222-2222-222222222222',
                                     '55555555-5555-5555-5555-555555555555', 1), 'status_reset',
  'a transfer that grows a Packed share reports the reset');
reset role;
select is(pg_temp.share_status('e1000000-0000-4000-8000-000000000004', '55555555-5555-5555-5555-555555555555'), 'not_ready',
  'the grown share is Not ready');

-- Other trips, non-members ----------------------------------------------------------
select pg_temp.act_as('44444444-4444-4444-4444-444444444444');
select is(pg_temp.affected($$ update public.group_allocations set status = 'packed'
                               where trip_id = '7a000000-0000-4000-8000-00000000000a' $$), 0,
  'a member of another trip cannot change this trip''s statuses');
select throws_ok($$ select public.set_allocation('e1000000-0000-4000-8000-000000000003',
                                                 '44444444-4444-4444-4444-444444444444', 0, 0) $$,
  'P0002', 'item_not_found', 'a member of another trip cannot touch this trip''s quantities');
reset role;
select pg_temp.act_as('22222222-2222-2222-2222-222222222222');
select is(pg_temp.affected($$ update public.group_allocations set status = 'ready'
                               where trip_id = '7b000000-0000-4000-8000-00000000000b' $$), 0,
  'and neither can Ethan change trip B''s');
reset role;
select pg_temp.act_as('33333333-3333-3333-3333-333333333333');
select throws_ok($$ select public.set_allocation('e1000000-0000-4000-8000-000000000001',
                                                 '33333333-3333-3333-3333-333333333333', 1, 0) $$,
  'P0002', 'item_not_found', 'a non-member cannot assign (and learns nothing)');
select throws_ok($$ select * from public.set_allocations('e1000000-0000-4000-8000-000000000001',
  '[{"user_id": "33333333-3333-3333-3333-333333333333", "quantity": 1, "expected_quantity": 0}]') $$,
  'P0002', 'item_not_found', 'a non-member cannot save a batch');
select throws_ok($$ select public.transfer_allocation('e1000000-0000-4000-8000-000000000004',
                     '22222222-2222-2222-2222-222222222222', '55555555-5555-5555-5555-555555555555', 1) $$,
  'P0002', 'item_not_found', 'a non-member cannot transfer');
select throws_ok($$ select * from public.apply_template('7a000000-0000-4000-8000-00000000000a',
                     'f0000000-0000-4000-8000-000000000001', true, false) $$,
  'P0002', 'trip_not_found', 'a non-member cannot apply a template');
reset role;

-- The safety net and the composite keys hold even for privileged code ---------------
select throws_ok($$ insert into public.group_allocations (trip_id, item_id, user_id, quantity)
                     values ('7a000000-0000-4000-8000-00000000000a', 'e1000000-0000-4000-8000-000000000002',
                             '11111111-1111-1111-1111-111111111111', 1) $$,
  '23514', 'exceeds_remaining', 'the safety net refuses an insert beyond the required quantity');
select throws_ok($$ update public.group_allocations set quantity = 6
                     where item_id = 'e1000000-0000-4000-8000-000000000003'
                       and user_id = '55555555-5555-5555-5555-555555555555' $$,
  '23514', 'exceeds_remaining', 'the safety net refuses an update beyond the required quantity');
select throws_ok($$ insert into public.group_allocations (trip_id, item_id, user_id, quantity)
                     values ('7a000000-0000-4000-8000-00000000000a', 'e2000000-0000-4000-8000-000000000001',
                             '11111111-1111-1111-1111-111111111111', 1) $$,
  '23503', null, 'an allocation cannot point at another trip''s item');
select throws_ok($$ update public.group_allocations set user_id = '44444444-4444-4444-4444-444444444444'
                     where item_id = 'e1000000-0000-4000-8000-000000000003' $$,
  '42501', null, 'an allocation''s person is immutable, even for privileged code');

-- Item deletion releases its allocations --------------------------------------------
select pg_temp.act_as('55555555-5555-5555-5555-555555555555');
select is(pg_temp.affected($$ delete from public.group_items where id = 'e1000000-0000-4000-8000-000000000002' $$), 1,
  'a participant deletes an item that has allocations');
reset role;
select is_empty($$ select id from public.group_allocations where item_id = 'e1000000-0000-4000-8000-000000000002' $$,
  'deleting an item deletes its allocations');

-- Change signals (D41, D51) -------------------------------------------------------------
select is(pg_temp.equipment_version('7a000000-0000-4000-8000-00000000000a'), 1::bigint,
  'counters do not move before commit: every bump so far is still pending (D51)');
set constraints all immediate;
select cmp_ok(pg_temp.equipment_version('7a000000-0000-4000-8000-00000000000a'), '>', 1::bigint,
  'the pending bumps run at commit time (here: when constraints become immediate)');
set constraints all deferred;

create temporary table signal_before as
  select * from public.trip_signals where trip_id = '7a000000-0000-4000-8000-00000000000a';
grant select on signal_before to authenticated;

select pg_temp.act_as('22222222-2222-2222-2222-222222222222');
savepoint undone;
insert into public.group_items (trip_id, name) values ('7a000000-0000-4000-8000-00000000000a', 'Rolled back');
rollback to savepoint undone;
set constraints all immediate;
select is(pg_temp.equipment_version('7a000000-0000-4000-8000-00000000000a'),
  (select equipment_version from signal_before), 'a rolled-back change never moves a counter');

insert into public.group_items (trip_id, name) values ('7a000000-0000-4000-8000-00000000000a', 'Gas canister');
select is(pg_temp.equipment_version('7a000000-0000-4000-8000-00000000000a'),
  (select equipment_version + 1 from signal_before), 'adding an item moves the equipment counter');
update public.group_allocations set status = 'ready'
 where item_id = 'e1000000-0000-4000-8000-000000000003' and user_id = '55555555-5555-5555-5555-555555555555';
select is(pg_temp.equipment_version('7a000000-0000-4000-8000-00000000000a'),
  (select equipment_version + 2 from signal_before), 'a status change moves the equipment counter');
select is(public.set_allocation('e1000000-0000-4000-8000-000000000003', '55555555-5555-5555-5555-555555555555', 4, 5), 'ok',
  'lowering a share');
select is(pg_temp.equipment_version('7a000000-0000-4000-8000-00000000000a'),
  (select equipment_version + 3 from signal_before), 'a quantity change moves the equipment counter');
reset role;
select is((select (details_version, members_version, tasks_version)::text from public.trip_signals
            where trip_id = '7a000000-0000-4000-8000-00000000000a'),
  (select (details_version, members_version, tasks_version)::text from signal_before),
  'equipment changes leave the other counters alone');
select is(pg_temp.equipment_version('7b000000-0000-4000-8000-00000000000b'), 3::bigint,
  'other trips'' counters do not move (trip B''s two fixture rows moved it twice)');

-- Templates ---------------------------------------------------------------------------
select pg_temp.act_as('22222222-2222-2222-2222-222222222222');
select results_eq($$ select slug from public.equipment_templates where slug <> 'pgtap_fixture' order by position $$,
  $$ values ('camping'), ('day_hike'), ('long_hike'), ('international_vacation'), ('beach') $$,
  'participants read the five approved templates');
select results_eq(
  $$ select t.slug, ti.kind::text, count(*)::int from public.equipment_templates t
       join public.equipment_template_items ti on ti.template_id = t.id
      where t.slug <> 'pgtap_fixture' group by t.slug, t.position, ti.kind order by t.position, ti.kind $$,
  $$ values ('camping', 'group', 16), ('camping', 'personal', 11),
            ('day_hike', 'group', 5), ('day_hike', 'personal', 8),
            ('long_hike', 'group', 12), ('long_hike', 'personal', 13),
            ('international_vacation', 'group', 5), ('international_vacation', 'personal', 11),
            ('beach', 'group', 9), ('beach', 'personal', 8) $$,
  'the approved templates hold 47 group and 51 personal items');
select results_eq(
  $$ select t.slug, ti.name, ti.category::text, ti.default_quantity from public.equipment_template_items ti
       join public.equipment_templates t on t.id = ti.template_id
      where (t.slug, ti.name) in (('camping', 'Dish soap'), ('camping', 'Sponge'), ('camping', 'Trash bag roll'),
                                  ('beach', 'Trash bag roll'),
                                  ('long_hike', 'Trowel'), ('international_vacation', 'Clothing set'),
                                  ('beach', 'Beach towel'))
      order by t.position, ti.position $$,
  $$ values ('camping', 'Dish soap', 'cooking', 1), ('camping', 'Sponge', 'cooking', 1),
            ('camping', 'Trash bag roll', 'other', 1), ('long_hike', 'Trowel', 'tools', 1),
            ('international_vacation', 'Clothing set', 'clothing', 1), ('beach', 'Trash bag roll', 'other', 1),
            ('beach', 'Beach towel', 'other', 1) $$,
  'the owner''s refinements are seeded (split, renamed and recategorized items)');
select is_empty(
  $$ select t.slug, lower(ti.name) from public.equipment_template_items ti
       join public.equipment_templates t on t.id = ti.template_id
      group by t.slug, lower(ti.name) having count(*) > 1 $$,
  'no template lists the same name twice');
select is_empty(
  $$ select ti.name from public.equipment_template_items ti
      where ti.name in ('Dish soap and sponge', 'Clothes for each day', 'Trash bags') $$,
  'replaced names are gone');

-- Item selection (D52): only the group items the user kept are added.
select results_eq(
  $$ select added, skipped from public.apply_template('7a000000-0000-4000-8000-00000000000a',
       'f0000000-0000-4000-8000-000000000001', true, false,
       array['f1000000-0000-4000-8000-000000000001', 'f1000000-0000-4000-8000-000000000004']::uuid[]) $$,
  $$ values (1, 1) $$,
  'a selection adds only the kept items (Folding table), still skipping Tent');
select is_empty($$ select id from public.group_items where name in ('Camp stove', 'Water filter')
                    and trip_id = '7a000000-0000-4000-8000-00000000000a' and created_by is not null $$,
  'deselected items are not added');
select results_eq(
  $$ select added, skipped from public.apply_template('7a000000-0000-4000-8000-00000000000a',
       'f0000000-0000-4000-8000-000000000001', true, false, '{}'::uuid[]) $$,
  $$ values (0, 0) $$,
  'an empty selection adds nothing');
select throws_ok($$ select * from public.apply_template('7a000000-0000-4000-8000-00000000000a',
                     'f0000000-0000-4000-8000-000000000001', true, false,
                     array['f1000000-0000-4000-8000-000000000005']::uuid[]) $$,
  '22023', 'invalid_selection', 'a personal item cannot be selected as a group item');
select throws_ok($$ select * from public.apply_template('7a000000-0000-4000-8000-00000000000a',
                     'f0000000-0000-4000-8000-000000000001', true, false,
                     array[(select ti.id from public.equipment_template_items ti
                             join public.equipment_templates t on t.id = ti.template_id
                            where t.slug = 'beach' and ti.kind = 'group' limit 1)]) $$,
  '22023', 'invalid_selection', 'another template''s item cannot be selected');
select results_eq(
  $$ select added, skipped from public.apply_template('7a000000-0000-4000-8000-00000000000a',
       'f0000000-0000-4000-8000-000000000001', true, false) $$,
  $$ values (1, 3) $$,
  'without a selection, every group item is added and names the list already has are skipped (any case)');
select is((select (category, quantity_required, created_by)::text from public.group_items
            where trip_id = '7a000000-0000-4000-8000-00000000000a' and name = 'Water filter'),
  '(food_water,1,22222222-2222-2222-2222-222222222222)', 'template items keep their English name, category and quantity');
select is_empty($$ select id from public.group_items where name = 'Sleeping bag' $$,
  'personal template items never reach the shared list');
select results_eq(
  $$ select added, skipped from public.apply_template('7a000000-0000-4000-8000-00000000000a',
       'f0000000-0000-4000-8000-000000000001', true, false) $$,
  $$ values (0, 4) $$,
  'applying the same template again adds nothing');
select results_eq(
  $$ select added, skipped from public.apply_template('7a000000-0000-4000-8000-00000000000a',
       'f0000000-0000-4000-8000-000000000001', false, false) $$,
  $$ values (0, 0) $$,
  'excluding the group section adds nothing');
select results_eq(
  $$ select added, skipped from public.apply_template('7a000000-0000-4000-8000-00000000000a',
       'f0000000-0000-4000-8000-000000000001', true, false, null, null) $$,
  $$ values (0, 4) $$,
  'the M6 signature keeps the group counts (personal items: 08_personal_equipment)');
select throws_ok($$ select * from public.apply_template('7a000000-0000-4000-8000-00000000000a',
                     gen_random_uuid(), true, false) $$,
  'P0002', 'template_not_found', 'an unknown template is refused');
reset role;

-- Removal and leaving release shares -------------------------------------------------
delete from signal_before;
insert into signal_before
  select * from public.trip_signals where trip_id = '7a000000-0000-4000-8000-00000000000a';
select ok(pg_temp.assigned('e1000000-0000-4000-8000-000000000004') = 2
          and pg_temp.share('e1000000-0000-4000-8000-000000000004', '22222222-2222-2222-2222-222222222222') is null,
  'Ethan handed both lanterns to Liam earlier');

select pg_temp.act_as('11111111-1111-1111-1111-111111111111');
select lives_ok($$ select public.remove_member('7a000000-0000-4000-8000-00000000000a',
                                               '22222222-2222-2222-2222-222222222222') $$,
  'the Owner removes Ethan');
reset role;
select is_empty($$ select id from public.group_allocations where user_id = '22222222-2222-2222-2222-222222222222'
                    and trip_id = '7a000000-0000-4000-8000-00000000000a' $$,
  'removal deletes the removed participant''s allocations, so their quantity is unassigned');
select is((select count(*)::int from public.group_allocations where user_id = '22222222-2222-2222-2222-222222222222'
            and trip_id = '7d000000-0000-4000-8000-00000000000d'), 1,
  'their allocations in other trips stay');
select ok((select (s.members_version > b.members_version and s.tasks_version > b.tasks_version
                   and s.equipment_version > b.equipment_version)
             from public.trip_signals s, signal_before b where s.trip_id = '7a000000-0000-4000-8000-00000000000a'),
  'removal moves the membership, tasks and equipment counters');

select pg_temp.act_as('55555555-5555-5555-5555-555555555555');
select lives_ok($$ select public.leave_trip('7a000000-0000-4000-8000-00000000000a') $$, 'Liam leaves the trip');
reset role;
select is_empty($$ select id from public.group_allocations where user_id = '55555555-5555-5555-5555-555555555555' $$,
  'leaving deletes the leaver''s allocations');
select is((select count(*)::int from public.group_items where trip_id = '7a000000-0000-4000-8000-00000000000a'), 8,
  'the items themselves stay in the trip');

-- Permanent deletion: no equipment writes once it has started; the cascade removes all --
select pg_temp.act_as('11111111-1111-1111-1111-111111111111');
select lives_ok($$ select public.begin_trip_deletion('7d000000-0000-4000-8000-00000000000d', 'Old Plans') $$,
  'the Owner starts deleting trip D');
reset role;
select pg_temp.act_as('22222222-2222-2222-2222-222222222222');
select throws_ok($$ insert into public.group_items (trip_id, name) values ('7d000000-0000-4000-8000-00000000000d', 'Late') $$,
  '55000', 'trip_deletion_in_progress', 'no items can be added once deletion has started');
select is(pg_temp.affected($$ update public.group_items set name = 'Late' where id = 'e4000000-0000-4000-8000-000000000001' $$), 0,
  'no items can be edited once deletion has started');
select is(pg_temp.affected($$ delete from public.group_items where id = 'e4000000-0000-4000-8000-000000000001' $$), 0,
  'no items can be deleted once deletion has started');
select is(pg_temp.affected($$ update public.group_allocations set status = 'packed'
                               where item_id = 'e4000000-0000-4000-8000-000000000001' $$), 0,
  'no status changes once deletion has started');
select throws_ok($$ select public.set_allocation('e4000000-0000-4000-8000-000000000001',
                                                 '22222222-2222-2222-2222-222222222222', 2, 1) $$,
  '55000', 'trip_deletion_in_progress', 'no quantity changes once deletion has started');
select throws_ok($$ select * from public.apply_template('7d000000-0000-4000-8000-00000000000d',
                     'f0000000-0000-4000-8000-000000000001', true, false) $$,
  '55000', 'trip_deletion_in_progress', 'no templates can be applied once deletion has started');
reset role;
select throws_ok($$ update public.group_allocations set status = 'packed'
                     where item_id = 'e4000000-0000-4000-8000-000000000001' $$,
  '55000', 'trip_deletion_in_progress', 'the trigger refuses even privileged writes');

set constraints all deferred;
select pg_temp.act_as('11111111-1111-1111-1111-111111111111');
select lives_ok($$ select public.delete_trip('7d000000-0000-4000-8000-00000000000d', 'Old Plans') $$,
  'the Owner deletes trip D, cascading through its equipment');
reset role;
select lives_ok($$ set constraints all immediate $$,
  'the deferred bumps of the cascade find no signal row and do nothing');
select is_empty($$ select id from public.group_items where trip_id = '7d000000-0000-4000-8000-00000000000d' $$,
  'deleting the trip deletes its items');
select is_empty($$ select id from public.group_allocations where trip_id = '7d000000-0000-4000-8000-00000000000d' $$,
  'and their allocations');

select * from finish();
rollback;
