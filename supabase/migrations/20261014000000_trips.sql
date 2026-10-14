-- M2: trips, membership, cover images and permanent deletion.
--
-- Ownership lives only in trip_members.role (exactly one 'owner' per trip);
-- trips.created_by is kept for auditing. Clients never write trip_members and
-- never insert or delete trips directly: create_trip, begin_trip_deletion and
-- delete_trip are the only entry points, and each checks the caller through
-- private.current_user_id().

create type public.trip_role as enum ('owner', 'editor');
create type public.trip_type as enum ('camping', 'hiking', 'vacation', 'road_trip', 'custom');

create table public.trips (
  id uuid primary key default gen_random_uuid(),
  name text not null
    constraint trips_name_length
      check (char_length(name) between 1 and 100 and name = btrim(name) and name is nfc normalized),
  description text
    constraint trips_description_length
      check (description is null or char_length(description) between 1 and 2000),
  destination_text text
    constraint trips_destination_length
      check (destination_text is null
             or (char_length(destination_text) between 1 and 200 and destination_text = btrim(destination_text))),
  start_date date not null,
  end_date date not null,
  -- Trips may be any length (D14). The only range rule is the one the date format
  -- itself needs: ISO 8601 dates with a four-digit year, as used by the API,
  -- <input type="date"> and src/domain/calendar-date.ts (D33).
  timezone text not null
    constraint trips_timezone_length check (char_length(timezone) between 1 and 64),
  trip_type public.trip_type,
  custom_type_label text,
  -- Storage prefix of the current cover: "<trip id>/<upload id>"; the files are
  -- "<prefix>-cover.webp" and "<prefix>-thumb.webp" in the trip-covers bucket.
  cover_path text
    constraint trips_cover_path
      check (cover_path is null
             or cover_path ~ ('^' || id::text || '/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$')),
  created_by uuid references auth.users (id) on delete set null,
  -- Set once by begin_trip_deletion; from then on no cover file can be added.
  deletion_started_at timestamptz,
  version integer not null default 1,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint trips_dates_order check (end_date >= start_date),
  constraint trips_dates_iso_range
    check (start_date >= date '0001-01-01' and end_date <= date '9999-12-31'),
  constraint trips_custom_type_label
    check (
      (trip_type = 'custom'
        and custom_type_label is not null
        and char_length(custom_type_label) between 1 and 40
        and custom_type_label = btrim(custom_type_label))
      or (trip_type is distinct from 'custom' and custom_type_label is null)
    )
);

comment on table public.trips is
  'A trip. Visible to its members; details editable by the Owner; deleted only through begin_trip_deletion + delete_trip.';

create table public.trip_members (
  trip_id uuid not null references public.trips (id) on delete cascade,
  user_id uuid not null references public.profiles (id) on delete cascade,
  role public.trip_role not null default 'editor',
  joined_at timestamptz not null default now(),
  primary key (trip_id, user_id)
);

comment on table public.trip_members is
  'Who belongs to a trip. Written only by SECURITY DEFINER functions (create_trip now, invitations in M3).';

-- Exactly one Owner per trip.
create unique index trip_members_one_owner on public.trip_members (trip_id) where role = 'owner';
create index trip_members_user_id on public.trip_members (user_id);

alter table public.trips enable row level security;
alter table public.trip_members enable row level security;

-- Row guards ---------------------------------------------------------------------

-- Shared by every table that has version/updated_at columns.
--   tg_argv[0]: comma-separated columns that can never change (an ON DELETE SET NULL
--               foreign key may still clear them).
--   tg_argv[1]: optional comma-separated columns whose changes do not count as an
--               edit (they don't bump version, so they cause no edit conflicts).
create function private.guard_row_update()
returns trigger
language plpgsql
set search_path = ''
as $$
declare
  old_row jsonb := to_jsonb(old);
  new_row jsonb := to_jsonb(new);
  bookkeeping text[] := array['version', 'updated_at']
    || case when tg_nargs > 1 then string_to_array(tg_argv[1], ',') else '{}'::text[] end;
  col text;
begin
  foreach col in array string_to_array(tg_argv[0], ',') loop
    if new_row -> col is distinct from old_row -> col and new_row -> col <> 'null'::jsonb then
      raise exception '%.% cannot be changed', tg_table_name, col using errcode = '42501';
    end if;
  end loop;

  if (new_row - bookkeeping) is distinct from (old_row - bookkeeping) then
    new.version := old.version + 1;
  else
    new.version := old.version;
  end if;
  new.updated_at := now();
  return new;
end;
$$;

create trigger trips_guard_row_update
  before update on public.trips
  for each row execute function private.guard_row_update('id,created_by', 'cover_path,deletion_started_at');

-- The timezone must be one Postgres knows (a CHECK constraint cannot query a view).
create function private.validate_trip_timezone()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if not exists (select 1 from pg_catalog.pg_timezone_names where name = new.timezone) then
    raise exception 'trips_timezone_valid' using errcode = '23514';
  end if;
  return new;
end;
$$;

create trigger trips_validate_timezone
  before insert or update of timezone on public.trips
  for each row execute function private.validate_trip_timezone();

-- Once deletion has started it cannot be undone, and no new cover can be attached.
create function private.guard_trip_deletion()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if old.deletion_started_at is not null then
    if new.deletion_started_at is distinct from old.deletion_started_at
       or (new.cover_path is not null and new.cover_path is distinct from old.cover_path) then
      raise exception 'trip_deletion_in_progress' using errcode = '55000';
    end if;
  end if;
  return new;
end;
$$;

create trigger trips_guard_deletion
  before update on public.trips
  for each row execute function private.guard_trip_deletion();

-- Membership helpers (SECURITY DEFINER so the trip_members policy can use them
-- without recursing into itself; both identify the caller with current_user_id()).

create function private.trip_role(p_trip_id uuid)
returns public.trip_role
language sql
stable
security definer
set search_path = ''
as $$
  select m.role
    from public.trip_members m
   where m.trip_id = p_trip_id
     and m.user_id = private.current_user_id()
$$;

create function private.is_trip_member(p_trip_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select private.trip_role(p_trip_id) is not null
$$;

comment on function private.trip_role(uuid) is
  'The caller''s role in the trip, or null (non-member or revoked session). Use in policies and RPCs.';

-- Trip id from a trip-covers object name ("<trip id>/…"), or null. Validates before
-- casting, so a malformed name can never raise an error inside a policy.
create function private.trip_id_from_cover_path(p_name text)
returns uuid
language sql
immutable
set search_path = ''
as $$
  select case
    when p_name ~ '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/'
      then split_part(p_name, '/', 1)::uuid
  end
$$;

-- Whether the caller may upload this object: the Owner, a well-formed name
-- ("<trip id>/<upload id>-cover.webp" or "-thumb.webp"), and no deletion under way.
create function private.can_write_trip_cover(p_name text)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select p_name ~ '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}-(cover|thumb)\.webp$'
     and private.trip_role(private.trip_id_from_cover_path(p_name)) = 'owner'
     and exists (
       select 1 from public.trips t
        where t.id = private.trip_id_from_cover_path(p_name)
          and t.deletion_started_at is null
     )
$$;

revoke all on function private.trip_role(uuid) from public;
revoke all on function private.is_trip_member(uuid) from public;
revoke all on function private.trip_id_from_cover_path(text) from public;
revoke all on function private.can_write_trip_cover(text) from public;
grant execute on function private.trip_role(uuid) to authenticated;
grant execute on function private.is_trip_member(uuid) to authenticated;
grant execute on function private.trip_id_from_cover_path(text) to authenticated;
grant execute on function private.can_write_trip_cover(text) to authenticated;

-- Grants and policies -----------------------------------------------------------

grant select on public.trips to authenticated;
grant update (name, description, destination_text, start_date, end_date, timezone,
              trip_type, custom_type_label, cover_path)
  on public.trips to authenticated;
grant select on public.trip_members to authenticated;
-- Test fixtures and future server-only admin code.
grant select, insert, update, delete on public.trips to service_role;
grant select, insert, update, delete on public.trip_members to service_role;

create policy "Members can read their trips"
  on public.trips for select
  to authenticated
  using (private.is_trip_member(id));

create policy "Owners can edit trip details"
  on public.trips for update
  to authenticated
  using (private.trip_role(id) = 'owner')
  with check (private.trip_role(id) = 'owner');

create policy "Members can see who belongs to their trips"
  on public.trip_members for select
  to authenticated
  using (private.is_trip_member(trip_id));

-- Dashboard: my trips with my role and the participant count, in one query.
-- security_invoker: the caller's RLS applies to both tables.
create view public.my_trips
with (security_invoker = true)
as
select
  t.id,
  t.name,
  t.description,
  t.destination_text,
  t.start_date,
  t.end_date,
  t.timezone,
  t.trip_type,
  t.custom_type_label,
  t.cover_path,
  t.deletion_started_at,
  t.version,
  t.created_at,
  me.role as my_role,
  (select count(*) from public.trip_members p where p.trip_id = t.id)::integer as participant_count
from public.trips t
join public.trip_members me
  on me.trip_id = t.id
 and me.user_id = (select private.current_user_id());

grant select on public.my_trips to authenticated, service_role;

-- RPCs -----------------------------------------------------------------------------

-- Creates a trip and makes the caller its Owner, atomically.
create function public.create_trip(
  p_name text,
  p_start_date date,
  p_end_date date,
  p_timezone text,
  p_description text default null,
  p_destination_text text default null,
  p_trip_type public.trip_type default null,
  p_custom_type_label text default null
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  me uuid := private.current_user_id();
  new_id uuid;
begin
  if me is null then
    raise exception 'not authenticated' using errcode = '42501';
  end if;

  insert into public.trips (name, description, destination_text, start_date, end_date,
                            timezone, trip_type, custom_type_label, created_by)
  values (p_name, p_description, p_destination_text, p_start_date, p_end_date,
          p_timezone, p_trip_type, p_custom_type_label, me)
  returning id into new_id;

  insert into public.trip_members (trip_id, user_id, role)
  values (new_id, me, 'owner');

  return new_id;
end;
$$;

-- Locks the trip for the caller (who must be its Owner) and checks the typed name
-- (trimmed, NFC, case-sensitive). Errors: trip_not_found (also for non-members),
-- not_owner, confirmation_mismatch.
create function private.lock_trip_for_deletion(p_trip_id uuid, p_confirm_name text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  trip_name text;
begin
  if private.current_user_id() is null then
    raise exception 'not authenticated' using errcode = '42501';
  end if;
  -- Non-members learn nothing (and cannot take locks on other people's trips).
  if not private.is_trip_member(p_trip_id) then
    raise exception 'trip_not_found' using errcode = 'P0002';
  end if;

  -- FOR UPDATE conflicts with the FOR KEY SHARE lock that every cover upload takes
  -- (see private.guard_trip_cover_object), which serializes uploads and deletion.
  select t.name into trip_name from public.trips t where t.id = p_trip_id for update;
  if not found then
    raise exception 'trip_not_found' using errcode = 'P0002';
  end if;
  if private.trip_role(p_trip_id) is distinct from 'owner' then
    raise exception 'not_owner' using errcode = '42501';
  end if;
  if normalize(btrim(coalesce(p_confirm_name, '')), nfc) <> trip_name then
    raise exception 'confirmation_mismatch' using errcode = '22023';
  end if;
end;
$$;

-- Step 1 of permanent deletion (D10, D22, D34). Marks the trip; from the moment this
-- commits, no cover file can be added. Idempotent.
create function public.begin_trip_deletion(p_trip_id uuid, p_confirm_name text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  perform private.lock_trip_for_deletion(p_trip_id, p_confirm_name);
  update public.trips
     set deletion_started_at = coalesce(deletion_started_at, now())
   where id = p_trip_id;
end;
$$;

-- Step 3 (after the app removed the files through the Storage API): deletes the trip
-- and, through ON DELETE CASCADE, everything that belongs to it, in one transaction.
-- Extra errors: deletion_not_started, files_remaining (the caller sweeps again).
create function public.delete_trip(p_trip_id uuid, p_confirm_name text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  perform private.lock_trip_for_deletion(p_trip_id, p_confirm_name);

  if (select t.deletion_started_at from public.trips t where t.id = p_trip_id) is null then
    raise exception 'deletion_not_started' using errcode = '55000';
  end if;
  if exists (
    select 1 from storage.objects o
     where o.bucket_id = 'trip-covers'
       and private.trip_id_from_cover_path(o.name) = p_trip_id
  ) then
    raise exception 'files_remaining' using errcode = '55000';
  end if;

  delete from public.trips where id = p_trip_id;
end;
$$;

revoke all on function private.lock_trip_for_deletion(uuid, text) from public;
revoke all on function public.create_trip(text, date, date, text, text, text, public.trip_type, text) from public, anon;
revoke all on function public.begin_trip_deletion(uuid, text) from public, anon;
revoke all on function public.delete_trip(uuid, text) from public, anon;
grant execute on function public.create_trip(text, date, date, text, text, text, public.trip_type, text) to authenticated;
grant execute on function public.begin_trip_deletion(uuid, text) to authenticated;
grant execute on function public.delete_trip(uuid, text) to authenticated;

-- Cover storage --------------------------------------------------------------------

-- Private bucket; files are served through short-lived signed URLs. No SVG.
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('trip-covers', 'trip-covers', false, 5 * 1024 * 1024,
        array['image/jpeg', 'image/png', 'image/webp']);

create policy "Members can read their trips' covers"
  on storage.objects for select
  to authenticated
  using (bucket_id = 'trip-covers'
         and private.is_trip_member(private.trip_id_from_cover_path(name)));

create policy "Owners can upload covers"
  on storage.objects for insert
  to authenticated
  with check (bucket_id = 'trip-covers' and private.can_write_trip_cover(name));

create policy "Owners can delete covers"
  on storage.objects for delete
  to authenticated
  using (bucket_id = 'trip-covers'
         and private.trip_role(private.trip_id_from_cover_path(name)) = 'owner');

-- Database-enforced guard for every cover row, whoever writes it. The Storage API
-- checks RLS in a separate, rolled-back transaction before it receives the file, and
-- then inserts the row as an admin role; policies alone would therefore leave a race
-- for as long as the upload takes. This trigger runs inside the inserting transaction:
-- it takes FOR KEY SHARE on the trip row (held until that file row commits) and
-- refuses the row if the trip is gone or its deletion has started. Because
-- begin_trip_deletion takes FOR UPDATE on the same row, an upload either commits
-- before deletion starts (and is then removed by the sweep) or is refused.
create function private.guard_trip_cover_object()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  perform 1
     from public.trips t
    where t.id = private.trip_id_from_cover_path(new.name)
      and t.deletion_started_at is null
      for key share;
  if not found then
    raise exception 'trip_not_accepting_files' using errcode = '42501';
  end if;
  return new;
end;
$$;

revoke all on function private.guard_trip_cover_object() from public;

create trigger trip_covers_guard
  before insert or update of bucket_id, name on storage.objects
  for each row
  when (new.bucket_id = 'trip-covers')
  execute function private.guard_trip_cover_object();
