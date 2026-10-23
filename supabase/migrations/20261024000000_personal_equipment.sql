-- M6: personal equipment, a private packing checklist per participant and trip.
--
-- Privacy (D16, D17, PRD §7.1): a row is visible to and changeable by its owner only,
-- never by other participants, the Trip Owner included. Every policy is
-- user_id = (select private.current_user_id()), so a revoked session matches nothing.
-- Inserts also require membership of the trip, and the composite foreign key
-- (trip_id, user_id) → trip_members cascades, so leaving, removal and trip deletion
-- delete the user's items and nobody keeps rows in a trip they don't belong to.
--
-- Nothing reads another user's rows: no view, no RPC, no helper. The only functions
-- that touch the table are the membership cascades (database-internal) and
-- apply_template, which writes and reads only the caller's own list.
--
-- Realtime (D17, D41): never published, and no change-signal trigger either. A shared
-- trip_signals counter would tell every member when someone edits their private list.
-- The owner's devices refetch on focus and after each change.
--
-- Trip deletion (D47, D51): writes lock the trip row FOR KEY SHARE and are refused
-- once deletion has started; client updates and deletes match nothing by then.
--
-- Status (D2, owner decision Q1 at M6 planning): per item, reusing the group values
-- not_ready / ready / packed (public.allocation_status).

-- Table ---------------------------------------------------------------------------

create table public.personal_items (
  id uuid primary key default gen_random_uuid(),
  trip_id uuid not null,
  -- Always the caller: not insertable or updatable by clients (column grants), and
  -- immutable (guard_row_update).
  user_id uuid not null default private.current_user_id(),
  -- User content (D12): never translated, also when inserted from a template.
  name text not null
    constraint personal_items_name_length
      check (char_length(name) between 1 and 200 and name = btrim(name) and name is nfc normalized),
  category public.equipment_category,
  custom_category text
    constraint personal_items_custom_category_length
      check (custom_category is null
             or (char_length(custom_category) between 1 and 40
                 and custom_category = btrim(custom_category)
                 and custom_category is nfc normalized)),
  quantity integer not null default 1
    constraint personal_items_quantity_range check (quantity between 1 and 9999),
  status public.allocation_status not null default 'not_ready',
  notes text
    constraint personal_items_notes_length
      check (notes is null or char_length(notes) between 1 and 2000),
  version integer not null default 1,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint personal_items_one_category check (category is null or custom_category is null),
  -- Only participants of the trip; leaving, removal and trip deletion delete the items.
  constraint personal_items_owner_is_participant
    foreign key (trip_id, user_id) references public.trip_members (trip_id, user_id) on delete cascade
);

comment on table public.personal_items is
  'A participant''s private packing checklist for one trip. Visible to and editable by that user only, never by the Trip Owner (D16). Never published to Realtime and never signalled (D17, D41).';

-- Serves the owner's list and the membership cascade.
create index personal_items_trip_user on public.personal_items (trip_id, user_id);

alter table public.personal_items enable row level security;

-- Grants and policies -----------------------------------------------------------

grant select, delete on public.personal_items to authenticated;
grant insert (trip_id, name, category, custom_category, quantity, status, notes)
  on public.personal_items to authenticated;
grant update (name, category, custom_category, quantity, status, notes)
  on public.personal_items to authenticated;
-- Test fixtures and future server-only admin code.
grant select, insert, update, delete on public.personal_items to service_role;

create policy "Users can read their own personal items"
  on public.personal_items for select
  to authenticated
  using (user_id = (select private.current_user_id()));

create policy "Members can add personal items to their own list"
  on public.personal_items for insert
  to authenticated
  with check (user_id = (select private.current_user_id()) and private.is_trip_member(trip_id));

create policy "Users can edit their own personal items"
  on public.personal_items for update
  to authenticated
  using (user_id = (select private.current_user_id()) and private.trip_accepts_writes(trip_id))
  with check (user_id = (select private.current_user_id()));

create policy "Users can delete their own personal items"
  on public.personal_items for delete
  to authenticated
  using (user_id = (select private.current_user_id()) and private.trip_accepts_writes(trip_id));

-- Row guards (BEFORE triggers run in name order: deletion guard first) --------------

create trigger personal_items_guard_deletion
  before insert or update or delete on public.personal_items
  for each row execute function private.guard_trip_child_deletion();

create trigger personal_items_guard_row_update
  before update on public.personal_items
  for each row execute function private.guard_row_update('id,trip_id,user_id,created_at');

-- Templates: the personal part (D20, D52) -------------------------------------------

drop function public.apply_template(uuid, uuid, boolean, boolean, uuid[]);

-- Adds the selected items of a template: group items to the trip's shared list and
-- personal items to the caller's own list only (never anyone else's). Names a list
-- already has are skipped (trimmed, NFC, case-insensitive); for personal items only
-- the caller's own list is compared, so the counts reveal nothing about other users.
-- p_group_item_ids / p_personal_item_ids: the template's items of that kind the user
-- kept in the preview; null means all of them, an empty array none.
-- Returns added / skipped for the group part (unchanged from M5) and personal_added /
-- personal_skipped for the personal part. The personal part moves no change signal.
-- Errors: trip_not_found (also for non-members and revoked sessions),
-- template_not_found, invalid_selection, trip_deletion_in_progress.
create function public.apply_template(
  p_trip_id uuid,
  p_template_id uuid,
  p_include_group boolean,
  p_include_personal boolean,
  p_group_item_ids uuid[] default null,
  p_personal_item_ids uuid[] default null
)
returns table (added integer, skipped integer, personal_added integer, personal_skipped integer)
language plpgsql
security definer
set search_path = ''
as $$
declare
  me uuid := private.current_user_id();
  deleting timestamptz;
  group_candidates integer := 0;
  group_inserted integer := 0;
  personal_candidates integer := 0;
  personal_inserted integer := 0;
begin
  if me is null then
    raise exception 'not authenticated' using errcode = '42501';
  end if;
  if not private.is_trip_member(p_trip_id) then
    raise exception 'trip_not_found' using errcode = 'P0002';
  end if;
  if not exists (select 1 from public.equipment_templates t where t.id = p_template_id) then
    raise exception 'template_not_found' using errcode = 'P0002';
  end if;
  -- A selection may only name this template's items of that kind.
  if p_group_item_ids is not null and (
       array_position(p_group_item_ids, null) is not null
       or exists (
         select 1 from unnest(p_group_item_ids) chosen(id)
          where not exists (
            select 1 from public.equipment_template_items ti
             where ti.id = chosen.id and ti.template_id = p_template_id and ti.kind = 'group'))) then
    raise exception 'invalid_selection' using errcode = '22023';
  end if;
  if p_personal_item_ids is not null and (
       array_position(p_personal_item_ids, null) is not null
       or exists (
         select 1 from unnest(p_personal_item_ids) chosen(id)
          where not exists (
            select 1 from public.equipment_template_items ti
             where ti.id = chosen.id and ti.template_id = p_template_id and ti.kind = 'personal'))) then
    raise exception 'invalid_selection' using errcode = '22023';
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

  if coalesce(p_include_group, false) then
    select count(*) into group_candidates
      from public.equipment_template_items ti
     where ti.template_id = p_template_id and ti.kind = 'group'
       and (p_group_item_ids is null or ti.id = any (p_group_item_ids));

    insert into public.group_items (trip_id, name, category, quantity_required, created_by)
    select p_trip_id, ti.name, ti.category, ti.default_quantity, me
      from public.equipment_template_items ti
     where ti.template_id = p_template_id
       and ti.kind = 'group'
       and (p_group_item_ids is null or ti.id = any (p_group_item_ids))
       and not exists (
         select 1 from public.group_items gi
          where gi.trip_id = p_trip_id
            and lower(normalize(gi.name, nfc)) = lower(normalize(ti.name, nfc)))
     order by ti.position;
    get diagnostics group_inserted = row_count;
  end if;

  if coalesce(p_include_personal, false) then
    select count(*) into personal_candidates
      from public.equipment_template_items ti
     where ti.template_id = p_template_id and ti.kind = 'personal'
       and (p_personal_item_ids is null or ti.id = any (p_personal_item_ids));

    -- SECURITY DEFINER bypasses RLS: both the owner and the duplicate check are
    -- pinned to the caller explicitly.
    insert into public.personal_items (trip_id, user_id, name, category, quantity)
    select p_trip_id, me, ti.name, ti.category, ti.default_quantity
      from public.equipment_template_items ti
     where ti.template_id = p_template_id
       and ti.kind = 'personal'
       and (p_personal_item_ids is null or ti.id = any (p_personal_item_ids))
       and not exists (
         select 1 from public.personal_items pi
          where pi.trip_id = p_trip_id
            and pi.user_id = me
            and lower(normalize(pi.name, nfc)) = lower(normalize(ti.name, nfc)))
     order by ti.position;
    get diagnostics personal_inserted = row_count;
  end if;

  return query select group_inserted, group_candidates - group_inserted,
                      personal_inserted, personal_candidates - personal_inserted;
end;
$$;

revoke all on function public.apply_template(uuid, uuid, boolean, boolean, uuid[], uuid[]) from public, anon;
grant execute on function public.apply_template(uuid, uuid, boolean, boolean, uuid[], uuid[]) to authenticated;
