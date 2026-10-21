# M4 — Tasks

**Status:** ✅ Completed (merge commit `a68c967`, 2026-10-21)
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

### What was implemented

- **`public.tasks`:** title (1–200, trimmed, NFC), description (≤ 2000), due date (a
  calendar day in the trip's time zone), status `todo` / `in_progress` / `completed`,
  `completed_at` managed by a trigger, `version`, and an audit-only `created_by`. The
  assignee foreign key `(trip_id, assignee_id) → trip_members ON DELETE SET NULL
(assignee_id)` allows only participants of the same trip and unassigns a removed or
  leaving participant's tasks in the same transaction; the tasks stay.
- **Permissions:** every participant (Owner or Editor) reads, adds, edits, completes and
  deletes every task of the trip (RLS through `private.is_trip_member`, session-aware);
  explicit column grants; `service_role` for server code and fixtures.
- **Deletion safety (D47):** task writes are refused once permanent trip deletion has
  started (trigger with `FOR KEY SHARE` on the trip row); `delete_trip` still removes
  every task, and its retry behavior is unchanged.
- **Realtime (D41):** `trip_signals.tasks_version`, bumped by every task change;
  `TripLiveUpdates` refetches only the task list. `tasks` is never published.
- **Rules (D45):** due soon = today and the next two days, overdue = before today, both
  in the trip's zone; completed tasks are never highlighted. The checkbox completes a
  task and reopening returns it to To do; In progress is chosen in the sheet. Quick add
  assigns the current user in Mine and nobody in All.
- **Concurrent edits (D46):** the details sheet saves only the fields the user changed
  (one `UPDATE` of those columns, field-level last write wins, no locks, no conflict
  dialog). While a sheet is open, fields the user has not touched follow live changes.
  If the task is deleted elsewhere, the sheet says so, blocks saving and keeps the text.
- **Tasks screen:** All / Mine chips with counts (kept in `?view=`), summary line,
  quick add (Enter, focus stays, input kept on failure), Overdue / Open / Completed
  (collapsed) sections, rows with a 44 px checkbox, due label, In progress pill and
  assignee, the details sheet (title, notes, status tiles, assignee select, due date
  with Clear, delete with confirmation), empty states ("No tasks yet", "Nothing assigned
  to you", "All done"), toasts, English and Hebrew.
- **Accessibility:** focus follows a completed row or moves to its neighbour, returns to
  the row after closing the sheet, and to the heading after a deletion; the checkbox's
  name includes the task title; axe-clean in both languages on phone and desktop.
- **Shared UI:** `Checkbox` (`components/ui`), `ConfirmActionDialog` moved to
  `components/` (membership keeps a thin wrapper).

### Important architectural decisions

- **D45** task rules; **D46** field-level last write wins (supersedes the spec's
  conflict dialog, amends PRD §12 for tasks, defers D44's helpers); **D47** no task
  writes during permanent deletion.
- One index, `(trip_id, assignee_id)`, serves the list, the unassign-on-removal foreign
  key action and the deletion cascade (checked with `EXPLAIN ANALYZE` on 102,020 tasks;
  a removal took 1.6 ms). A status/due-date index was not added: the list reads all of a
  trip's tasks and groups them in the client.

### Files and modules changed

- Database: `supabase/migrations/20261020000000_tasks.sql`,
  `supabase/tests/database/06_tasks.test.sql`, publication guard in `05_membership.test.sql`.
- Domain: `src/domain/{task-due,field-changes}.ts` (+ tests), `trip-signals.ts`.
- Feature: `src/features/tasks/` (actions, schemas, errors, queries, tasks, hooks
  `use-task-mutations`, `use-trip-today`, `use-focus-keeper`, components `tasks-view`,
  `task-row`, `quick-add`, `task-sheet`, unit tests).
- Membership: `participants.ts` (`tripKeys.tasks`, `tasks_version`),
  `trip-live-updates.tsx`, `confirm-action-dialog.tsx` (wrapper).
- UI: `src/components/ui/checkbox.tsx`, `src/components/confirm-action-dialog.tsx`;
  route `src/app/(app)/trips/[tripId]/tasks/page.tsx`; messages (`tasks`).
- Tests: `tests/integration/tasks.test.ts`, `e2e/tasks.spec.ts`,
  `e2e/support/tasks.ts`; `membership.test.ts` payload keys include `tasks_version`.
- Docs: decisions D45–D47, PRD §12, architecture, security, this record, project status.

### Database changes

`task_status` enum, `tasks` table, index, RLS policies and grants; triggers
`tasks_guard_deletion`, `tasks_guard_row_update`, `tasks_set_completed_at`,
`tasks_bump_signal`; functions `private.guard_task_trip_deletion`,
`private.set_task_completed_at`; `trip_signals.tasks_version`; `service_role` may execute
`private.current_user_id()` (it returns null without a session).

### Tests executed and results

| Suite                      | Result                                                                                                                                                                         |
| -------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `npm run check`            | lint, types, format, i18n parity, logical CSS; 250 unit tests (33 new: due states across time zones, grouping, field changes, schemas, error mapping, signals)                 |
| `npm run db:test`          | 406 pgTAP (99 new in `06_tasks.test.sql`)                                                                                                                                      |
| `npm run test:integration` | 62 (14 new: real-token access, revoked session, assignee rule, field-level last write wins with two connections, assignment vs removal, writes vs deletion, Realtime payloads) |
| `npm run test:e2e`         | 245 passed (30 new in `e2e/tasks.spec.ts`, en/he × phone/desktop, two browsers); 11 skipped by design; 0 failed                                                                |
| `npm run build`            | passes                                                                                                                                                                         |

The E2E spec covers: live changes between two browsers; different fields edited at once
(both kept, including a save from a sheet that had not received the other change yet);
the same field (last save wins, no dialog); completion while someone edits title and due
date; deletion while a sheet is open; an assignment pending while the participant is
removed; removed participants' tasks becoming unassigned live; a participant removed
while viewing Tasks (sent away, then 404); overdue and due soon in the trip's zone from
two device zones; keyboard completion, sheet and dialog focus return, long titles and
notes at 320 px; offline catch-up; axe scans of every state.

Security teeth: each protection was disabled once and its test failed (RLS read,
insert, update and delete; the assignee key; the deletion guard; the signal, row-guard
and completion triggers; the column grants). Client teeth: sending whole rows from a
stale sheet, dropping the live merge, disabling focus keeping, computing "today" on the
device, and unwiring the tasks signal each made an E2E test fail.

### Known issues

- Two intermediate commits (`a11b98d`, `41cdf66`) do not build on their own (a staged
  file move landed in the earlier commit); every later commit and the PR head build.
  History was not rewritten (owner decision).
- Same-field edits are last write wins by design (D46): the earlier text is replaced
  without a warning.
- `created_by` (audit) has no index; it matters only for account deletion (M10).
- Local E2E runs can time out in unrelated flows when the workstation is short of
  memory (swap full); CI and quiet re-runs pass. No timeouts or retries were changed.
- Hebrew copy still needs a native-speaker review (M10).

### Git commits and pull requests

- Branch `feature/tasks` (kept on GitHub), PR #7 → merge commit `a68c967` on `main`
  (2026-10-21).
- Commits: `2f5f317` database, `48425ff` decisions D45–D47, `a11b98d` service-role
  insert fix, `41cdf66` domain and server, `9b1f000` Tasks screen, `094ea99` quick add
  and focus refinements, `ceebf85` E2E suite, `f28a5e0` completion record.
- CI: all three jobs green on the PR head `f28a5e0` (run 39616807247: lint/types/unit/
  build, pgTAP 406, integration 62, e2e 245 passed with no flaky retries). The E2E
  job's check stayed "pending" on GitHub for 20 minutes although its log showed every
  step complete; it was re-run once to get a definitive status (245 passed again).

### Completion status

✅ Completed: approved by the owner at Checkpoints A, B and C, merged with a merge
commit after green CI.

### Remaining work

- M5 (group equipment) and M7 (places) may start after approval, each in its own session.
  M5 should confirm whether its free-text fields need version checks (D44) or follow D46.
- M9 reuses `taskDueState` for the Overview's open / overdue / due-soon counts.
