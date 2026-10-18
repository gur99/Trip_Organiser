# M3 — Membership, invitations, realtime infrastructure

**Status:** ✅ Completed (PR #6, merge commit `d95d059`, 2026-10-18)
**Depends on:** M2. Starts after the Design Refresh (M2b); follow [design-guidelines.md](../design-guidelines.md).

## Before implementation

### Objectives

Owners invite people by link, and invitees join as Editors. Owners manage participants.
Shared trip data starts updating live for everyone viewing it.

### Product context

[PRD §6](../PRD.md). Decisions D5, D6, D9, D21, D31.

### Scope

- **`trip_invites`:**
  - The raw token is never stored; only its sha256 hash is.
  - Links expire after 14 days and can be revoked.
  - Use count is tracked.
- **RPCs:** `create_invite`, `accept_invite`, `remove_member`, `transfer_ownership` and
  `leave_trip`. Leaving is for Editors; the Owner must transfer ownership first.
- **Invite flow:**
  1. The `/invite/{token}` route moves the token into a short-lived httpOnly cookie.
  2. It redirects to a clean `/invite` page with `no-referrer` and generic text, showing no
     trip details.
  3. The visitor signs in.
  4. `accept_invite` adds them to the trip as an Editor.
- **Participants screen:** shows display name and avatar. **Email is visible to the Owner
  only.**
- **Owner actions:** invite (native share, or copy the link), revoke a link, remove a
  participant, transfer ownership.
- **Leave and remove dialogs:**
  - The leave dialog says the leaver's personal checklist will be **permanently deleted**.
  - The remove dialog warns that the participant's **private checklist will be deleted**,
    without showing its contents or counts.
- **Profiles:** co-participants can read each other's display name and avatar. This needs a
  `shares_trip_with` policy that is session-aware, plus an avatar read policy.
- **Client data layer:**
  - TanStack Query.
  - `useTripRealtime(tripId)`: one channel per open trip, `postgres_changes` filtered by
    `trip_id`, used to invalidate queries.
  - Version-conflict helpers.
  - Mapping from database error codes to localized messages.

### Inputs from M2 (already built)

- `trip_members (trip_id, user_id, role)` with a **non-deferrable** partial unique index
  for one Owner per trip: `transfer_ownership` must demote the current Owner before
  promoting the new one, in one transaction. There are no client write grants or
  policies; every membership change is a SECURITY DEFINER RPC that checks the caller with
  `private.current_user_id()` / `private.trip_role()`.
- `trip_members.user_id` references `profiles (id)` with `ON DELETE CASCADE`. The
  `shares_trip_with` profile policy can be built on `private.is_trip_member()`.
- `trips.deletion_started_at`: invitation RPCs should refuse trips whose deletion has
  started. Inserting a `trip_members` row already takes `FOR KEY SHARE` on the trip
  through the FK, which serializes it with `begin_trip_deletion`'s `FOR UPDATE`.
- `my_trips` view (`my_role`, `participant_count`), `readTrip()` / `getTripForMember()` in
  `src/features/trips/queries.ts`, and the workspace guard in
  `src/app/(app)/trips/[tripId]/layout.tsx`. The Participants tab is a placeholder page.
- Shared `private.guard_row_update()` trigger for new tables (`trip_invites`).
- `endSessionIfRevoked()` for zero-row writes, Sonner toasts (`toast` from `sonner`), and
  `features/trips/errors.ts` as the pattern for mapping RPC error codes to translation keys.
- E2E fixtures: `e2e/support/trips.ts` (`seedTrip`, `addMember`) add Editors directly
  until invitations exist; switch the tests to real invitations where it matters.

### Acceptance criteria

- An invited user joins as an Editor after authenticating.
- Revoked, expired and invalid links all fail with the same generic error.
- A removed participant loses access immediately, including their open views.
- After a transfer there is exactly one Owner, and the old Owner is an Editor.

### Required tests

- **pgTAP:**
  - No direct writes to `trip_members`.
  - Owner-only actions are enforced.
  - There is a single owner after a transfer.
  - No raw token is stored.
  - Invite role is always Editor.
  - Session-aware policies are used throughout.
- **Integration:** brute-force and rate-limit behavior of `accept_invite`; a removed member's
  Realtime subscription stops receiving `postgres_changes`.
- **E2E with two browsers:** invite, join, live update, remove, and the removed user is
  redirected away. Run it in en and he.

### Explicit exclusions

- Email invitations.
- Presence avatars.
- Activity feed.

## After implementation

### What was implemented

- **Invitation links (D9, D42):** 256-bit tokens generated in Postgres, only their
  sha256 stored (unreadable by any client role), 14-day expiry that can never be
  changed, revocation, use count, at most 20 active links per trip.
- **Joining:** `/invite/{token}` moves the token into an httpOnly SameSite=Lax cookie
  (`__Host-invite` in production, 24 h) and answers `303 → /invite` with
  `no-referrer`, `no-store`, `noindex`; no database work. `/invite` shows generic text
  only (Editor access, details visible after joining) and needs an explicit **Join
  trip** POST. New accounts return to it after sign-up, email confirmation and
  onboarding; sign-out forgets it. Every failure gets one generic message; the rate
  limit says "Try again later".
- **Membership RPCs:** `create_invite`, `revoke_invite`, `accept_invite` (Editor only;
  5 failures / 15 min per account; 50 participants), `remove_member`, `leave_trip`
  (Owner must transfer first), `transfer_ownership` (atomic, exactly one Owner),
  `trip_participants` (names and avatars; email for the Owner only).
- **Realtime signals (D41):** `trip_signals` (random key, per-area counters) is the only
  published table; private `trip:<id>` channels for members; removed and leaving
  members get `membership_ended` on their own `user:<id>` channel.
- **Client data layer:** TanStack Query 5.104.1; `TripLiveUpdates` refetches only the
  area whose counter moved, revalidates on focus, reconnect, every (re)subscription
  (plus a settle recheck) and every 30 s while visible, redirects on lost access and
  removes its channels on trip switch, sign-out and lost access.
- **Participants screen:** Owner/Editor pills, Owner-only emails (tap to copy the full
  address), row menu with **Make owner** (explicit consequences, non-destructive) and
  **Remove** (warns about the private checklist without counts; says removal is not a
  ban), invite sheet with copy and native share (link shown once), active links with
  expiry, use count and revoke, **Leave trip** (checklist warning), Owner note and empty
  state. Names wrap on narrow phones; sheets scroll on short screens; focus returns to
  the opening button (or the section heading when that button is gone).
- **Shared UI:** `Dialog` and `DropdownMenu` (bottom sheets on phones, RTL). The sticky
  and fixed bars (app header, phone tab bar, trip section tabs, trip form save bar) are
  now opaque: the translucent versions dropped teal labels below 4.5:1 when teal
  content scrolled beneath them (found by axe on a short screen).

### Important architectural decisions

- **D41:** Realtime carries signals only; data tables are never published (Realtime
  sends DELETE events to every subscriber without RLS, and a publication's operations
  cannot be limited per table, both verified on the stack).
- **D42:** invitation rules (explicit join, 20 links, 24 h cookie independent of the
  link, rejoin allowed, 50 participants, distinct rate-limit message).
- **D43:** co-participant profiles only through `trip_participants` plus a current-avatar
  storage policy; no broad `profiles` policy.
- **D44:** version-conflict helpers deferred to M4; transfer uses a clear confirmation.
- One lock order for membership changes: the trip row first, then the caller's role is
  re-read.

### Files and modules changed

- Database: `supabase/migrations/20261015000000_membership.sql`,
  `supabase/tests/database/05_membership.test.sql`, guard update in `04_trips.test.sql`.
- Domain: `src/domain/invite.ts`, `src/domain/trip-signals.ts`, `auth-routes.ts`
  (`/invite` public).
- Feature: `src/features/membership/` (actions, errors, invite-cookie, participants,
  queries, intentional-exit, components: participants-view, invite-dialog,
  confirm-action-dialog, join-invite-form, trip-live-updates).
- Routes: `src/app/(auth)/invite/page.tsx`, `src/app/(auth)/invite/[token]/route.ts`,
  `src/app/(app)/trips/[tripId]/participants/page.tsx`, trip and app layouts.
- UI: `src/components/ui/{dialog,dropdown-menu}.tsx`; opaque bars in `app-shell`,
  `app-nav`, `trip-section-nav`, `trip-form`.
- Client state: `src/lib/query/query-provider.tsx`; `next.config.ts` (dev request log
  ignores `/invite/…`); messages (`invite`, `membership`, `participants`).
- Tests: `tests/integration/membership.test.ts`, `e2e/invitations.spec.ts`,
  `e2e/participants.spec.ts`, `e2e/support/{a11y,invites}.ts`.

### Database changes

`trip_signals`, `trip_invites`, `private.invite_accept_failures`; RPCs above;
helpers `private.lock_trip_for_membership`, `notify_membership_ended`,
`shares_trip_with`, `can_read_shared_avatar`, `trip_id_from_topic`,
`create_trip_signal`, `bump_trip_signal`; policies for trip channels, co-participant
avatars, signals and links; `trip_signals` added to `supabase_realtime`.

### Tests executed and results

| Suite                      | Result                                                                                  |
| -------------------------- | --------------------------------------------------------------------------------------- |
| `npm run check`            | lint, types, format, i18n parity, logical CSS; 217 unit tests                           |
| `npm run db:test`          | 307 pgTAP (118 new)                                                                     |
| `npm run test:integration` | 48 (21 membership: limits, races, Realtime delivery, payload audit, reconnect catch-up) |
| `npm run test:e2e`         | 215 passed; 11 skipped by design (layout checks on one project only); 0 failed          |
| `npm run build`            | passes                                                                                  |

Every security and live-update mechanism was proven by disabling it and watching its
test fail (the offline catch-up deliberately still passes with Realtime events ignored).
The two new specs also passed 102/102 under heavy load (8 workers, each test 3×).

### Known issues

- The first request of an invitation link carries the token in its path, so hosting
  access logs may record it; exclude or redact `/invite/*` there (deployment checklist).
- A channel joined before a removal stays connected for up to 15 minutes (token
  lifetime) but receives nothing; RLS checks every `postgres_changes` event.
- DELETE events of `trip_signals` reach every subscriber of that table (random id only);
  turn on "private channels only" in hosted projects.
- Native share appears only where the Web Share API exists (phones); Copy always works.
- Hebrew copy still needs a native-speaker review (M10).

### Git commits and pull requests

- Branch `feature/membership-invitations` (kept on GitHub), PR #6 → merge commit
  `d95d059` on `main` (2026-10-18).
- Commits: `674aa80` database, `1897847` invitation flow, `204cccb` client data layer
  and UI, `312982b` Checkpoint B refinements and the completion record.
- CI: all three jobs green on the PR head `312982b` (run 39138172290: integration 48,
  e2e 215 passed with no flaky retries, pgTAP, lint/types/unit/build).

### Completion status

✅ Completed: approved by the owner at Checkpoints A, B and C, merged with a merge
commit after green CI.

### Remaining work

- M4 (Tasks) reuses `trip_signals` (add `tasks_version`), the composite FK to
  `trip_members` (ON DELETE SET NULL for assignees) and builds the version-conflict
  helpers (D44).
