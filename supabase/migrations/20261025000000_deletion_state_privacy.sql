-- Callers outside a trip learn nothing about it from the deletion guards (M6
-- Checkpoint 1 review).
--
-- The guards on trip child tables (tasks; group_items, group_allocations and
-- personal_items) are BEFORE triggers, so they ran before RLS. An INSERT by a
-- non-member or a revoked session into a trip whose deletion had started raised
-- trip_deletion_in_progress, while any other trip, or a made-up id, raised the usual
-- RLS error: the difference told an outsider that the trip exists and is being deleted,
-- and the guard took a FOR KEY SHARE lock on someone else's trip for them.
--
-- Now an INSERT from a client role (authenticated, anon) whose caller is not a member
-- (session-aware) skips the guard entirely: no lookup of the trip, no lock, no error of
-- its own. RLS then refuses the row exactly as for any other trip, so nothing is
-- weakened: every insert policy on these tables already requires membership, and the
-- SECURITY DEFINER RPCs that insert (allocations, templates) check membership first.
-- Participants with a live session, and privileged code, are guarded as before and
-- still get trip_deletion_in_progress.
--
-- Only INSERT changes. An outsider's UPDATE or DELETE never reaches the trigger (RLS
-- filters the rows first), and the deletes and SET NULLs that cascade from leave_trip
-- run after the leaver's membership row is gone, so they must keep the full check.
-- No lock is added anywhere, so the lock order (D51) is unchanged.

-- Whether the current request is a client (not privileged code) whose caller is not a
-- member of the trip; revoked sessions count as non-members.
create function private.is_client_outside_trip(p_trip_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select coalesce(current_setting('role', true), 'none') in ('authenticated', 'anon')
     and not private.is_trip_member(p_trip_id)
$$;

revoke all on function private.is_client_outside_trip(uuid) from public;

-- Group equipment and personal items (M5, M6).
create or replace function private.guard_trip_child_deletion()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  child_trip uuid := coalesce(new.trip_id, old.trip_id);
  started timestamptz;
begin
  -- Outsiders: RLS refuses the row with its usual error; reveal and lock nothing.
  if tg_op = 'INSERT' and private.is_client_outside_trip(child_trip) then
    return new;
  end if;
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

-- Tasks (M4, D47).
create or replace function private.guard_task_trip_deletion()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  task_trip uuid := coalesce(new.trip_id, old.trip_id);
  started timestamptz;
begin
  -- Outsiders: RLS refuses the row with its usual error; reveal and lock nothing.
  if tg_op = 'INSERT' and private.is_client_outside_trip(task_trip) then
    return new;
  end if;
  select t.deletion_started_at into started
    from public.trips t
   where t.id = task_trip
     for key share;
  if started is not null then
    raise exception 'trip_deletion_in_progress' using errcode = '55000';
  end if;
  return coalesce(new, old);
end;
$$;
