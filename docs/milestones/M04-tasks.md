# M4 — Tasks

**Status:** 🚧 In progress (branch `feature/tasks`)
**Depends on:** M3

## Before implementation

### Objectives

A shared task list for each trip. It is the first collaborative module and sets the patterns
for create/edit/delete, realtime updates and conflicts that later modules reuse.

### Product context

[PRD §9](../PRD.md).

### Scope

- **`tasks` table:**
  - Title and description.
  - `assignee_id`: the FK `(trip_id, assignee_id)` → `trip_members` uses ON DELETE SET NULL,
    so a task can only be assigned to a participant.
  - `due_date`, as a date in the trip's timezone.
  - Status: `todo`, `in_progress` or `completed`, with `completed_at` set by a trigger.
  - A `version` column for conflict detection.
- Any participant can create, edit, delete or complete any task.
- Views: All / Mine, with sections for Overdue, Open and Completed (collapsed).
- A quick-add row, plus a details sheet.
- Completion is optimistic.
- Realtime refresh.
- ~~A conflict dialog for concurrent text edits.~~ Superseded by **D46**: field-level last
  write wins (only changed fields are sent; different fields are all kept; the same field
  resolves to the last commit; no locks and no dialog).
- Approved product rules for M4 (D45): the checkbox completes a task and reopening returns
  it to To do (In progress is chosen in the details sheet); due soon = today and the next
  two days in the trip's timezone; quick add assigns the current user in Mine and nobody
  in All; no per-trip task limit yet.
- Task writes are refused once permanent trip deletion has started (D47).

### Inputs from M3 (already built)

- **Realtime is signals only (D41).** Do not add `tasks` to the `supabase_realtime`
  publication. Add a `tasks_version` counter to `public.trip_signals` and an AFTER
  INSERT/UPDATE/DELETE trigger on `tasks` using
  `private.bump_trip_signal('trip_id', 'tasks_version')`. On the client, extend
  `TripSignal` / `signalChanges` (`src/domain/trip-signals.ts`) and `TripLiveUpdates`
  so a moved `tasks_version` invalidates only `['trip', id, 'tasks']`. Focus, reconnect,
  resubscription and the 30 s check already revalidate.
- **Assignee FK:** `foreign key (trip_id, assignee_id) references public.trip_members
(trip_id, user_id) on delete set null (assignee_id)`. The column list matters: plain
  `SET NULL` would also null `trip_id`. The pgTAP guard in `05_membership.test.sql`
  requires every FK to `trip_members` to cascade or set null.
- **Assignee names and avatars:** `tripKeys.participants(tripId)` /
  `fetchParticipants` (`src/features/membership/participants.ts`); never query
  `profiles` directly (D43).
- **Membership changes:** `remove_member` / `leave_trip` delete the membership row, so
  the FK above unassigns tasks automatically; the removal and leave dialogs already say so.
- **Version conflicts (D44):** build the shared client conflict helpers here, with their
  first consumer (task title/description edits).
- **UI building blocks:** `Dialog` (details sheet), `DropdownMenu`, `ConfirmActionDialog`,
  `StatusPill`, `EmptyState`, `SectionCard`; sticky bars must stay opaque; axe checks use
  `e2e/support/a11y.ts` (`expectNoViolations` waits for a settled page).
- **Test helpers:** `tests/integration/helpers.ts` (`createAccount`, `sessionAs`,
  `realtimeClient`, `waitUntilBlocked`), `e2e/support/{trips,invites,a11y}.ts`.

### Acceptance criteria

- Two participants see each other's changes live.
- ~~Concurrent edits to the same text show a conflict dialog and never overwrite silently.~~
  (D46) Concurrent edits to different fields are all kept; the same field resolves to the
  last saved value.
- Removing a participant unassigns their tasks.
- Overdue status is computed in the trip's timezone.

### Required tests

- **Unit:** overdue and due-soon logic across timezones.
- **pgTAP:** only members have access; the assignee must be a participant; a revoked session
  is rejected.
- **E2E with two browsers:** in en and he, on mobile and desktop.

### Explicit exclusions

- Reminders and notifications.
- Recurring tasks.
- Due times (dates only).

## After implementation

_Not started._
