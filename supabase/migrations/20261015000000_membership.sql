-- M3: membership, invitation links and realtime change signals.
--
-- Membership still changes only through SECURITY DEFINER RPCs (create_invite,
-- revoke_invite, accept_invite, remove_member, leave_trip, transfer_ownership), each
-- of which identifies the caller with private.current_user_id().
--
-- Lock order (every membership RPC): the trip row first (FOR NO KEY UPDATE), then
-- invites and memberships. This serializes membership changes per trip, conflicts
-- with begin_trip_deletion's FOR UPDATE, and lets each RPC re-check the caller's
-- role after the lock, so a stale request (for example from an Owner who just
-- transferred ownership) is refused. accept_invite first takes a per-account
-- advisory lock so its failed-attempt limit cannot be raced.
--
-- Realtime: Supabase delivers DELETE events to every subscriber of a published
-- table without checking RLS (the old row's primary key is included), and a
-- publication's insert/update/delete setting applies to all of its tables. So
-- trip_members is never published. Instead, every change to a trip or its
-- membership bumps a per-area counter in the trip's trip_signals row, whose UPDATE
-- events are checked against RLS per subscriber; clients refetch only the area whose
-- counter changed, through RLS (D31, D41). The primary key of trip_signals is a
-- random id, so its DELETE events reveal nothing. A removed member is told on their
-- own private channel "user:<id>" (signal only).

-- Change signals -------------------------------------------------------------------

create table public.trip_signals (
  -- A random id, unrelated to the trip: DELETE events (sent to every subscriber)
  -- carry only this.
  id uuid primary key default gen_random_uuid(),
  trip_id uuid not null unique references public.trips (id) on delete cascade,
  -- One counter per area, so clients refetch only what changed. Later milestones
  -- add their own (tasks_version, …). Counters only: never trip content.
  details_version bigint not null default 1,
  members_version bigint not null default 1,
  changed_at timestamptz not null default now()
);

comment on table public.trip_signals is
  'One row per trip with a change counter per area. Published to Realtime as a change signal; data is refetched through RLS (D41).';

alter table public.trip_signals enable row level security;

grant select on public.trip_signals to authenticated;
grant select, insert, update, delete on public.trip_signals to service_role;

create policy "Members can see their trips' change signals"
  on public.trip_signals for select
  to authenticated
  using (private.is_trip_member(trip_id));

insert into public.trip_signals (trip_id) select id from public.trips;

create function private.create_trip_signal()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  insert into public.trip_signals (trip_id) values (new.id);
  return null;
end;
$$;

-- tg_argv[0]: the column that holds the trip id; tg_argv[1]: the counter to bump.
create function private.bump_trip_signal()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  execute format('update public.trip_signals set %I = %I + 1, changed_at = now() where trip_id = $1',
                 tg_argv[1], tg_argv[1])
    using (to_jsonb(coalesce(new, old)) ->> tg_argv[0])::uuid;
  return null;
end;
$$;

revoke all on function private.create_trip_signal() from public;
revoke all on function private.bump_trip_signal() from public;

create trigger trips_create_signal
  after insert on public.trips
  for each row execute function private.create_trip_signal();

create trigger trips_bump_signal
  after update on public.trips
  for each row execute function private.bump_trip_signal('id', 'details_version');

create trigger trip_members_bump_signal
  after insert or update or delete on public.trip_members
  for each row execute function private.bump_trip_signal('trip_id', 'members_version');

alter publication supabase_realtime add table public.trip_signals;

-- Realtime channel per open trip: "trip:<trip id>", joinable by members only.
create function private.trip_id_from_topic(p_topic text)
returns uuid
language sql
immutable
set search_path = ''
as $$
  select case
    when p_topic ~ '^trip:[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$'
      then substr(p_topic, 6)::uuid
  end
$$;

revoke all on function private.trip_id_from_topic(text) from public;
grant execute on function private.trip_id_from_topic(text) to authenticated;

create policy "Members can join their trips' channels"
  on realtime.messages for select
  to authenticated
  using (private.is_trip_member(private.trip_id_from_topic((select realtime.topic()))));

-- Invitation links ---------------------------------------------------------------

create table public.trip_invites (
  id uuid primary key default gen_random_uuid(),
  trip_id uuid not null references public.trips (id) on delete cascade,
  -- sha256 of the 256-bit token. The token itself is returned once and never stored.
  token_hash bytea not null unique
    constraint trip_invites_token_hash_length check (octet_length(token_hash) = 32),
  created_by uuid references public.profiles (id) on delete set null,
  created_at timestamptz not null default now(),
  expires_at timestamptz not null default now() + interval '14 days',
  revoked_at timestamptz,
  use_count integer not null default 0 constraint trip_invites_use_count check (use_count >= 0),
  last_used_at timestamptz,
  version integer not null default 1,
  updated_at timestamptz not null default now(),
  constraint trip_invites_expiry
    check (expires_at > created_at and expires_at <= created_at + interval '14 days')
);

comment on table public.trip_invites is
  'Multi-use invitation links (D9). Read by the trip Owner; written only by create_invite, revoke_invite and accept_invite.';

create index trip_invites_trip_id on public.trip_invites (trip_id);

alter table public.trip_invites enable row level security;

create trigger trip_invites_guard_row_update
  before update on public.trip_invites
  for each row execute function private.guard_row_update(
    'id,trip_id,token_hash,created_by,created_at,expires_at',
    'use_count,last_used_at');

-- The Owner sees the links (never the hash); nobody writes them directly.
grant select (id, trip_id, created_by, created_at, expires_at, revoked_at, use_count, last_used_at)
  on public.trip_invites to authenticated;
grant select, insert, update, delete on public.trip_invites to service_role;

create policy "Owners can see their trips' invite links"
  on public.trip_invites for select
  to authenticated
  using (private.trip_role(trip_id) = 'owner');

-- Failed accept attempts, for the per-account limit (5 per 15 minutes).
create table private.invite_accept_failures (
  id bigint generated always as identity primary key,
  user_id uuid not null references auth.users (id) on delete cascade,
  failed_at timestamptz not null default now()
);

create index invite_accept_failures_user_time
  on private.invite_accept_failures (user_id, failed_at desc);

alter table private.invite_accept_failures enable row level security;

-- Profiles and avatars of co-participants ----------------------------------------

-- Whether the caller and p_user_id belong to at least one common trip.
create function private.shares_trip_with(p_user_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1
      from public.trip_members mine
      join public.trip_members theirs on theirs.trip_id = mine.trip_id
     where mine.user_id = private.current_user_id()
       and theirs.user_id = p_user_id
  )
$$;

-- Whether the caller may read this avatar file: it is the current avatar of someone
-- they share a trip with (old files in that person's folder stay private).
create function private.can_read_shared_avatar(p_name text)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.profiles p
     where p.avatar_path = p_name
       and private.shares_trip_with(p.id)
  )
$$;

revoke all on function private.shares_trip_with(uuid) from public;
revoke all on function private.can_read_shared_avatar(text) from public;
grant execute on function private.shares_trip_with(uuid) to authenticated;
grant execute on function private.can_read_shared_avatar(text) to authenticated;

create policy "Co-participants can read each other's avatars"
  on storage.objects for select
  to authenticated
  using (bucket_id = 'avatars' and private.can_read_shared_avatar(name));

-- The participant list. Names and photos for every member; email addresses only for
-- the Owner. Empty for non-members and revoked sessions. Profiles get no broader
-- policy, so co-participants never see each other's other profile fields.
create function public.trip_participants(p_trip_id uuid)
returns table (
  user_id uuid,
  role public.trip_role,
  joined_at timestamptz,
  display_name text,
  avatar_path text,
  email text
)
language sql
stable
security definer
set search_path = ''
as $$
  with me as (select private.trip_role(p_trip_id) as role)
  select m.user_id, m.role, m.joined_at, p.display_name, p.avatar_path,
         case when me.role = 'owner' then u.email::text end
    from me
    join public.trip_members m on m.trip_id = p_trip_id
    join public.profiles p on p.id = m.user_id
    join auth.users u on u.id = m.user_id
   where me.role is not null
   order by m.role = 'owner' desc, m.joined_at, m.user_id
$$;

-- Membership RPCs ------------------------------------------------------------------

-- Locks the trip for a membership change by the caller and returns the caller's role
-- as of after the lock. Errors: trip_not_found (also for non-members),
-- trip_deletion_in_progress.
create function private.lock_trip_for_membership(p_trip_id uuid)
returns public.trip_role
language plpgsql
security definer
set search_path = ''
as $$
declare
  deleting timestamptz;
  my_role public.trip_role;
begin
  if private.current_user_id() is null then
    raise exception 'not authenticated' using errcode = '42501';
  end if;
  -- Non-members learn nothing and cannot take locks on other people's trips.
  if not private.is_trip_member(p_trip_id) then
    raise exception 'trip_not_found' using errcode = 'P0002';
  end if;

  select t.deletion_started_at into deleting
    from public.trips t where t.id = p_trip_id
     for no key update;
  if not found then
    raise exception 'trip_not_found' using errcode = 'P0002';
  end if;
  if deleting is not null then
    raise exception 'trip_deletion_in_progress' using errcode = '55000';
  end if;

  -- Re-read after the lock: a membership change committed while we waited counts.
  my_role := private.trip_role(p_trip_id);
  if my_role is null then
    raise exception 'trip_not_found' using errcode = 'P0002';
  end if;
  return my_role;
end;
$$;

-- Tells a user's open views that they no longer belong to a trip. A signal only:
-- the client then refetches, and RLS (not this message) is what removes access.
create function private.notify_membership_ended(p_user_id uuid, p_trip_id uuid)
returns void
language sql
security definer
set search_path = ''
as $$
  select realtime.send(jsonb_build_object('trip_id', p_trip_id), 'membership_ended',
                       'user:' || p_user_id::text, true)
$$;

revoke all on function private.lock_trip_for_membership(uuid) from public;
revoke all on function private.notify_membership_ended(uuid, uuid) from public;

-- Creates an invitation link (Owner only). Returns the token once; only its hash is
-- stored. At most 20 unexpired, unrevoked links per trip. Errors: trip_not_found,
-- trip_deletion_in_progress, not_owner, invite_limit_reached.
create function public.create_invite(p_trip_id uuid)
returns table (invite_id uuid, token text, expires_at timestamptz)
language plpgsql
security definer
set search_path = ''
as $$
declare
  me uuid := private.current_user_id();
  raw bytea;
  new_invite public.trip_invites%rowtype;
begin
  if private.lock_trip_for_membership(p_trip_id) <> 'owner' then
    raise exception 'not_owner' using errcode = '42501';
  end if;

  -- Exact under concurrency: the trip row lock serializes link creation per trip.
  if (select count(*) from public.trip_invites i
       where i.trip_id = p_trip_id and i.revoked_at is null and i.expires_at > now()) >= 20 then
    raise exception 'invite_limit_reached' using errcode = '54000';
  end if;

  -- Housekeeping: links that ended more than 30 days ago are no longer listed.
  delete from public.trip_invites i
   where i.trip_id = p_trip_id
     and least(coalesce(i.revoked_at, 'infinity'), i.expires_at) < now() - interval '30 days';

  raw := extensions.gen_random_bytes(32);
  insert into public.trip_invites (trip_id, token_hash, created_by)
  values (p_trip_id, extensions.digest(raw, 'sha256'), me)
  returning * into new_invite;

  return query
  select new_invite.id,
         -- base64url without padding: 43 characters.
         translate(rtrim(encode(raw, 'base64'), '='), '+/', '-_'),
         new_invite.expires_at;
end;
$$;

-- Revokes a link (Owner only); idempotent. Errors: invite_not_found (also for links
-- of trips the caller does not belong to), trip_deletion_in_progress, not_owner.
create function public.revoke_invite(p_invite_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  invite_trip uuid;
begin
  if private.current_user_id() is null then
    raise exception 'not authenticated' using errcode = '42501';
  end if;
  select i.trip_id into invite_trip from public.trip_invites i where i.id = p_invite_id;
  if invite_trip is null or not private.is_trip_member(invite_trip) then
    raise exception 'invite_not_found' using errcode = 'P0002';
  end if;
  if private.lock_trip_for_membership(invite_trip) <> 'owner' then
    raise exception 'not_owner' using errcode = '42501';
  end if;

  update public.trip_invites
     set revoked_at = coalesce(revoked_at, now())
   where id = p_invite_id;
end;
$$;

-- Joins a trip through an invitation link, always as an Editor. Returns a status
-- instead of raising, so that failed attempts are recorded:
--   joined          the caller is now an Editor (trip_id set)
--   already_member  nothing changed (trip_id set; the use count is not increased)
--   invalid         unknown, malformed, expired or revoked link, or the trip is being
--                   deleted: one answer for every case, so nothing is revealed
--   trip_full       the trip has 50 participants
--   rate_limited    5 failed attempts in the last 15 minutes; refused before the
--                   link is even looked at
-- A revoked session raises 'not authenticated' (42501).
create function public.accept_invite(p_token text)
returns table (status text, trip_id uuid)
language plpgsql
security definer
set search_path = ''
as $$
declare
  me uuid := private.current_user_id();
  raw bytea;
  invite public.trip_invites%rowtype;
  inserted boolean;
begin
  if me is null then
    raise exception 'not authenticated' using errcode = '42501';
  end if;

  -- One attempt at a time per account, so parallel attempts cannot exceed the limit.
  perform pg_advisory_xact_lock(hashtextextended('accept_invite:' || me::text, 0));

  if (select count(*) from private.invite_accept_failures f
       where f.user_id = me and f.failed_at > now() - interval '15 minutes') >= 5 then
    return query select 'rate_limited'::text, null::uuid;
    return;
  end if;

  if p_token ~ '^[A-Za-z0-9_-]{43}$' then
    begin
      raw := decode(translate(p_token, '-_', '+/') || '=', 'base64');
    exception when others then
      raw := null;
    end;
  end if;

  if raw is not null then
    select i.* into invite
      from public.trip_invites i
     where i.token_hash = extensions.digest(raw, 'sha256');
  end if;

  if invite.id is not null then
    -- Lock order: the trip first (refusing trips whose deletion has started), then
    -- the link (serializing with revoke_invite), then re-check the link.
    perform 1 from public.trips t
      where t.id = invite.trip_id and t.deletion_started_at is null
        for no key update;
    if found then
      select i.* into invite from public.trip_invites i where i.id = invite.id for update;
      if invite.revoked_at is not null or invite.expires_at <= now() then
        invite.id := null;
      end if;
    else
      invite.id := null;
    end if;
  end if;

  if invite.id is null then
    insert into private.invite_accept_failures (user_id) values (me);
    delete from private.invite_accept_failures f
     where f.user_id = me and f.failed_at < now() - interval '1 day';
    return query select 'invalid'::text, null::uuid;
    return;
  end if;

  if exists (select 1 from public.trip_members m
              where m.trip_id = invite.trip_id and m.user_id = me) then
    return query select 'already_member'::text, invite.trip_id;
    return;
  end if;

  -- Exact under concurrency: every join holds the trip row lock.
  if (select count(*) from public.trip_members m where m.trip_id = invite.trip_id) >= 50 then
    return query select 'trip_full'::text, null::uuid;
    return;
  end if;

  insert into public.trip_members (trip_id, user_id, role)
  values (invite.trip_id, me, 'editor')
  on conflict do nothing
  returning true into inserted;

  if inserted then
    update public.trip_invites
       set use_count = use_count + 1, last_used_at = now()
     where id = invite.id;
    return query select 'joined'::text, invite.trip_id;
  else
    return query select 'already_member'::text, invite.trip_id;
  end if;
end;
$$;

-- Removes an Editor (Owner only). Access ends with this transaction; data that
-- references the membership is removed or unassigned by its foreign keys.
-- Errors: trip_not_found, trip_deletion_in_progress, not_owner, cannot_remove_self,
-- member_not_found.
create function public.remove_member(p_trip_id uuid, p_user_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if private.lock_trip_for_membership(p_trip_id) <> 'owner' then
    raise exception 'not_owner' using errcode = '42501';
  end if;
  if p_user_id = private.current_user_id() then
    raise exception 'cannot_remove_self' using errcode = '22023';
  end if;

  delete from public.trip_members m
   where m.trip_id = p_trip_id and m.user_id = p_user_id and m.role = 'editor';
  if not found then
    raise exception 'member_not_found' using errcode = 'P0002';
  end if;

  perform private.notify_membership_ended(p_user_id, p_trip_id);
end;
$$;

-- Leaves a trip (Editors only; the Owner must transfer ownership first).
-- Errors: trip_not_found, trip_deletion_in_progress, owner_must_transfer.
create function public.leave_trip(p_trip_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  me uuid := private.current_user_id();
begin
  if private.lock_trip_for_membership(p_trip_id) = 'owner' then
    raise exception 'owner_must_transfer' using errcode = '55000';
  end if;

  delete from public.trip_members m where m.trip_id = p_trip_id and m.user_id = me;
  -- The leaver's other open tabs and devices.
  perform private.notify_membership_ended(me, p_trip_id);
end;
$$;

-- Makes an Editor the Owner and the current Owner an Editor, atomically (D6, D32).
-- The one-Owner index is not deferrable, so the Owner is demoted first; if the
-- promotion fails, the whole transaction (the demotion included) rolls back.
-- Errors: trip_not_found, trip_deletion_in_progress, not_owner, member_not_found.
create function public.transfer_ownership(p_trip_id uuid, p_new_owner_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  me uuid := private.current_user_id();
begin
  if private.lock_trip_for_membership(p_trip_id) <> 'owner' then
    raise exception 'not_owner' using errcode = '42501';
  end if;
  if p_new_owner_id = me then
    raise exception 'member_not_found' using errcode = 'P0002';
  end if;

  update public.trip_members m set role = 'editor'
   where m.trip_id = p_trip_id and m.user_id = me;

  update public.trip_members m set role = 'owner'
   where m.trip_id = p_trip_id and m.user_id = p_new_owner_id and m.role = 'editor';
  if not found then
    raise exception 'member_not_found' using errcode = 'P0002';
  end if;
end;
$$;

revoke all on function public.trip_participants(uuid) from public, anon;
revoke all on function public.create_invite(uuid) from public, anon;
revoke all on function public.revoke_invite(uuid) from public, anon;
revoke all on function public.accept_invite(text) from public, anon;
revoke all on function public.remove_member(uuid, uuid) from public, anon;
revoke all on function public.leave_trip(uuid) from public, anon;
revoke all on function public.transfer_ownership(uuid, uuid) from public, anon;
grant execute on function public.trip_participants(uuid) to authenticated;
grant execute on function public.create_invite(uuid) to authenticated;
grant execute on function public.revoke_invite(uuid) to authenticated;
grant execute on function public.accept_invite(text) to authenticated;
grant execute on function public.remove_member(uuid, uuid) to authenticated;
grant execute on function public.leave_trip(uuid) to authenticated;
grant execute on function public.transfer_ownership(uuid, uuid) to authenticated;
