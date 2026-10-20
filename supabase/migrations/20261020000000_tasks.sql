-- M4: shared trip tasks.
--
-- Every participant (Owner or Editor) can read, create, edit, complete and delete any
-- task of their trip; the policies check membership through private.is_trip_member(),
-- which identifies the caller with private.current_user_id() (session-aware, D26).
--
-- Assignees: the composite foreign key (trip_id, assignee_id) → trip_members makes it
-- impossible to assign a task to anyone who is not a participant of the same trip.
-- Removing a participant or leaving deletes the membership row, and the key's
-- ON DELETE SET NULL (assignee_id) unassigns their tasks in the same transaction (the
-- column list matters: plain SET NULL would also clear trip_id).
--
-- Concurrent edits (D46): clients update only the columns they changed. A single
-- UPDATE locks the row and, under READ COMMITTED, a concurrent UPDATE re-applies to the
-- newest row version, so edits to different fields are all kept and the same field
-- resolves to the last commit. version is still bumped on every real change.
--
-- Trip deletion (D34 pattern): every task write locks the trip row FOR KEY SHARE and is
-- refused once deletion has started; begin_trip_deletion takes FOR UPDATE on the same
-- row, so a write either commits before the mark or is refused afterwards.
--
-- Realtime (D41): tasks is never published. Every change bumps
-- trip_signals.tasks_version, and clients refetch the list through RLS.

create type public.task_status as enum ('todo', 'in_progress', 'completed');

create table public.tasks (
  id uuid primary key default gen_random_uuid(),
  trip_id uuid not null references public.trips (id) on delete cascade,
  title text not null
    constraint tasks_title_length
      check (char_length(title) between 1 and 200 and title = btrim(title) and title is nfc normalized),
  description text
    constraint tasks_description_length
      check (description is null or char_length(description) between 1 and 2000),
  assignee_id uuid,
  -- A calendar day in the trip's time zone; there are no due times (M4 exclusions).
  due_date date
    constraint tasks_due_date_iso_range
      check (due_date is null or due_date between date '0001-01-01' and date '9999-12-31'),
  status public.task_status not null default 'todo',
  -- Managed by private.set_task_completed_at(); clients cannot write it.
  completed_at timestamptz,
  -- Audit only (not shown); cleared if the account is ever deleted.
  created_by uuid default private.current_user_id() references auth.users (id) on delete set null,
  version integer not null default 1,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint tasks_completed_at_matches_status
    check ((status = 'completed') = (completed_at is not null)),
  constraint tasks_assignee_is_participant
    foreign key (trip_id, assignee_id) references public.trip_members (trip_id, user_id)
    on delete set null (assignee_id)
);

comment on table public.tasks is
  'Shared trip tasks. Members read and write every task; the assignee must be a participant. Never published to Realtime (D41).';

-- Serves the assignee foreign key (unassigning on removal) and every per-trip list read.
create index tasks_trip_assignee on public.tasks (trip_id, assignee_id);

alter table public.tasks enable row level security;

-- Grants and policies -----------------------------------------------------------

grant select, delete on public.tasks to authenticated;
grant insert (trip_id, title, description, assignee_id, due_date, status) on public.tasks to authenticated;
grant update (title, description, assignee_id, due_date, status) on public.tasks to authenticated;
-- Test fixtures and future server-only admin code. created_by's default calls
-- current_user_id(), which returns null for service_role (it has no session).
grant select, insert, update, delete on public.tasks to service_role;
grant execute on function private.current_user_id() to service_role;

create policy "Members can read their trips' tasks"
  on public.tasks for select
  to authenticated
  using (private.is_trip_member(trip_id));

create policy "Members can add tasks to their trips"
  on public.tasks for insert
  to authenticated
  with check (private.is_trip_member(trip_id));

create policy "Members can edit their trips' tasks"
  on public.tasks for update
  to authenticated
  using (private.is_trip_member(trip_id))
  with check (private.is_trip_member(trip_id));

create policy "Members can delete their trips' tasks"
  on public.tasks for delete
  to authenticated
  using (private.is_trip_member(trip_id));

-- Row guards ---------------------------------------------------------------------
-- BEFORE triggers run in name order: deletion guard, row guard, completion time.

-- Refuses task writes once the trip's permanent deletion has started (D34 pattern).
-- FOR KEY SHARE on the trip row is held until the write commits and conflicts with
-- begin_trip_deletion's FOR UPDATE. When the trip row is no longer visible, the change
-- is delete_trip's own cascade (tasks deleted, or unassigned through trip_members),
-- which must go ahead.
create function private.guard_task_trip_deletion()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  task_trip uuid := coalesce(new.trip_id, old.trip_id);
  started timestamptz;
begin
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

-- completed_at follows the status: set when a task becomes completed, kept while it
-- stays completed, cleared when it is reopened.
create function private.set_task_completed_at()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if new.status = 'completed' then
    if tg_op = 'INSERT' or old.status is distinct from 'completed' then
      new.completed_at := now();
    else
      new.completed_at := old.completed_at;
    end if;
  else
    new.completed_at := null;
  end if;
  return new;
end;
$$;

revoke all on function private.guard_task_trip_deletion() from public;
revoke all on function private.set_task_completed_at() from public;

create trigger tasks_guard_deletion
  before insert or update or delete on public.tasks
  for each row execute function private.guard_task_trip_deletion();

create trigger tasks_guard_row_update
  before update on public.tasks
  for each row execute function private.guard_row_update('id,trip_id,created_by,created_at', 'completed_at');

create trigger tasks_set_completed_at
  before insert or update on public.tasks
  for each row execute function private.set_task_completed_at();

-- Change signals ------------------------------------------------------------------

alter table public.trip_signals add column tasks_version bigint not null default 1;

create trigger tasks_bump_signal
  after insert or update or delete on public.tasks
  for each row execute function private.bump_trip_signal('trip_id', 'tasks_version');
