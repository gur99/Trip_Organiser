# M4 — Tasks

**Status:** 📋 Planned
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
- A conflict dialog for concurrent text edits.

### Acceptance criteria

- Two participants see each other's changes live.
- Concurrent edits to the same text show a conflict dialog and never overwrite silently.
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
