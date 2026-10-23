-- M5: group equipment (shared, quantity-based) and equipment templates.
--
-- Items belong to the trip: every participant (Owner or Editor) reads, adds, edits and
-- deletes them (RLS through private.is_trip_member(), session-aware, D26). Each item has
-- a required quantity that is split among participants through allocations.
--
-- Allocations (D18): clients can read them and change only their status (column
-- grant). Quantities change only through set_allocation / set_allocations /
-- transfer_allocation, which lock in one order everywhere (D51):
--   1. the trip row FOR KEY SHARE (refusing trips whose deletion has started),
--   2. the item row FOR UPDATE,
--   3. the trip_members rows of the caller and every target FOR KEY SHARE (by user id),
--   4. every allocation row the call touches FOR NO KEY UPDATE (by user id),
--   5. the writes, decreases before increases,
--   6. trip_signals, at commit (deferred constraint triggers, see below).
-- expected quantities catch stale edits, a trigger re-checks Σ assigned ≤ required as a
-- safety net, and raising a Ready/Packed allocation resets it to Not ready.
--
-- Change signals (D41, D51): every *_bump_signal trigger is now a deferred constraint
-- trigger, so trip_signals is always the last row a transaction locks. Membership
-- removal cascades into several tables (tasks, allocations, later personal items); an
-- immediate bump inside the first cascade could otherwise wait on a row whose holder is
-- itself waiting for trip_signals. The bump still happens in the same transaction, so
-- a rolled-back change never moves a counter.
--
-- Trip deletion (D47 pattern): equipment writes lock the trip row FOR KEY SHARE and are
-- refused once deletion has started; delete_trip's own cascade still goes ahead.
--
-- Realtime (D41): none of these tables is published; equipment_version signals changes.

-- Types ---------------------------------------------------------------------------

-- Built-in categories (D19), shared with personal equipment (M6). Labels are localized
-- in the app; a custom category is a text label on the item instead.
create type public.equipment_category as enum (
  'shelter', 'sleeping', 'cooking', 'food_water', 'clothing', 'navigation',
  'safety_first_aid', 'tools', 'electronics', 'documents', 'toiletries', 'other'
);

-- Preparation status of one allocation (D2).
create type public.allocation_status as enum ('not_ready', 'ready', 'packed');

-- Whether a template item goes to the shared list or the caller's own list (D20).
create type public.equipment_kind as enum ('group', 'personal');

-- Group items -----------------------------------------------------------------------

create table public.group_items (
  id uuid primary key default gen_random_uuid(),
  trip_id uuid not null references public.trips (id) on delete cascade,
  -- User content (D12): never translated, also when inserted from a template.
  name text not null
    constraint group_items_name_length
      check (char_length(name) between 1 and 200 and name = btrim(name) and name is nfc normalized),
  category public.equipment_category,
  custom_category text
    constraint group_items_custom_category_length
      check (custom_category is null
             or (char_length(custom_category) between 1 and 40
                 and custom_category = btrim(custom_category)
                 and custom_category is nfc normalized)),
  quantity_required integer not null default 1
    constraint group_items_quantity_range check (quantity_required between 1 and 9999),
  notes text
    constraint group_items_notes_length
      check (notes is null or char_length(notes) between 1 and 2000),
  -- Audit only (not shown); cleared if the account is ever deleted.
  created_by uuid default private.current_user_id() references auth.users (id) on delete set null,
  version integer not null default 1,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint group_items_one_category check (category is null or custom_category is null),
  -- Target of the allocations' composite key, so an allocation and its item always
  -- belong to the same trip.
  constraint group_items_trip_item unique (trip_id, id)
);

comment on table public.group_items is
  'Shared trip equipment with a required quantity. Members read and write every item; quantities are split through group_allocations. Never published to Realtime (D41).';

alter table public.group_items enable row level security;

-- Allocations ---------------------------------------------------------------------

create table public.group_allocations (
  id uuid primary key default gen_random_uuid(),
  trip_id uuid not null,
  item_id uuid not null,
  user_id uuid not null,
  quantity integer not null
    constraint group_allocations_quantity_range check (quantity between 1 and 9999),
  status public.allocation_status not null default 'not_ready',
  -- Moves only when the quantity changes (status changes are bookkeeping), so a client
  -- can make a status change conditional on the share it saw.
  version integer not null default 1,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint group_allocations_one_per_person unique (item_id, user_id),
  constraint group_allocations_item_in_trip
    foreign key (trip_id, item_id) references public.group_items (trip_id, id) on delete cascade,
  -- Only participants of the same trip; leaving or removal releases their share.
  constraint group_allocations_user_is_participant
    foreign key (trip_id, user_id) references public.trip_members (trip_id, user_id) on delete cascade
);

comment on table public.group_allocations is
  'One participant''s share of a group item and its preparation status. Quantities change only through the locking RPCs (D18); clients may update status only. Never published (D41).';

-- Serves the membership cascade (removal and leaving) and "what am I bringing" reads.
create index group_allocations_trip_user on public.group_allocations (trip_id, user_id);

alter table public.group_allocations enable row level security;

-- Grants and policies -----------------------------------------------------------

grant select, delete on public.group_items to authenticated;
grant insert (trip_id, name, category, custom_category, quantity_required, notes)
  on public.group_items to authenticated;
grant update (name, category, custom_category, quantity_required, notes)
  on public.group_items to authenticated;
grant select on public.group_allocations to authenticated;
grant update (status) on public.group_allocations to authenticated;
-- Test fixtures and future server-only admin code.
grant select, insert, update, delete on public.group_items to service_role;
grant select, insert, update, delete on public.group_allocations to service_role;

-- Updates and deletes match nothing once the trip's deletion has started, so a client
-- write never takes a child row lock that delete_trip's cascade would wait for.
create function private.trip_accepts_writes(p_trip_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.trips t
     where t.id = p_trip_id and t.deletion_started_at is null
  )
$$;

revoke all on function private.trip_accepts_writes(uuid) from public;
grant execute on function private.trip_accepts_writes(uuid) to authenticated;

create policy "Members can read their trips' group items"
  on public.group_items for select
  to authenticated
  using (private.is_trip_member(trip_id));

create policy "Members can add group items to their trips"
  on public.group_items for insert
  to authenticated
  with check (private.is_trip_member(trip_id));

create policy "Members can edit their trips' group items"
  on public.group_items for update
  to authenticated
  using (private.is_trip_member(trip_id) and private.trip_accepts_writes(trip_id))
  with check (private.is_trip_member(trip_id));

create policy "Members can delete their trips' group items"
  on public.group_items for delete
  to authenticated
  using (private.is_trip_member(trip_id) and private.trip_accepts_writes(trip_id));

create policy "Members can read their trips' allocations"
  on public.group_allocations for select
  to authenticated
  using (private.is_trip_member(trip_id));

create policy "Members can set the status of their trips' allocations"
  on public.group_allocations for update
  to authenticated
  using (private.is_trip_member(trip_id) and private.trip_accepts_writes(trip_id))
  with check (private.is_trip_member(trip_id));

-- Row guards ---------------------------------------------------------------------
-- BEFORE triggers run in name order: deletion guard, then the others.

-- Refuses writes to a trip's child rows once its permanent deletion has started (D47
-- pattern; the tasks table has its own copy). FOR KEY SHARE on the trip row is held
-- until the write commits and conflicts with begin_trip_deletion's FOR UPDATE. When the
-- trip row is no longer visible, the change is delete_trip's own cascade.
create function private.guard_trip_child_deletion()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  child_trip uuid := coalesce(new.trip_id, old.trip_id);
  started timestamptz;
begin
  select t.deletion_started_at into started
    from public.trips t
   where t.id = child_trip
     for key share;
  if started is not null then
    raise exception 'trip_deletion_in_progress' using errcode = '55000';
  end if;
  return coalesce(new, old);
end;
$$;

-- The required quantity can never drop below what is already assigned. The item row
-- is locked by the UPDATE itself, and every quantity increase takes that lock first,
-- so the sum cannot grow while this runs. (VOLATILE on purpose: it must see allocations
-- committed while the UPDATE waited for the row.)
create function private.guard_required_quantity()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if new.quantity_required < (select coalesce(sum(a.quantity), 0)
                                from public.group_allocations a
                               where a.item_id = new.id) then
    raise exception 'required_below_assigned' using errcode = '23514';
  end if;
  return new;
end;
$$;

-- Safety net behind the RPCs: Σ assigned ≤ required after every insert or quantity
-- change. FOR SHARE on the item conflicts with a concurrent required-quantity edit;
-- the RPCs already hold the item FOR UPDATE, so it costs them nothing. Not fired on
-- DELETE, which only ever releases quantity (and runs inside membership cascades).
create function private.assert_allocation_total()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  required integer;
begin
  select i.quantity_required into required
    from public.group_items i
   where i.id = new.item_id
     for share;
  if (select coalesce(sum(a.quantity), 0)
        from public.group_allocations a
       where a.item_id = new.item_id) > required then
    raise exception 'exceeds_remaining' using errcode = '23514';
  end if;
  return null;
end;
$$;

revoke all on function private.guard_trip_child_deletion() from public;
revoke all on function private.guard_required_quantity() from public;
revoke all on function private.assert_allocation_total() from public;

create trigger group_items_guard_deletion
  before insert or update or delete on public.group_items
  for each row execute function private.guard_trip_child_deletion();

create trigger group_items_guard_required_quantity
  before update of quantity_required on public.group_items
  for each row execute function private.guard_required_quantity();

create trigger group_items_guard_row_update
  before update on public.group_items
  for each row execute function private.guard_row_update('id,trip_id,created_by,created_at');

create trigger group_allocations_guard_deletion
  before insert or update or delete on public.group_allocations
  for each row execute function private.guard_trip_child_deletion();

create trigger group_allocations_guard_row_update
  before update on public.group_allocations
  for each row execute function private.guard_row_update('id,trip_id,item_id,user_id,created_at', 'status');

-- AFTER triggers fire in name order; the assertion runs before the (deferred) bump.
create trigger group_allocations_assert_total
  after insert or update of quantity on public.group_allocations
  for each row execute function private.assert_allocation_total();

-- Change signals (D41, D51) -----------------------------------------------------------

alter table public.trip_signals add column equipment_version bigint not null default 1;

-- Existing bumps become deferred constraint triggers (same function, same counters).
drop trigger trips_bump_signal on public.trips;
create constraint trigger trips_bump_signal
  after update on public.trips
  deferrable initially deferred
  for each row execute function private.bump_trip_signal('id', 'details_version');

drop trigger trip_members_bump_signal on public.trip_members;
create constraint trigger trip_members_bump_signal
  after insert or update or delete on public.trip_members
  deferrable initially deferred
  for each row execute function private.bump_trip_signal('trip_id', 'members_version');

drop trigger tasks_bump_signal on public.tasks;
create constraint trigger tasks_bump_signal
  after insert or update or delete on public.tasks
  deferrable initially deferred
  for each row execute function private.bump_trip_signal('trip_id', 'tasks_version');

create constraint trigger group_items_bump_signal
  after insert or update or delete on public.group_items
  deferrable initially deferred
  for each row execute function private.bump_trip_signal('trip_id', 'equipment_version');

create constraint trigger group_allocations_bump_signal
  after insert or update or delete on public.group_allocations
  deferrable initially deferred
  for each row execute function private.bump_trip_signal('trip_id', 'equipment_version');

-- Allocation RPCs -------------------------------------------------------------------

-- Takes the locks for an allocation change (steps 1–4 of the lock order) and returns
-- the item's trip and required quantity. p_users: every participant whose allocation
-- the call may touch; those in p_must_be_members must still belong to the trip.
-- Errors: item_not_found (also for non-members and revoked sessions),
-- trip_deletion_in_progress, not_a_participant.
create function private.lock_item_for_allocation(
  p_item_id uuid,
  p_users uuid[],
  p_must_be_members uuid[],
  out trip_id uuid,
  out quantity_required integer
)
language plpgsql
security definer
set search_path = ''
as $$
declare
  me uuid := private.current_user_id();
  deleting timestamptz;
  locked uuid[];
begin
  if me is null then
    raise exception 'not authenticated' using errcode = '42501';
  end if;

  select i.trip_id into trip_id from public.group_items i where i.id = p_item_id;
  -- Non-members learn nothing and cannot take locks on other people's trips.
  if trip_id is null or not private.is_trip_member(trip_id) then
    raise exception 'item_not_found' using errcode = 'P0002';
  end if;

  select t.deletion_started_at into deleting
    from public.trips t where t.id = trip_id
     for key share;
  if not found then
    raise exception 'item_not_found' using errcode = 'P0002';
  end if;
  if deleting is not null then
    raise exception 'trip_deletion_in_progress' using errcode = '55000';
  end if;

  select i.quantity_required into quantity_required
    from public.group_items i where i.id = p_item_id
     for update;
  if not found then
    raise exception 'item_not_found' using errcode = 'P0002';
  end if;

  -- Waits for a removal of any of these people that is in flight, then sees the result.
  select coalesce(array_agg(m.user_id), '{}') into locked
    from (select m.user_id
            from public.trip_members m
           where m.trip_id = lock_item_for_allocation.trip_id
             and m.user_id = any (array_append(p_users, me))
           order by m.user_id
             for key share) m;
  if not me = any (locked) then
    raise exception 'item_not_found' using errcode = 'P0002';
  end if;
  if not p_must_be_members <@ locked then
    raise exception 'not_a_participant' using errcode = '23503';
  end if;
end;
$$;

-- Applies a set of allocation changes to one item, all or nothing. p_changes is an
-- array of {user_id, quantity, expected_quantity}: quantity 0 removes the allocation,
-- expected_quantity 0 means "none existed". Returns the participants whose Ready or
-- Packed status was reset because their share grew.
-- Errors: invalid_changes, item_not_found, trip_deletion_in_progress,
-- not_a_participant, allocation_changed, exceeds_remaining.
create function private.apply_allocation_changes(p_item_id uuid, p_changes jsonb)
returns setof uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  item record;
  change record;
  users uuid[];
  quantities integer[];
  expected integer[];
  growing uuid[];
  current_quantity integer;
  current_status public.allocation_status;
  untouched integer;
  wanted integer;
begin
  -- Validates every entry before taking any lock.
  if jsonb_typeof(p_changes) is distinct from 'array'
     or jsonb_array_length(p_changes) not between 1 and 50 then
    raise exception 'invalid_changes' using errcode = '22023';
  end if;
  begin
    select array_agg(c.user_id order by c.user_id),
           array_agg(c.quantity order by c.user_id),
           array_agg(c.expected_quantity order by c.user_id)
      into users, quantities, expected
      from jsonb_to_recordset(p_changes) as c(user_id uuid, quantity integer, expected_quantity integer);
  exception when others then
    -- Entries that are not objects, malformed ids or numbers.
    raise exception 'invalid_changes' using errcode = '22023';
  end;
  if array_position(users, null) is not null
     or (select count(distinct u) from unnest(users) u) <> cardinality(users)
     or exists (select 1 from unnest(quantities, expected) as c(quantity, expected)
                 where c.quantity is null or c.expected is null
                    or c.quantity not between 0 and 9999 or c.expected not between 0 and 9999) then
    raise exception 'invalid_changes' using errcode = '22023';
  end if;

  select coalesce(array_agg(c.user_id), '{}') into growing
    from unnest(users, quantities) as c(user_id, quantity) where c.quantity > 0;

  select * into item from private.lock_item_for_allocation(p_item_id, users, growing);

  -- Step 4: lock the rows this call touches, in user order.
  perform 1 from public.group_allocations a
    where a.item_id = p_item_id and a.user_id = any (users)
    order by a.user_id
      for no key update;

  -- Stale edits: every share must still be what the user saw.
  if exists (
    select 1 from unnest(users, expected) as c(user_id, expected)
      left join public.group_allocations a on a.item_id = p_item_id and a.user_id = c.user_id
     where coalesce(a.quantity, 0) <> c.expected) then
    raise exception 'allocation_changed' using errcode = '55000';
  end if;

  select coalesce(sum(a.quantity), 0) into untouched
    from public.group_allocations a
   where a.item_id = p_item_id and not a.user_id = any (users);
  select sum(q) into wanted from unnest(quantities) q;
  if untouched + wanted > item.quantity_required then
    raise exception 'exceeds_remaining' using errcode = '23514';
  end if;

  -- Decreases first, so the total never exceeds the required quantity in between.
  delete from public.group_allocations a
   using unnest(users, quantities) as c(user_id, quantity)
   where a.item_id = p_item_id and a.user_id = c.user_id and c.quantity = 0;
  update public.group_allocations a
     set quantity = c.quantity
    from unnest(users, quantities) as c(user_id, quantity)
   where a.item_id = p_item_id and a.user_id = c.user_id
     and c.quantity > 0 and c.quantity < a.quantity;

  -- Increases: a grown Ready/Packed share is no longer ready (PRD §7.2).
  for change in
    select c.user_id, c.quantity
      from unnest(users, quantities, expected) as c(user_id, quantity, expected)
     where c.quantity > c.expected
     order by c.user_id
  loop
    select a.status into current_status
      from public.group_allocations a
     where a.item_id = p_item_id and a.user_id = change.user_id;
    if not found then
      insert into public.group_allocations (trip_id, item_id, user_id, quantity)
      values (item.trip_id, p_item_id, change.user_id, change.quantity);
    else
      update public.group_allocations a
         set quantity = change.quantity, status = 'not_ready'
       where a.item_id = p_item_id and a.user_id = change.user_id;
      if current_status <> 'not_ready' then
        return next change.user_id;
      end if;
    end if;
  end loop;
end;
$$;

-- Sets one participant's share of an item (0 removes it). Returns 'status_reset' when a
-- Ready or Packed share grew and went back to Not ready, otherwise 'ok'.
create function public.set_allocation(
  p_item_id uuid,
  p_user_id uuid,
  p_quantity integer,
  p_expected_quantity integer
)
returns text
language plpgsql
security definer
set search_path = ''
as $$
declare
  reset integer;
begin
  select count(*) into reset
    from private.apply_allocation_changes(p_item_id, jsonb_build_array(
           jsonb_build_object('user_id', p_user_id, 'quantity', p_quantity,
                              'expected_quantity', p_expected_quantity)));
  return case when reset > 0 then 'status_reset' else 'ok' end;
end;
$$;

-- The item sheet's single Save (D50): several shares of one item, all or nothing.
-- Returns the participants whose status was reset.
create function public.set_allocations(p_item_id uuid, p_changes jsonb)
returns table (user_id uuid)
language sql
security definer
set search_path = ''
as $$
  select r from private.apply_allocation_changes(p_item_id, p_changes) r
$$;

-- Moves part of one participant's share to another, atomically: the source first
-- (deleted at 0), then the target, whose Ready/Packed status resets if it grew.
-- Errors: invalid_transfer, item_not_found, trip_deletion_in_progress,
-- not_a_participant, insufficient_source.
create function public.transfer_allocation(
  p_item_id uuid,
  p_from uuid,
  p_to uuid,
  p_quantity integer
)
returns text
language plpgsql
security definer
set search_path = ''
as $$
declare
  item record;
  source_quantity integer;
  target_status public.allocation_status;
begin
  if p_from is null or p_to is null or p_from = p_to
     or p_quantity is null or p_quantity not between 1 and 9999 then
    raise exception 'invalid_transfer' using errcode = '22023';
  end if;

  select * into item from private.lock_item_for_allocation(p_item_id, array[p_from, p_to], array[p_to]);

  perform 1 from public.group_allocations a
    where a.item_id = p_item_id and a.user_id in (p_from, p_to)
    order by a.user_id
      for no key update;

  select a.quantity into source_quantity
    from public.group_allocations a
   where a.item_id = p_item_id and a.user_id = p_from;
  if coalesce(source_quantity, 0) < p_quantity then
    raise exception 'insufficient_source' using errcode = '22023';
  end if;

  if source_quantity = p_quantity then
    delete from public.group_allocations a where a.item_id = p_item_id and a.user_id = p_from;
  else
    update public.group_allocations a
       set quantity = a.quantity - p_quantity
     where a.item_id = p_item_id and a.user_id = p_from;
  end if;

  select a.status into target_status
    from public.group_allocations a
   where a.item_id = p_item_id and a.user_id = p_to;
  if not found then
    insert into public.group_allocations (trip_id, item_id, user_id, quantity)
    values (item.trip_id, p_item_id, p_to, p_quantity);
    return 'ok';
  end if;

  update public.group_allocations a
     set quantity = a.quantity + p_quantity, status = 'not_ready'
   where a.item_id = p_item_id and a.user_id = p_to;
  return case when target_status <> 'not_ready' then 'status_reset' else 'ok' end;
end;
$$;

revoke all on function private.lock_item_for_allocation(uuid, uuid[], uuid[]) from public;
revoke all on function private.apply_allocation_changes(uuid, jsonb) from public;
revoke all on function public.set_allocation(uuid, uuid, integer, integer) from public, anon;
revoke all on function public.set_allocations(uuid, jsonb) from public, anon;
revoke all on function public.transfer_allocation(uuid, uuid, uuid, integer) from public, anon;
grant execute on function public.set_allocation(uuid, uuid, integer, integer) to authenticated;
grant execute on function public.set_allocations(uuid, jsonb) to authenticated;
grant execute on function public.transfer_allocation(uuid, uuid, uuid, integer) to authenticated;

-- Templates -------------------------------------------------------------------------

-- Seeded starter templates (read-only). Titles are localized in the app by slug; item
-- names are English user content once inserted (D12, D20).
create table public.equipment_templates (
  id uuid primary key default gen_random_uuid(),
  slug text not null unique
    constraint equipment_templates_slug_format check (slug ~ '^[a-z][a-z_]{0,39}$'),
  position integer not null unique
);

create table public.equipment_template_items (
  id uuid primary key default gen_random_uuid(),
  template_id uuid not null references public.equipment_templates (id) on delete cascade,
  kind public.equipment_kind not null,
  name text not null
    constraint equipment_template_items_name_length
      check (char_length(name) between 1 and 200 and name = btrim(name) and name is nfc normalized),
  category public.equipment_category not null,
  default_quantity integer not null default 1
    constraint equipment_template_items_quantity_range check (default_quantity between 1 and 9999),
  position integer not null,
  constraint equipment_template_items_position unique (template_id, position)
);

comment on table public.equipment_templates is
  'Seeded starter templates (camping, day hike, longer hike, international vacation, beach). Read-only.';
comment on table public.equipment_template_items is
  'Template items in English, each tagged group or personal (D20). Read-only.';

alter table public.equipment_templates enable row level security;
alter table public.equipment_template_items enable row level security;

grant select on public.equipment_templates to authenticated;
grant select on public.equipment_template_items to authenticated;
grant select, insert, update, delete on public.equipment_templates to service_role;
grant select, insert, update, delete on public.equipment_template_items to service_role;

create policy "Signed-in users can read templates"
  on public.equipment_templates for select
  to authenticated
  using ((select private.current_user_id()) is not null);

create policy "Signed-in users can read template items"
  on public.equipment_template_items for select
  to authenticated
  using ((select private.current_user_id()) is not null);

-- The approved five templates; their items are seeded after the owner reviews them.
insert into public.equipment_templates (slug, position) values
  ('camping', 1),
  ('day_hike', 2),
  ('long_hike', 3),
  ('international_vacation', 4),
  ('beach', 5);

-- Adds a template's group items to the trip's shared list, skipping names the list
-- already has (trimmed, NFC, case-insensitive). Personal items are added only to the
-- caller's own list and arrive with M6; asking for them is refused until then.
-- Errors: trip_not_found (also for non-members), template_not_found, not_supported,
-- trip_deletion_in_progress.
create function public.apply_template(
  p_trip_id uuid,
  p_template_id uuid,
  p_include_group boolean,
  p_include_personal boolean
)
returns table (added integer, skipped integer)
language plpgsql
security definer
set search_path = ''
as $$
declare
  me uuid := private.current_user_id();
  deleting timestamptz;
  candidates integer;
  inserted integer := 0;
begin
  if me is null then
    raise exception 'not authenticated' using errcode = '42501';
  end if;
  if not private.is_trip_member(p_trip_id) then
    raise exception 'trip_not_found' using errcode = 'P0002';
  end if;
  if coalesce(p_include_personal, false) then
    raise exception 'not_supported' using errcode = '0A000';
  end if;
  if not exists (select 1 from public.equipment_templates t where t.id = p_template_id) then
    raise exception 'template_not_found' using errcode = 'P0002';
  end if;

  -- One application at a time per trip, so two of them cannot both add a name.
  perform pg_advisory_xact_lock(hashtextextended('apply_template:' || p_trip_id::text, 0));

  select t.deletion_started_at into deleting
    from public.trips t where t.id = p_trip_id
     for key share;
  if not found or not private.is_trip_member(p_trip_id) then
    raise exception 'trip_not_found' using errcode = 'P0002';
  end if;
  if deleting is not null then
    raise exception 'trip_deletion_in_progress' using errcode = '55000';
  end if;

  if not coalesce(p_include_group, false) then
    return query select 0, 0;
    return;
  end if;

  select count(*) into candidates
    from public.equipment_template_items ti
   where ti.template_id = p_template_id and ti.kind = 'group';

  insert into public.group_items (trip_id, name, category, quantity_required, created_by)
  select p_trip_id, ti.name, ti.category, ti.default_quantity, me
    from public.equipment_template_items ti
   where ti.template_id = p_template_id
     and ti.kind = 'group'
     and not exists (
       select 1 from public.group_items gi
        where gi.trip_id = p_trip_id
          and lower(normalize(gi.name, nfc)) = lower(normalize(ti.name, nfc)))
   order by ti.position;
  get diagnostics inserted = row_count;

  return query select inserted, candidates - inserted;
end;
$$;

revoke all on function public.apply_template(uuid, uuid, boolean, boolean) from public, anon;
grant execute on function public.apply_template(uuid, uuid, boolean, boolean) to authenticated;
