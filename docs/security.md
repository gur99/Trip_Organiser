# Security model

**Status:** implemented through M5 (2026-10-23; M4 tasks, M5 group equipment). Sections describe what is **built and tested**
unless marked _planned_. Every new milestone must keep these guarantees and add tests for its
own tables (see the rules in [`CLAUDE.md`](../CLAUDE.md)).

This document describes how Trip Organizer protects accounts and data, and the
limits that remain. Every guarantee listed here is covered by automated tests;
the test that proves it is named in brackets.

## Where authorization is enforced

The database is the security boundary. Every table has Row Level Security
(RLS), and new tables are closed to API roles until a migration grants access
explicitly. The UI and the proxy only improve the experience; they do not
enforce anything. [`00_foundation.test.sql`]

- Users can read and change only their own profile, and only some of its columns.
  [`01_profiles.test.sql`]
- Avatars live in a private bucket, in a folder per user. Uploads are limited
  to 2 MB and to JPEG, PNG and WebP. [`01_profiles.test.sql`]
- The service-role key is never used by the app. Only the test suites use it.

## Trips and trip data (M2)

- **Only members see a trip.** Every trip policy goes through
  `private.is_trip_member()` / `private.trip_role()`, which identify the caller with
  `current_user_id()`, so a revoked session sees nothing. Non-members, missing trips and
  malformed ids all get the same 404 page; the deletion RPCs answer `trip_not_found` for
  both. [`04_trips.test.sql`, `tests/integration/trips.test.ts`, `e2e/trips.spec.ts`]
- **Only the Owner edits.** The UPDATE policy requires the Owner, and the column-level
  grant excludes `id`, `created_by`, `version` and `deletion_started_at`. An Editor's update
  matches no rows. Trips cannot be inserted or deleted directly; `create_trip`,
  `begin_trip_deletion` and `delete_trip` are the only entry points.
- **Membership cannot be self-granted.** There are no client write grants or policies on
  `trip_members`, and a partial unique index allows exactly one Owner per trip.
- **Covers** live in the private `trip-covers` bucket (5 MB; JPEG, PNG, WebP; no SVG).
  Members can read, only the Owner can upload or delete, and names must match
  `<trip id>/<upload id>-(cover|thumb).webp`. Photos are re-encoded in the browser, which
  removes EXIF data such as GPS location.
- **Permanent deletion** runs with the Owner's own session, requires the exact trip name,
  removes files before rows, and deletes all rows in one transaction (FK cascades, guarded
  by a pgTAP test for every future table).
- **No orphaned files from uploads during deletion (D34).** The Storage API checks RLS in a
  separate transaction before receiving a file and inserts the row later as an admin
  role. A trigger on `storage.objects` therefore locks the trip row (`FOR KEY SHARE`) for
  every cover row, whoever inserts it, and refuses it once deletion has started; deletion
  takes `FOR UPDATE` on the same row. Proven deterministically with two database
  connections, and both tests fail when the trigger is disabled.
  [`tests/integration/trip-deletion.test.ts`]
- **Edits never silently overwrite** each other: they are conditional on `version`.

## Membership and invitations (M3)

- **Membership changes only through RPCs.** `create_invite`, `revoke_invite`,
  `accept_invite`, `remove_member`, `leave_trip` and `transfer_ownership` are SECURITY
  DEFINER functions that identify the caller with `current_user_id()` first. Clients
  cannot write `trip_members` or `trip_invites`. [`05_membership.test.sql`]
- **Removal is enforced by the database, at once.** The membership row is deleted in the
  RPC's transaction; from its commit, every policy hides the trip, its participants,
  links and change signals from the removed user, including events on channels they had
  already joined. Realtime notices only update the screen. [`05_membership.test.sql`,
  `tests/integration/membership.test.ts`]
- **Ownership transfer is atomic:** the Owner is demoted and the Editor promoted in one
  transaction (exactly one Owner at all times); the previous Owner immediately loses
  every Owner-only capability, including email visibility.
- **One lock order** (the trip row first, then the caller's role is re-read) serializes
  membership changes with each other and with trip deletion, so a stale Owner request
  is refused and nobody can join a trip whose deletion has started. Proven with two
  database connections. [`tests/integration/membership.test.ts`]
- **Limits are enforced in the database under concurrency (D42):** 20 active links per
  trip, 50 participants per trip, and 5 failed accept attempts per account per
  15 minutes (a per-account advisory lock serializes attempts, so a parallel burst
  cannot exceed it).
- **Participant privacy (D43):** `trip_participants` returns names, roles and avatar
  paths; email addresses only to the Owner. Co-participants may read each other's
  _current_ avatar file only. There is no broader `profiles` policy.

### Invitation tokens

- 256 random bits generated in Postgres and returned **once** to the Owner; only the
  sha256 is stored, and that column is readable by no client role (not even the Owner).
  The database hashes the presented token itself, so a leaked hash cannot be used.
- A link expires 14 days after creation and its expiry can never be changed; revoked,
  expired, unknown and malformed links, and links to trips being deleted, all get the
  same generic answer. Every invited user joins as an Editor.
- **Token handling in the browser (D42):**
  - `GET /invite/<token>` does no database work. It moves the token into an httpOnly,
    SameSite=Lax cookie (`__Host-invite` in production: Secure, Path=/, no Domain; 24 h)
    and answers `303 → /invite` with `Referrer-Policy: no-referrer`,
    `Cache-Control: no-store` and `X-Robots-Tag: noindex`. The 303 replaces the token
    URL in the browser history.
  - `/invite` shows generic text only, sets `<meta name="referrer" content="no-referrer">`
    and never renders the token. Joining needs a signed-in POST click.
  - The cookie is cleared when used, when dismissed ("Not now") and on sign-out; it is
    kept after a rate-limit refusal. It never extends a link's validity: every accept
    re-checks the link in the database.
  - `/invite` paths are public in the proxy, so a link is never redirected to sign-in
    with its token copied into `?next=`.
  - The development server's request log ignores `/invite/…`; production Next.js does
    not log requests. There is no client-side analytics.
  - Proven end to end: the token is absent from the URL, page HTML, `document.cookie`,
    later request URLs and Referer headers. [`e2e/invitations.spec.ts`, unit tests in
    `src/features/membership/membership.test.ts`]

### Realtime (D41)

- Data tables are never published. A per-trip `trip_signals` row (random `id` key,
  per-area counters) is the only published table; clients refetch through RLS.
- Verified on the stack: Realtime delivers DELETE events to **every** subscriber without
  RLS (with the old primary key), and a publication's operations cannot be limited per
  table. A pgTAP guard keeps memberships, links, profiles and personal items out of the
  publication and requires a random single-uuid key on any published table.
- Trip channels `trip:<id>` are private and joinable by members only; clients cannot
  send on any channel.
- **Client behavior:** a removed member's open view is sent to their trips as soon as the
  `membership_ended` signal arrives on their own channel, or the moment their trip's
  counters stop being visible (checked on focus, reconnect and every channel
  resubscription); the trip's cached data is dropped. Channels are left when the trip
  changes or the signed-in shell unmounts, and the query cache lives only as long as the
  shell. Proven in the browser with two contexts (remove, redirect, 404 afterwards),
  offline/online catch-up, and the WebSocket frames for leaving channels; every one fails
  when its mechanism is switched off, while the offline catch-up still passes with
  Realtime events ignored entirely. [`e2e/participants.spec.ts`,
  `tests/integration/membership.test.ts`]

## Tasks (M4)

- **Members only, Owner and Editor alike.** Every task policy uses
  `private.is_trip_member(trip_id)` (session-aware), so non-members, removed members and
  revoked sessions read and change nothing. Clients can write only title, description,
  assignee, due date and status (column grants); `id`, `trip_id` (on update),
  `version`, `completed_at`, `created_by` and timestamps are server-managed.
- **Assignees are participants of the same trip,** enforced by the composite foreign key
  to `trip_members`. Removal or leaving unassigns that person's tasks in the same
  transaction; an assignment racing a removal either commits first and is then
  unassigned, or fails.
- **No writes during permanent deletion (D47):** a trigger locks the trip row
  `FOR KEY SHARE` and refuses task writes once deletion has started.
- **Never published (D41):** `tasks_version` on `trip_signals` signals changes; payloads
  carry counters only (integration test checks titles, notes, ids and assignees are absent).
- **Concurrent edits (D46):** field-level last write wins; a save never touches fields
  the user did not change.
- Proven with pgTAP (`06_tasks.test.sql`), integration races and Realtime payloads
  (`tests/integration/tasks.test.ts`) and two-browser E2E (`e2e/tasks.spec.ts`); each
  protection was disabled once to show its test fails.

## Group equipment (M5)

- **Members only, Owner and Editor alike.** Every policy on `group_items` and
  `group_allocations` uses `private.is_trip_member` (session-aware), so non-members,
  removed members and revoked sessions read and change nothing; the RPCs answer
  `item_not_found` / `trip_not_found` alike to non-members. Templates are readable by
  any signed-in user and writable by nobody.
- **Quantities only through the locking RPCs (D18).** Clients cannot insert or delete
  allocations or change their quantity (column grant on `status` only, proven with
  direct API writes). `set_allocation`, `set_allocations` and `transfer_allocation` are
  SECURITY DEFINER with `search_path = ''`, check the caller with `current_user_id()`
  first and validate every input (array size, duplicates, ranges).
- **Invariants in the database:** Σ assigned ≤ required (RPC check under the item lock,
  plus a safety-net trigger that holds even for privileged code); the required
  quantity never drops below the assigned total; composite foreign keys keep every
  share inside its trip and its participants (removal or leaving deletes their shares
  in the same transaction).
- **No lost updates:** stale quantities are refused (`allocation_changed`), a status
  change is conditional on the share version, the required quantity is
  compare-and-set (D49), and a Save is all or nothing (D50, proven through the API: a
  refused entry leaves every share and counter unchanged).
- **No deadlocks (D51):** one lock order everywhere and change-signal bumps deferred to
  commit; deterministic reproductions show the old immediate bumps deadlock and the
  new ones do not; a 200-operation, five-client soak test saw no `40P01`.
- **No writes during permanent deletion (D47 pattern):** triggers refuse equipment
  writes once deletion has started, and client updates and deletes match nothing then
  (`private.trip_accepts_writes`), so they never hold a row `delete_trip` waits for.
- **Never published (D41):** `equipment_version` on `trip_signals` signals changes;
  payloads carry counters only (integration test checks names, notes, ids and people
  are absent).
- Proven with pgTAP (`07_group_equipment.test.sql`), integration
  (`tests/integration/group-equipment.test.ts`) and E2E (`e2e/group-equipment.spec.ts`);
  each protection was disabled once to show its test fails.

## Personal equipment (M6)

- **Owner of the row only (D16).** Every policy on `personal_items` is
  `user_id = (select private.current_user_id())`, so the Trip Owner, other Editors,
  outsiders and revoked sessions read nothing and their updates and deletes affect
  0 rows (no error, so nothing reveals that a row exists). Inserts also require
  membership of the trip. A pgTAP guard checks that all four policies start with
  that condition and apply to signed-in users only.
- **Ownership cannot be forged or moved.** `user_id` comes from the column default
  (`current_user_id()`); clients have no INSERT or UPDATE grant on `user_id` or
  `trip_id`, the insert policy refuses another user's id even if that grant were
  ever widened (tested), and `guard_row_update` makes both columns immutable even
  for privileged code.
- **No data outlives membership (D21).** The composite FK `(trip_id, user_id)` →
  `trip_members` cascades: leaving, removal and trip deletion delete the user's items
  in the same transaction. Ownership transfer grants no access to anyone's list.
- **Nothing reads another user's list.** No view or helper touches the table; a pgTAP
  guard fails if any function other than `apply_template` mentions it.
  `apply_template` (SECURITY DEFINER) inserts only with `user_id = caller` and
  compares names only with the caller's own list, so its added/skipped counts reveal
  nothing about other users (tested both ways).
- **Never published and never signalled (D17, D41, D53).** Not in any publication and
  no change-signal trigger, so no Realtime payload, no `postgres_changes` event and no
  `trip_signals` counter moves when someone edits their private list (integration
  test with the Trip Owner and the item's owner both listening).
- **No writes during permanent deletion (D47 pattern):** the shared guard refuses
  writes once deletion has started, and updates and deletes match nothing then.
- **The app adds no path around RLS.** Every fetch and write in
  `features/personal-equipment` also filters on the caller's id (a unit test checks
  each update and delete); server pages read only the caller's own list and own count;
  the private cache key (`['me', …]`) is removed when membership ends; errors map to
  translation keys (`personalEquipment.errors`), never to raw database text. Nothing
  logs item contents.
- **Counts never cover anyone else (D54).** The trip-deletion dialog shows the group
  item count and the Owner's own checklist count, and mentions other participants'
  checklists without a number; the leave dialog shows the leaver's own count; the
  remove dialog shows no count and loads no checklist.
- Proven with pgTAP (`08_personal_equipment.test.sql`), integration
  (`tests/integration/personal-equipment.test.ts`: REST, RPC and Realtime with real
  tokens, including a sweep of every trip table the Trip Owner can read) and E2E
  (`e2e/personal-equipment.spec.ts`, en/he × phone/desktop): an Editor adds an item with
  a unique marker through the UI, edits its note and status, and the Trip Owner then
  browses every trip screen (dashboard, overview, both equipment tabs, tasks, map,
  participants, settings, the deletion and remove dialogs) while the Editor keeps
  editing. The marker is in no page, no request or response body (HTML, RSC payloads,
  Server Action results, REST) and no Realtime frame, and every checklist request the
  Owner's browser makes asks for the Owner's own rows. The sweep checks that it sees the
  Owner's own item and live frames, so it cannot pass by recording nothing. Each
  protection was disabled once to show its test fails; with only the app's filter
  removed, RLS alone still kept the marker out (the URL check caught the change), and
  with RLS also opened the sweep failed on the first screen.

## Trip existence and deletion state (M6 review, D55)

- Callers outside a trip (non-members and revoked sessions) cannot tell a trip whose
  deletion has started from an ordinary trip or a made-up id: every insert, RPC and
  read answers them identically (`trip_not_found`, `item_not_found`, `not
authenticated` or the usual RLS error, depending on the path, but never different
  per trip). Before D55, an INSERT into `tasks`, `group_items` or `personal_items`
  raised `trip_deletion_in_progress` for a deleting trip, because the BEFORE-trigger
  guard ran ahead of RLS, and it locked the trip row for the outsider.
- The guards now skip outsiders' inserts (no lookup, no lock) and leave the refusal to
  RLS; participants and privileged code still get `trip_deletion_in_progress`.
- Already uniform and unchanged: `begin_trip_deletion` / `delete_trip` and the
  membership RPCs check membership before locking; `accept_invite` answers `invalid`
  for a deleting trip; allocation RPCs answer `item_not_found`; cover uploads are
  checked by the Storage API's RLS pre-check (owner-only) before any guard runs.
- Proven by `09_deletion_state_privacy.test.sql` (14 paths × outsider and revoked
  session, comparing the answers for the three kinds of trip) and integration tests in
  `trip-deletion.test.ts` (real tokens; an outsider's insert no longer waits on a
  deletion in progress). Both fail with the old guards restored.

## Sessions and immediate global sign-out

Supabase access tokens are signed JWTs. Revoking a session deletes it (and its
refresh tokens), but a token that was already issued keeps a valid signature
until it expires. A database that checks only the signature would keep
accepting it. Trip Organizer closes that gap:

1. **Password change or reset revokes every session.** A trigger on
   `auth.users` deletes all of the account's sessions in the same transaction
   that changes the password. This includes the device that made the change.
   If revocation fails, the password change is rolled back, so there is never a
   half-done state. [`02_session_revocation.test.sql`]
2. **Policies accept a token only while its session exists.**
   `private.current_user_id()` returns the user only while the session named in
   the token still exists. Every policy uses it instead of `auth.uid()`, and a
   database test fails the build if a policy does not. The call is wrapped as
   `(select private.current_user_id())`. Postgres then evaluates it once per
   query (an InitPlan doing one primary-key lookup on `auth.sessions`), not once
   per row; this is also enforced by a test.
3. **The app verifies the revocation before reporting it.** After a change, it
   confirms that its own old token can no longer read data. Only then does it
   say "signed out everywhere"; otherwise it shows an error.
4. **Server Actions require an active session.** `requireActiveUser()` checks
   the session through RLS before any work. Signature-only checks are not
   enough, and a unit test enforces this for every Server Action. A write that
   matches no row, for example because the session was revoked mid-request, ends
   the session rather than reporting success.

Proven against real tokens [`tests/integration/session-revocation.test.ts`,
`e2e/password-change.spec.ts`]. After a password change or reset, tokens that
have not yet expired are rejected immediately on every device for:

- database reads and writes
- Storage
- the Auth API
- session refresh, so an offline device cannot come back
- Realtime change events (`postgres_changes`)
- joining or rejoining private Realtime channels

Signing in with the new password works, and the old password is refused.

## Password change protection

- Supabase Auth does not enforce the current password when a password is
  updated. The app therefore verifies it on the server, with an isolated client
  that never touches the user's cookies, and immediately ends the temporary
  session that verification creates.
- **Brute force:** the check runs on our server, so Supabase's per-IP limits see
  the server's address rather than the attacker's. A per-account limit applies
  instead: after 5 failed attempts in 15 minutes, further attempts are refused,
  even with the correct password, until the window passes. Successful attempts
  do not reset the counter. [`03_password_change_attempts.test.sql`,
  `e2e/password-change.spec.ts`]
- **No credentials in logs:** app code may not call `console` (ESLint rule).
  Passwords are never returned to the client or stored outside Supabase Auth.
  The local Auth and database logs were checked to contain no test passwords.

## Other account protections

- **Sign-in redirects:** the `next` target must be a same-site path. Absolute,
  protocol-relative and backslash URLs are rejected. [`auth-routes.test.ts`, E2E]
- **No account enumeration:** sign-up, password reset and resend confirmation
  respond the same way whether or not an account exists.
- **Email links:** they point at `SITE_URL` from configuration, never at request
  headers. Each link opens a page that needs one click before the one-time token
  is used, so mail scanners that pre-open links cannot consume it.
- **Password-changed notice:** after a change, a notice is emailed in the
  user's language.

## Known limitations

1. **Already-joined Realtime broadcast or presence channels.** Supabase Realtime
   checks channel permissions when a channel is joined, not for each broadcast
   message. A socket that joined before revocation keeps receiving broadcasts
   until its access token expires, which is at most **15 minutes** (the
   configured token lifetime). Mitigations:
   - **Rule:** confidential data never travels over broadcast or presence.
     Shared data changes are signalled with `postgres_changes`, which are
     checked per event, and then refetched through RLS.
   - Clients cannot publish to private channels: there is no insert policy, and
     this is proven by a test. Only server code holding the secret key could
     send, and none does.
   - **Deployment recommendation:** in the hosted project, turn on Realtime's
     "private channels only" setting, so public (unauthenticated) channels
     cannot be used either.
2. **Signed avatar URLs are bearer links.** They stay valid for up to 10 minutes
   after issue, regardless of session. They only ever point at the owner's own
   photo.
3. **Pages already rendered in a browser** stay visible until the next
   navigation or action. They cannot fetch or change anything after revocation.
4. **Shared server IP for Auth rate limits.** Sign-in and sign-up calls are made
   from the app server, so Supabase's per-IP limits apply to the server's
   address. Under heavy abuse this could throttle everyone's sign-ins, and the
   per-IP limits cannot single out an attacker. Recommendation before public
   launch (M10): enable Supabase Auth CAPTCHA (e.g. Cloudflare Turnstile), or
   forward the client IP to Auth.
5. **Trip cover URLs are bearer links** for up to 10 minutes, like avatars. They point only
   at covers of trips the requester belonged to when the URL was signed.
6. **Members see co-members' user ids** (from `trip_members`), and since M3 their display
   names, roles and current avatars (D43). Email addresses are visible to the Owner only.
7. **Replaced covers:** removing the previous cover's files is best effort. If it fails,
   they stay in the trip's folder, are still removed when the trip is deleted, and are
   otherwise left for the optional M10 orphan sweep.
8. **Reliance on Supabase internals.** The design depends on `auth.sessions` and
   on the `session_id` claim in each token. Both are part of Supabase's
   documented schema. Tests would fail if either changed. The deletion guard also relies on
   Storage writing object rows to `storage.objects` in Postgres; the deletion integration
   tests would fail if that changed.

9. **Invitation links in hosting access logs.** The first request of an invitation link
   carries the token in its path (`/invite/<token>`), so a hosting provider's or proxy's
   access log may record it before the app moves it into a cookie. The token alone
   grants nothing without a signed-in account, expires after 14 days and can be revoked.
   **Recommendation (deployment):** exclude or redact `/invite/*` paths in the hosting
   provider's request logs and any log drains (for example a Vercel log-drain filter),
   and never forward those logs to third-party analytics.
10. **Already-open Realtime channels.** A removed member's existing subscription stops
    receiving `postgres_changes` immediately (RLS is checked per event). A channel that
    was joined before the removal stays technically connected until the client leaves
    it or its token expires (at most 15 minutes), but nothing confidential flows on it:
    the app sends no broadcast or presence data on trip channels, and clients cannot
    send. DELETE events of `trip_signals` reach every subscriber of that table but carry
    only a random id. In a hosted project, turn on "private channels only" so public
    channels cannot be used to subscribe at all.

## Planned controls (later milestones)

These are approved designs. They are not built yet.

| Milestone    | Control                                                                                                                                                                                                                                                              |
| ------------ | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| M3           | Built (see "Membership and invitations").                                                                                                                                                                                                                            |
| M4           | Built (see "Tasks").                                                                                                                                                                                                                                                 |
| M5           | Built (see "Group equipment").                                                                                                                                                                                                                                       |
| M6           | Built (see "Personal equipment").                                                                                                                                                                                                                                    |
| M7           | The MapTiler key is restricted to the app's origin.                                                                                                                                                                                                                  |
| M10          | CSP and security headers. CAPTCHA (or client-IP forwarding) for Auth. Account deletion through one `server-only` service-role module. An orphan-file sweep. Per-trip row caps. Sentry with PII scrubbing.                                                            |
| B1 (backlog) | Task email reminders (not scheduled, D48): recipients resolved from active membership at delivery time; one email per recipient (no shared address lists); elevated access confined to one server-only module or private function; no task data in logs or Realtime. |

## Deployment checklist (hosted Supabase and Vercel)

- [ ] Deploy only a patched Next.js: **16.4.2 or later** (16.0.0–16.4.0 are affected by
      GHSA-2464-fhr4-w9xw, GHSA-673q-mjm6-r5xr and GHSA-p3m5-59mp-jv5r; patched in PR #9).
      Check `npm audit --omit=dev` before every release.
- [ ] Apply all migrations. Confirm that `auto_expose_new_tables` is off, or that the
      foundation migration's revokes are in effect.
- [ ] Set the Auth JWT expiry to 900 s. Require email confirmation. Set the minimum password
      length to 8. Add the production URLs to the redirect allow-list.
- [ ] Upload the localized email templates (`supabase/templates/`) and their subjects
      (`config.toml`). Configure an SMTP provider.
- [ ] Realtime: turn on **"private channels only"**.
- [ ] Confirm the M2 migration created the `trip_covers_guard` trigger on
      `storage.objects` (`select tgname from pg_trigger where tgname = 'trip_covers_guard'`).
      It needs the TRIGGER privilege on that table, which the local stack grants to
      `postgres`.
- [ ] Exclude or redact `/invite/*` request paths in hosting access logs and log drains.
- [ ] Before public launch: turn on Auth CAPTCHA, or forward the client IP.
- [ ] Vercel: set `SITE_URL` to the production origin. Never add a secret key to any
      `NEXT_PUBLIC_*` variable.
