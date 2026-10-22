# M5 — Group equipment

**Status:** 🚧 In progress (branch `feature/group-equipment`)
**Depends on:** M4

## Before implementation

### Objectives

A fully collaborative equipment list where every item has a required quantity that is split
among participants, and readiness is never misleading.

### Product context

[PRD §7.2–7.3](../PRD.md). Decisions D2, D12, D16, D18, D19, D20.

### Scope

- **Tables:**
  - `group_items`: name, category key or custom label, `quantity_required ≥ 1`, notes,
    `version`.
  - `group_allocations`: `unique(item_id, user_id)`.
    - FK `(trip_id, user_id)` → `trip_members` with CASCADE.
    - Status is one of `not_ready`, `ready` or `packed`.
    - Clients can't INSERT or DELETE rows; they may UPDATE only the `status` column.
- **RPCs** that lock the item row first:
  - `set_allocation(item_id, user_id, quantity, expected_quantity)`
  - `transfer_allocation(item_id, from, to, quantity)`
  - A trigger re-checks the invariant as a safety net.
  - Raising the required quantity's assigned share resets the allocation's status to
    `not_ready` and returns `status_reset`.
  - Lowering `quantity_required` below the assigned total is rejected.
- **Item sheet:**
  - A bar showing Required, Assigned and Remaining.
  - A stepper for each participant, capped at the remaining quantity.
  - Quick actions: "I'll bring the rest", "Assign remaining to…", "Move N to…", "Remove".
    "Remove" asks for confirmation if the allocation is Ready or Packed.
- **Status:**
  - The status-reset warning appears before saving, and a toast after.
  - Any participant can cycle the status of any allocation.
- **List views:**
  - Derived item states: Unassigned, Partial, Not ready, Ready, Packed.
  - Group progress (`src/domain/group-progress.ts`).
  - Filters: Unassigned, Not packed.
- **Templates:**
  - Seeded templates with English item names.
  - A preview with separate Group and Personal sections and include toggles.
  - The personal part is wired up in M6.
- Realtime on both tables.
- Item names are rendered with `dir="auto"` and never translated.

### Acceptance criteria

- Examples A (4 = 2 + 1 + 1), B (4 = 4) and C (6 needed, 2 + 1 assigned, 3 remaining) can be
  built and show correctly.
- The tent example (A: 2 Packed, B: 2 Ready) shows **Ready**, with 2 of 4 packed.
- Over-allocation is impossible from the UI and from raw API calls.
- Transfers are atomic.
- Released quantity can be reassigned immediately.
- Any participant can set any allocation's status.
- "Tent" stays "Tent" in a Hebrew UI.

### Required tests

- **Unit:** exhaustive, property-style tests of progress and item states, including the
  examples above.
- **pgTAP:**
  - Assigning within the remaining quantity succeeds; assigning more fails.
  - Lowering the required quantity below the assigned total fails.
  - Assigning to a non-participant, or to a participant of another trip, is rejected by the
    FK.
  - Non-members are denied.
  - Raising an allocation resets its status.
  - A transfer keeps the total unchanged and deletes the source at 0.
  - Removing a member cascades their allocations.
  - Direct INSERT and DELETE are denied; UPDATE of `quantity` is denied while UPDATE of
    `status` is allowed.
  - A revoked session is rejected.
- **Concurrency, part 1 (deterministic):** the item lock blocks a second session. _Amended
  in M5 planning: the repo's two-connection Vitest pattern (`sessionAs` + `waitUntilBlocked`)
  replaces pgTAP + dblink, whose sessions cannot see pgTAP's uncommitted fixtures._
- **Concurrency, part 2 (Vitest integration, parallel clients):**
  - Races to claim the last units.
  - Stale `expected_quantity` values.
  - A transfer racing a reduction.
  - Item deletion during an operation.
  - Lowering the required quantity racing a claim.
  - Status changes racing quantity changes.
  - Removing a member during an assignment.
  - A soak test of 200 random operations across 5 clients: the total never exceeds the
    required quantity, there are zero deadlocks (40P01), and only the expected error codes
    appear.
- **UI:** the status-reset notice; the template preview's group/personal separation.
- **E2E:** Journeys A and B with two participants in two languages.

### Explicit exclusions

- Personal equipment (M6).
- User-saved templates.
- A "per-member" item mode.

## After implementation

_Not started._
