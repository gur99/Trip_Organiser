# M7 — Places and map

**Status:** 📋 Planned
**Depends on:** M4 (can run in parallel with M5/M6)

## Before implementation

### Objectives

Participants save the places that matter for a trip, find them through search or by
dropping a pin, and see them on a map.

### Product context

[PRD §8](../PRD.md). Decision D3.

### Scope

- **`places` table:**
  - Name, category (meeting point, destination, viewpoint, restaurant, accommodation,
    parking, attraction, or custom with a label).
  - `lat`/`lng` with range checks.
  - Address, notes, `source` (search or pin), `external_id` and `version`.
- **Map:**
  - MapLibre GL, **lazy-loaded** on the Map tab only.
  - MapTiler tiles, with label language following the user's locale.
  - Markers drawn as one GeoJSON layer.
- **Geocoding:**
  - MapTiler search behind `features/places/geocoding.ts`, so the provider can be swapped.
  - Uses an origin-restricted key.
- Place create, edit and delete.
- **Layout:** a bottom sheet that switches between list and map on phones, and a split view
  on larger screens.
- **The map container is always LTR** and is never mirrored. Map controls are placed on
  logical sides and their labels are localized.

### Dependencies

- Before starting, verify MapTiler's pricing and the terms for storing geocoding results.
- The owner provides the MapTiler key.

### Acceptance criteria

- Places can be saved by search and by pin.
- The map renders correctly in both directions without being mirrored.
- The list is a fully accessible alternative to the map.

### Required tests

- **E2E:** with mocked geocoding, in en and he, on mobile and desktop.
- **pgTAP:** only members have access; a revoked session is rejected.

### Explicit exclusions

- Route stops and the itinerary (M8).
- Routing.

## After implementation

_Not started._
