# M9 — Overview and readiness

**Status:** 📋 Planned
**Depends on:** M4, M5, M6, M8

## Before implementation

### Objectives

A trip Overview that shows at a glance what is ready and what still needs doing, and links
straight to it.

### Product context

[PRD §10](../PRD.md). Journey D: two days before departure, see what is unresolved and fix
it.

### Scope

- **Data source:** the Overview is built from cached shared module queries plus the current
  user's own personal query. Progress is computed by the domain functions; there is **no**
  extra SQL aggregate.
- **Shared cards:**
  - Trip header: destination, dates, countdown in the trip's timezone, participants.
  - Group equipment: packed units out of required units, ready units, unassigned units, and
    item states.
  - Tasks: open, overdue and due soon.
  - Places and route: place count, and a summary of stops per day.
- **Private card, "🔒 My checklist":** the user's own personal progress, plus "Group items
  I'm bringing". It is visible only to that user.
- **Deep links:** each card links to its section pre-filtered (for example
  `equipment?tab=group&filter=unassigned`).
- **Empty states:** never show a misleading 0% or 100%.

### Acceptance criteria

- Group figures match the Group tab exactly.
- The "My checklist" card shows only the viewer's own data. Another participant viewing the
  same trip sees their own card, never the first user's.

### Required tests

- **Component tests:** run on fixtures.
- **Two-user E2E:** compare both users' Overviews.
- **E2E:** Journey D.

### Explicit exclusions

- Analytics.
- Notifications.

## After implementation

_Not started._
