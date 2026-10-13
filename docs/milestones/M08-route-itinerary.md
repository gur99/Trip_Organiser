# M8 — Route and itinerary

**Status:** 📋 Planned
**Depends on:** M7

## Before implementation

### Objectives

Participants turn saved places into an ordered route, day by day, that is easy to follow on
a phone during the trip.

### Product context

[PRD §8](../PRD.md). Decisions D4, D14.

### Scope

- **`route_stops` table:**
  - `place_id`: FK `(place_id, trip_id)` → `places`, with CASCADE.
  - `day_date`, where null means Unscheduled.
  - `position`, `start_time` and `notes`.
  - A place can appear as several stops.
- `reorder_stops(trip_id, day_date, ordered_ids[])`: a single-statement reorder.
- **Itinerary view:** only days that have stops are shown, plus Unscheduled, plus a date
  picker that reaches any trip day. This keeps long trips fast (D14).
- **Reordering:** dnd-kit drag-and-drop, plus "Move up/down" and "Move to day…" actions that
  work from the keyboard.
- **Route on the map:**
  - Numbered markers and dashed lines for the selected day.
  - A **persistent legend:** "Lines show the planned order of stops, not actual driving or
    walking routes".
  - A banner repeating the legend on the first visit.
  - **No distances, durations or ETAs.**
- **Navigation:** "Navigate" (to the stop) and "Directions from previous stop" open Google
  Maps or Waze.
- **When trip dates change**, stops outside the new range move to Unscheduled and a warning
  is shown.

### Acceptance criteria

- Journey C works on a phone.
- Reordering works from the keyboard.
- The legend is always visible.
- No distances or times appear anywhere.
- A 400-day trip with stops on 10 days renders 10 day sections plus Unscheduled.

### Required tests

- **Unit:** day bucketing and the out-of-range handling.
- **pgTAP:** reorder is atomic; only members have access; a revoked session is rejected.
- **E2E:** reorder in RTL; the legend is present; a long trip renders correctly.

### Explicit exclusions

- Real road geometry.
- Route optimization.
- Travel times.

## After implementation

_Not started._
