# M3 — Membership, invitations, realtime infrastructure

**Status:** 📋 Planned
**Depends on:** M2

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
