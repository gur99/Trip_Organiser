# M2 — Trips core and permanent deletion

**Status:** 📋 Planned. This is the next milestone, and it is **not approved yet**.
**Depends on:** M1

## Before implementation

### Objectives

Users can create trips, see them on a dashboard, open a trip workspace that only
participants can reach, edit trip details (Owner only), and permanently delete a trip
(Owner only).

### Product context

[PRD §5](../PRD.md). Decisions D5, D10, D14 and D22 apply.

### Scope

- Database:
  - `trips` and `trip_members` (role `owner`/`editor`), with RLS.
  - The `create_trip` RPC (creates the trip and the owner's membership atomically).
  - The membership helpers `private.is_trip_member` and `private.trip_role`, built on
    `private.current_user_id()`.
- Create-trip form:
  - Name (required) and description.
  - Destination as free text.
  - Start and end dates.
  - Timezone (pre-filled from the device).
  - Type, including custom with a label.
  - Optional cover image.
  - A soft warning when the trip is longer than 365 days.
- Owner-only edit of trip details. An Editor's attempt to edit is rejected by RLS.
- Dashboard: Active, Upcoming and Past, derived from today's date in each trip's timezone.
  Uses one query (trips + my role + participant count) and has an empty state.
- A private `trip-covers` bucket using the path `trip-covers/{trip_id}/…`:
  - Members can read; only the Owner can write.
  - Limits: 5 MB; JPEG, PNG and WebP only (no SVG).
  - The browser generates `cover.webp` (≤ 1600px) and `thumb.webp` (about 400px).
  - Images are served through signed URLs.
- Trip workspace: `/trips/[tripId]` with a membership guard. A non-member or a missing trip
  gets **404**, never 403. The workspace navigation (Overview, Equipment, Map, Tasks, plus
  Participants and Settings) shows placeholders for sections built in later milestones.
- **Permanent deletion workflow (D10, D22)**, described below.

### Functional requirements: trip deletion

1. Only the Owner sees **Trip settings → Danger zone → Delete trip**.
2. A prominent destructive dialog explains that the trip and **all** of its data will be
   deleted permanently, that this cannot be undone, and that the N participants lose access.
   - The counts include only shared data: participants and future group items, tasks and
     places.
   - Other users' personal items are **never** counted (relevant from M6).
3. The Owner must type the trip name exactly (case-sensitive, trimmed).
4. A server action, running with the Owner's session and never the service role:
   1. Re-checks the Owner and the typed name.
   2. Removes every object under `trip-covers/{trip_id}/`, handling pagination.
   3. Calls `delete_trip(trip_id, confirm_name)`, which re-checks and deletes everything in a
      single transaction through FK cascades.
5. Failure matrix:

| Outcome                | State                                            | User sees                                                            | Recovery           |
| ---------------------- | ------------------------------------------------ | -------------------------------------------------------------------- | ------------------ |
| Storage fails          | DB untouched; some files may be gone             | "Couldn't delete the trip. Nothing was removed from your trip data." | Retry (idempotent) |
| Storage OK, DB fails   | Trip intact, cover missing (shows a placeholder) | Same error                                                           | Retry              |
| Both OK, response lost | Deleted                                          | 404 → "Trip deleted"                                                 | —                  |
| Both OK                | Deleted                                          | Toast, then redirect to the dashboard                                | —                  |

Other participants hit a 404 on their next request and see "This trip is no longer available".

### Technical requirements

- Follow the database conventions in [architecture.md §6.1](../architecture.md):
  - Every policy uses `(select private.current_user_id())`.
  - Grants are explicit, including `service_role` where needed.
  - pgTAP tests cover every role × table × operation.
- The `trips` table, column by column:
  - `start_date` and `end_date` are `date`, with `end ≥ start` and years between 2000 and 2100.
  - `timezone` is checked against `pg_timezone_names` (by trigger).
  - Text columns have length checks.
  - `version` is managed by a trigger.
  - `id` and `created_by` are immutable.
- **One owner per trip:** a partial unique index on `trip_members`. There are no direct write
  policies on `trip_members`.
- **Trip status in the domain layer:** a pure function `src/domain/trip-status.ts` computes
  status from the dates and the trip timezone. It must handle DST edge cases.
- **Server Actions** call `requireActiveUser()` and check affected rows. Use the error-key
  pattern for all messages.
- **Free-text edits** use `version` checks to detect conflicts.
- **Localization:** add every new string in en and he. User content (trip names and so on)
  is rendered with `dir="auto"`.

### Dependencies

- M1: sessions, `requireActiveUser`, and the `current_user_id` conventions.
- Decision for this milestone: whether to add TanStack Query now or in M3. The default is
  to defer it to M3, because M2 can use Server Components plus Server Actions.

### Acceptance criteria

- A user can create a trip with a single day or more than 365 days (after the warning) and
  see it on the dashboard in the right group.
- A non-member who guesses a trip URL gets 404.
- Only the Owner can edit trip details or delete the trip. Editors are rejected by the
  database, not just by the UI.
- Deletion requires the typed name and removes every row and file. Retrying after a failure
  works.
- Every new screen works in Hebrew/RTL and on a 375px phone, with no axe violations.

### Required tests

- **Unit:** trip status across timezones, DST and day boundaries; Zod schemas.
- **pgTAP:**
  - Non-members see nothing.
  - `end < start` is rejected; long trips are accepted.
  - An Editor's UPDATE is denied.
  - `delete_trip` is rejected for an Editor or a wrong name.
  - Cascades are complete.
  - The bucket policies hold.
  - A revoked session is rejected on the trip tables.
- **Deletion failure tests:**
  - Storage forced to fail: DB intact and the user can retry.
  - DB forced to fail after storage succeeds: trip intact and the user can retry.
  - Running the deletion twice is idempotent.
  - No `trip-covers/{id}/` objects remain afterwards.
- **E2E (en/he × mobile/desktop):** create a trip, see it on the dashboard, edit it, and
  delete it with the typed name. A non-member gets 404.

### Explicit exclusions

- Invitations and participant management (M3).
- Equipment, tasks, maps and the overview content (later milestones).
- A scheduled orphan-file sweep (M10).

## After implementation

_Not started._
