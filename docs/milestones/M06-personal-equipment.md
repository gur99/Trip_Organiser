# M6 — Personal equipment

**Status:** 📋 Planned
**Depends on:** M5 (templates, categories)

## Before implementation

### Objectives

Each participant gets a private packing checklist per trip that nobody else can see,
including the Trip Owner.

### Product context

[PRD §7.1](../PRD.md). Decisions D2, D16, D17, D19, D20, D21.

### Scope

- **`personal_items` table:**
  - `user_id`, name, category key or custom label, quantity, status, notes and `version`.
  - Every policy is `user_id = (select private.current_user_id())`. INSERT also requires
    trip membership.
  - The FK `(trip_id, user_id)` → `trip_members` cascades, so leaving or removal deletes the
    items.
  - `user_id` is immutable.
  - **Never added to the Realtime publication.**
- **The Mine tab:**
  - 🔒 **Personal checklist** (private): quick-add, cycle status, edit and delete, and
    personal progress.
  - 👥 **Group items I'm bringing**: my allocations, with status toggles.
  - The header says no one else, including the trip owner, can see the checklist.
- **Personal template prompt** when the list is empty. The group section of the preview is
  off by default.
- **Sync:** refetch on focus and after every mutation (no Realtime).
- **No reads by anyone else:** no RPC, view or function reads `personal_items`, except the
  cascades and `apply_template`, which writes only the caller's own list.
- **Deletion dialog counts:** the trip-deletion dialog counts only the Owner's own personal
  items.

### Acceptance criteria

- A participant's personal items are visible and editable only by them.
- The Trip Owner cannot see them in any screen, query, count, Overview or network response.
- Leaving or being removed deletes that user's personal items for the trip.
- A template adds personal items only to the caller.

### Required tests

- **pgTAP privacy matrix:**
  - User B, including the trip Owner, gets 0 rows on SELECT and 0 affected rows on UPDATE
    and DELETE of A's items.
  - B can't insert an item with `user_id = A`.
  - Nobody can insert into a trip they aren't a member of.
  - `user_id` is immutable.
  - **`personal_items` is not in `pg_publication_tables`.**
  - Every view uses `security_invoker`.
  - A revoked session is rejected.
- **E2E:**
  - A adds "Passport". The Owner, B, browses every trip screen, and "Passport" never appears,
    either on screen or in any network payload.
  - The leave and remove warnings are correct, and the remove dialog never touches
    `personal_items`.

### Explicit exclusions

- Sharing personal items.
- Live cross-device sync of the personal list.

## After implementation

_Not started._
