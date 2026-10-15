# M3 — Membership, invitations, realtime infrastructure

**Status:** 🚧 In progress (branch `feature/membership-invitations`)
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

_Not started._
