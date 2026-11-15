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

## Handoff from M6

M6 (personal equipment, merged as `868da23`) built what the private card needs. Verify
it in the code before planning; this list is a starting point, not a plan.

- **Data:** `fetchPersonalItems(supabase, tripId, userId)` in
  `src/features/personal-equipment/personal-equipment.ts` (always filtered on the
  caller's id as well as RLS) and the private key `personalKeys.list(tripId)` =
  `['me', 'trip', id, 'personal-equipment']`, `staleTime: 0`, refetched on focus, never
  Realtime (D17), removed on `membership_ended`. Reuse that cache; never add a shared
  aggregate or a signal for it (D53).
- **Progress:** `personalProgress(items)` in `src/domain/personal-progress.ts` (packed
  items of all items, plus ready / not ready; `complete` only when every item is packed;
  an empty list has `total = 0`, so show an empty state, not 0% or 100%).
- **"Group items I'm bringing":** the caller's shares from the shared equipment list
  (`tripKeys.equipment`), as in `personal-equipment/components/bringing-section.tsx`;
  their count is kept apart from the checklist progress.
- **Deep links:** the Equipment page reads `?tab=group|mine` (`src/domain/equipment-tabs.ts`)
  and the Group filter `?filter=`.
- **Privacy test pattern:** `e2e/personal-equipment.spec.ts` records every request and
  response body and every Realtime frame of a browser context (`recordTraffic`) and
  searches them for a unique marker; reuse it for the two-user Overview E2E.

## After implementation

_Not started._
