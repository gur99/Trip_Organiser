-- M5: the approved starter template contents (owner review, Checkpoint 2, 2026-10-23)
-- and item selection when applying a template (D52).
--
-- Quantities are fixed defaults for a group of about four (owner decision); they are
-- editable suggestions: nothing is assigned, and anyone can change an item's required
-- quantity afterwards (D49). Item names are English user content once inserted (D12).
-- Personal items are stored for M6 and are never added in M5 (D20).

-- Item selection (D52) ------------------------------------------------------------

drop function public.apply_template(uuid, uuid, boolean, boolean);

-- Adds the selected group items of a template to the trip's shared list, skipping
-- names the list already has (trimmed, NFC, case-insensitive). p_group_item_ids: the
-- template's group items the user kept in the preview; null means all of them, an
-- empty array none. Personal items are added only to the caller's own list and
-- arrive with M6; asking for them is refused until then.
-- Errors: trip_not_found (also for non-members), template_not_found,
-- invalid_selection, not_supported, trip_deletion_in_progress.
create function public.apply_template(
  p_trip_id uuid,
  p_template_id uuid,
  p_include_group boolean,
  p_include_personal boolean,
  p_group_item_ids uuid[] default null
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
  -- A selection may only name this template's group items.
  if p_group_item_ids is not null and (
       array_position(p_group_item_ids, null) is not null
       or exists (
         select 1 from unnest(p_group_item_ids) chosen(id)
          where not exists (
            select 1 from public.equipment_template_items ti
             where ti.id = chosen.id and ti.template_id = p_template_id and ti.kind = 'group'))) then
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

  if not coalesce(p_include_group, false) then
    return query select 0, 0;
    return;
  end if;

  select count(*) into candidates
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
  get diagnostics inserted = row_count;

  return query select inserted, candidates - inserted;
end;
$$;

revoke all on function public.apply_template(uuid, uuid, boolean, boolean, uuid[]) from public, anon;
grant execute on function public.apply_template(uuid, uuid, boolean, boolean, uuid[]) to authenticated;

-- Approved contents -----------------------------------------------------------------

insert into public.equipment_template_items (template_id, kind, name, category, default_quantity, position)
select t.id, v.kind::public.equipment_kind, v.name, v.category::public.equipment_category, v.quantity, v.position
  from public.equipment_templates t
  join (values
    -- Camping: 16 group, 11 personal.
    ('camping', 'group', 'Tent', 'shelter', 2, 1),
    ('camping', 'group', 'Tarp', 'shelter', 1, 2),
    ('camping', 'group', 'Camp stove', 'cooking', 1, 3),
    ('camping', 'group', 'Gas canister', 'cooking', 2, 4),
    ('camping', 'group', 'Cooking pot set', 'cooking', 1, 5),
    ('camping', 'group', 'Lighter', 'cooking', 2, 6),
    ('camping', 'group', 'Dish soap', 'cooking', 1, 7),
    ('camping', 'group', 'Sponge', 'cooking', 1, 8),
    ('camping', 'group', 'Cooler', 'food_water', 1, 9),
    ('camping', 'group', 'Water container', 'food_water', 1, 10),
    ('camping', 'group', 'Camp chair', 'other', 4, 11),
    ('camping', 'group', 'Folding table', 'other', 1, 12),
    ('camping', 'group', 'Lantern', 'electronics', 2, 13),
    ('camping', 'group', 'First-aid kit', 'safety_first_aid', 1, 14),
    ('camping', 'group', 'Multi-tool', 'tools', 1, 15),
    ('camping', 'group', 'Trash bag roll', 'other', 1, 16),
    ('camping', 'personal', 'Sleeping bag', 'sleeping', 1, 17),
    ('camping', 'personal', 'Sleeping pad', 'sleeping', 1, 18),
    ('camping', 'personal', 'Pillow', 'sleeping', 1, 19),
    ('camping', 'personal', 'Headlamp', 'electronics', 1, 20),
    ('camping', 'personal', 'Warm layer', 'clothing', 1, 21),
    ('camping', 'personal', 'Rain jacket', 'clothing', 1, 22),
    ('camping', 'personal', 'Water bottle', 'food_water', 1, 23),
    ('camping', 'personal', 'Plate, cup and cutlery', 'cooking', 1, 24),
    ('camping', 'personal', 'Toiletry kit', 'toiletries', 1, 25),
    ('camping', 'personal', 'Sunscreen', 'toiletries', 1, 26),
    ('camping', 'personal', 'Insect repellent', 'toiletries', 1, 27),
    -- Day hike: 5 group, 8 personal.
    ('day_hike', 'group', 'First-aid kit', 'safety_first_aid', 1, 1),
    ('day_hike', 'group', 'Emergency blanket', 'safety_first_aid', 1, 2),
    ('day_hike', 'group', 'Trail map', 'navigation', 1, 3),
    ('day_hike', 'group', 'Power bank', 'electronics', 1, 4),
    ('day_hike', 'group', 'Snacks to share', 'food_water', 1, 5),
    ('day_hike', 'personal', 'Daypack', 'other', 1, 6),
    ('day_hike', 'personal', 'Water bottle', 'food_water', 2, 7),
    ('day_hike', 'personal', 'Snacks', 'food_water', 1, 8),
    ('day_hike', 'personal', 'Hiking shoes', 'clothing', 1, 9),
    ('day_hike', 'personal', 'Sun hat', 'clothing', 1, 10),
    ('day_hike', 'personal', 'Rain jacket', 'clothing', 1, 11),
    ('day_hike', 'personal', 'Sunscreen', 'toiletries', 1, 12),
    ('day_hike', 'personal', 'Whistle', 'safety_first_aid', 1, 13),
    -- Longer hike: 12 group, 13 personal.
    ('long_hike', 'group', 'Lightweight tent', 'shelter', 1, 1),
    ('long_hike', 'group', 'Backpacking stove', 'cooking', 1, 2),
    ('long_hike', 'group', 'Gas canister', 'cooking', 2, 3),
    ('long_hike', 'group', 'Cook pot', 'cooking', 1, 4),
    ('long_hike', 'group', 'Water filter', 'food_water', 1, 5),
    ('long_hike', 'group', 'First-aid kit', 'safety_first_aid', 1, 6),
    ('long_hike', 'group', 'Map and compass', 'navigation', 1, 7),
    ('long_hike', 'group', 'Satellite messenger', 'electronics', 1, 8),
    ('long_hike', 'group', 'Power bank', 'electronics', 1, 9),
    ('long_hike', 'group', 'Repair kit', 'tools', 1, 10),
    ('long_hike', 'group', 'Rope', 'tools', 1, 11),
    ('long_hike', 'group', 'Trowel', 'tools', 1, 12),
    ('long_hike', 'personal', 'Backpack', 'other', 1, 13),
    ('long_hike', 'personal', 'Sleeping bag', 'sleeping', 1, 14),
    ('long_hike', 'personal', 'Sleeping pad', 'sleeping', 1, 15),
    ('long_hike', 'personal', 'Headlamp', 'electronics', 1, 16),
    ('long_hike', 'personal', 'Rain jacket', 'clothing', 1, 17),
    ('long_hike', 'personal', 'Warm layer', 'clothing', 1, 18),
    ('long_hike', 'personal', 'Hiking boots', 'clothing', 1, 19),
    ('long_hike', 'personal', 'Hiking socks', 'clothing', 3, 20),
    ('long_hike', 'personal', 'Water bottle', 'food_water', 2, 21),
    ('long_hike', 'personal', 'Mug and spork', 'cooking', 1, 22),
    ('long_hike', 'personal', 'Toiletry kit', 'toiletries', 1, 23),
    ('long_hike', 'personal', 'Sunscreen', 'toiletries', 1, 24),
    ('long_hike', 'personal', 'Blister kit', 'safety_first_aid', 1, 25),
    -- International vacation: 5 group, 11 personal.
    ('international_vacation', 'group', 'Accommodation confirmations', 'documents', 1, 1),
    ('international_vacation', 'group', 'Car rental documents', 'documents', 1, 2),
    ('international_vacation', 'group', 'Guidebook or offline maps', 'navigation', 1, 3),
    ('international_vacation', 'group', 'Travel power strip', 'electronics', 1, 4),
    ('international_vacation', 'group', 'First-aid kit', 'safety_first_aid', 1, 5),
    ('international_vacation', 'personal', 'Passport', 'documents', 1, 6),
    ('international_vacation', 'personal', 'Travel insurance details', 'documents', 1, 7),
    ('international_vacation', 'personal', 'Cards and some cash', 'documents', 1, 8),
    ('international_vacation', 'personal', 'Phone charger', 'electronics', 1, 9),
    ('international_vacation', 'personal', 'Plug adapter', 'electronics', 1, 10),
    ('international_vacation', 'personal', 'Clothing set', 'clothing', 1, 11),
    ('international_vacation', 'personal', 'Walking shoes', 'clothing', 1, 12),
    ('international_vacation', 'personal', 'Sunglasses', 'clothing', 1, 13),
    ('international_vacation', 'personal', 'Day bag', 'other', 1, 14),
    ('international_vacation', 'personal', 'Toiletry kit', 'toiletries', 1, 15),
    ('international_vacation', 'personal', 'Medications', 'safety_first_aid', 1, 16),
    -- Beach day: 9 group, 8 personal.
    ('beach', 'group', 'Beach umbrella', 'shelter', 1, 1),
    ('beach', 'group', 'Beach mat', 'other', 2, 2),
    ('beach', 'group', 'Beach chair', 'other', 4, 3),
    ('beach', 'group', 'Cooler', 'food_water', 1, 4),
    ('beach', 'group', 'Water container', 'food_water', 1, 5),
    ('beach', 'group', 'Bluetooth speaker', 'electronics', 1, 6),
    ('beach', 'group', 'Beach games', 'other', 1, 7),
    ('beach', 'group', 'Trash bag roll', 'other', 1, 8),
    ('beach', 'group', 'First-aid kit', 'safety_first_aid', 1, 9),
    ('beach', 'personal', 'Swimsuit', 'clothing', 1, 10),
    ('beach', 'personal', 'Flip-flops', 'clothing', 1, 11),
    ('beach', 'personal', 'Sun hat', 'clothing', 1, 12),
    ('beach', 'personal', 'Sunglasses', 'clothing', 1, 13),
    ('beach', 'personal', 'Change of clothes', 'clothing', 1, 14),
    ('beach', 'personal', 'Beach towel', 'other', 1, 15),
    ('beach', 'personal', 'Sunscreen', 'toiletries', 1, 16),
    ('beach', 'personal', 'Water bottle', 'food_water', 1, 17)
  ) as v(slug, kind, name, category, quantity, position) on v.slug = t.slug;
