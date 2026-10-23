# M5 — Starter template contents (proposal, Checkpoint 2)

**Status:** **approved** by the owner on 2026-10-23 with refinements (D52), and seeded by
`supabase/migrations/20261023000000_equipment_template_items.sql`. Refinements: Camping
"Dish soap and sponge" became **Dish soap** and **Sponge** (1 each) and "Trash bags" became
**Trash bag roll** (Beach day uses the same name, Checkpoint 3, so applying both
templates never adds it twice); Longer hike **Trowel** is `tools`; International vacation "Clothes for
each day" became **Clothing set**; Beach day **Beach towel** is `other`. Every group item
can be deselected in the preview (car rental documents and the satellite messenger are
suggestions, not requirements). The tables below are the original proposal; the
migration is the source of truth (47 group, 51 personal items).

## How templates behave (approved rules, PRD §7.3, D12, D19, D20)

- Item names are English and are inserted as user content: never translated ("Tent"
  stays "Tent" in a Hebrew UI). Template **titles** are translated (`equipment.templates`).
- Every item is tagged **group** (shared list, added in M5) or **personal** (only ever
  added to the caller's own private list; hidden in M5, applied from M6).
- Categories are the built-in keys (labels translated); quantities are **defaults** the
  group edits afterwards. Applying never assigns anyone: every group item starts
  Unassigned.
- Applying a template skips names the trip's list already has (trimmed, NFC,
  case-insensitive), so applying two templates never duplicates an identical name.

## Assumptions about group size

- Quantities are **fixed numbers, not computed from the trip's participant count**
  (the approved schema stores one `default_quantity` per item, and `apply_template`
  copies it).
- Group defaults are written for a **reference group of about four people**, the most
  common group trip. Items that clearly depend on the group size are marked
  **"per person"** or **"per 2 people"** in the _Scales with_ column; for other group
  sizes the group adjusts the required quantity after applying (one stepper per item).
- Personal items are per person by nature (each participant applies them to their own
  list in M6), so they never depend on the group size; their quantities are for one
  person.
- "Trip length" marks consumables whose sensible amount depends on the number of days.

## 1. Camping (`camping`) — 15 group, 11 personal

| Group item           | Category         | Default qty | Scales with             |
| -------------------- | ---------------- | ----------: | ----------------------- |
| Tent                 | shelter          |           2 | per 2 people (2-person) |
| Tarp                 | shelter          |           1 | —                       |
| Camp stove           | cooking          |           1 | —                       |
| Gas canister         | cooking          |           2 | trip length             |
| Cooking pot set      | cooking          |           1 | —                       |
| Lighter              | cooking          |           2 | — (one spare)           |
| Dish soap and sponge | cooking          |           1 | —                       |
| Cooler               | food_water       |           1 | —                       |
| Water container      | food_water       |           1 | group size, trip length |
| Camp chair           | other            |           4 | per person              |
| Folding table        | other            |           1 | —                       |
| Lantern              | electronics      |           2 | —                       |
| First-aid kit        | safety_first_aid |           1 | —                       |
| Multi-tool           | tools            |           1 | —                       |
| Trash bags           | other            |           1 | — (one pack)            |

| Personal item (M6)     | Category    | Default qty |
| ---------------------- | ----------- | ----------: |
| Sleeping bag           | sleeping    |           1 |
| Sleeping pad           | sleeping    |           1 |
| Pillow                 | sleeping    |           1 |
| Headlamp               | electronics |           1 |
| Warm layer             | clothing    |           1 |
| Rain jacket            | clothing    |           1 |
| Water bottle           | food_water  |           1 |
| Plate, cup and cutlery | cooking     |           1 |
| Toiletry kit           | toiletries  |           1 |
| Sunscreen              | toiletries  |           1 |
| Insect repellent       | toiletries  |           1 |

## 2. Day hike (`day_hike`) — 5 group, 8 personal

| Group item        | Category         | Default qty | Scales with |
| ----------------- | ---------------- | ----------: | ----------- |
| First-aid kit     | safety_first_aid |           1 | —           |
| Emergency blanket | safety_first_aid |           1 | —           |
| Trail map         | navigation       |           1 | —           |
| Power bank        | electronics      |           1 | —           |
| Snacks to share   | food_water       |           1 | group size  |

| Personal item (M6) | Category         | Default qty |
| ------------------ | ---------------- | ----------: |
| Daypack            | other            |           1 |
| Water bottle       | food_water       |           2 |
| Snacks             | food_water       |           1 |
| Hiking shoes       | clothing         |           1 |
| Sun hat            | clothing         |           1 |
| Rain jacket        | clothing         |           1 |
| Sunscreen          | toiletries       |           1 |
| Whistle            | safety_first_aid |           1 |

## 3. Longer hike (`long_hike`, multi-day) — 12 group, 13 personal

| Group item          | Category         | Default qty | Scales with             |
| ------------------- | ---------------- | ----------: | ----------------------- |
| Lightweight tent    | shelter          |           1 | per 2 people (2-person) |
| Backpacking stove   | cooking          |           1 | —                       |
| Gas canister        | cooking          |           2 | trip length             |
| Cook pot            | cooking          |           1 | —                       |
| Water filter        | food_water       |           1 | —                       |
| First-aid kit       | safety_first_aid |           1 | —                       |
| Map and compass     | navigation       |           1 | —                       |
| Satellite messenger | electronics      |           1 | —                       |
| Power bank          | electronics      |           1 | —                       |
| Repair kit          | tools            |           1 | —                       |
| Rope                | tools            |           1 | —                       |
| Trowel              | toiletries       |           1 | —                       |

| Personal item (M6) | Category         | Default qty |
| ------------------ | ---------------- | ----------: |
| Backpack           | other            |           1 |
| Sleeping bag       | sleeping         |           1 |
| Sleeping pad       | sleeping         |           1 |
| Headlamp           | electronics      |           1 |
| Rain jacket        | clothing         |           1 |
| Warm layer         | clothing         |           1 |
| Hiking boots       | clothing         |           1 |
| Hiking socks       | clothing         |           3 |
| Water bottle       | food_water       |           2 |
| Mug and spork      | cooking          |           1 |
| Toiletry kit       | toiletries       |           1 |
| Sunscreen          | toiletries       |           1 |
| Blister kit        | safety_first_aid |           1 |

## 4. International vacation (`international_vacation`) — 5 group, 11 personal

| Group item                  | Category         | Default qty | Scales with |
| --------------------------- | ---------------- | ----------: | ----------- |
| Accommodation confirmations | documents        |           1 | —           |
| Car rental documents        | documents        |           1 | —           |
| Guidebook or offline maps   | navigation       |           1 | —           |
| Travel power strip          | electronics      |           1 | —           |
| First-aid kit               | safety_first_aid |           1 | —           |

| Personal item (M6)       | Category         | Default qty |
| ------------------------ | ---------------- | ----------: |
| Passport                 | documents        |           1 |
| Travel insurance details | documents        |           1 |
| Cards and some cash      | documents        |           1 |
| Phone charger            | electronics      |           1 |
| Plug adapter             | electronics      |           1 |
| Clothes for each day     | clothing         |           1 |
| Walking shoes            | clothing         |           1 |
| Sunglasses               | clothing         |           1 |
| Day bag                  | other            |           1 |
| Toiletry kit             | toiletries       |           1 |
| Medications              | safety_first_aid |           1 |

## 5. Beach day (`beach`) — 9 group, 8 personal

| Group item        | Category         | Default qty | Scales with  |
| ----------------- | ---------------- | ----------: | ------------ |
| Beach umbrella    | shelter          |           1 | group size   |
| Beach mat         | other            |           2 | per 2 people |
| Beach chair       | other            |           4 | per person   |
| Cooler            | food_water       |           1 | —            |
| Water container   | food_water       |           1 | group size   |
| Bluetooth speaker | electronics      |           1 | —            |
| Beach games       | other            |           1 | —            |
| Trash bags        | other            |           1 | — (one pack) |
| First-aid kit     | safety_first_aid |           1 | —            |

| Personal item (M6) | Category   | Default qty |
| ------------------ | ---------- | ----------: |
| Swimsuit           | clothing   |           1 |
| Flip-flops         | clothing   |           1 |
| Sun hat            | clothing   |           1 |
| Sunglasses         | clothing   |           1 |
| Change of clothes  | clothing   |           1 |
| Beach towel        | toiletries |           1 |
| Sunscreen          | toiletries |           1 |
| Water bottle       | food_water |           1 |

**Totals:** 46 group items and 51 personal items.

## Items shared between templates

Identical names are skipped when a second template is applied to the same trip, so
these never appear twice in one list:

| Item                                             | Kind     | Templates                                    |
| ------------------------------------------------ | -------- | -------------------------------------------- |
| First-aid kit                                    | group    | all five                                     |
| Gas canister                                     | group    | Camping, Longer hike                         |
| Cooler                                           | group    | Camping, Beach day                           |
| Water container                                  | group    | Camping, Beach day                           |
| Trash bags                                       | group    | Camping, Beach day                           |
| Power bank                                       | group    | Day hike, Longer hike                        |
| Sunscreen                                        | personal | Camping, Day hike, Longer hike, Beach day    |
| Water bottle                                     | personal | Camping, Day hike, Longer hike, Beach day    |
| Rain jacket                                      | personal | Camping, Day hike, Longer hike               |
| Toiletry kit                                     | personal | Camping, Longer hike, International vacation |
| Sleeping bag, Sleeping pad, Headlamp, Warm layer | personal | Camping, Longer hike                         |
| Sun hat                                          | personal | Day hike, Beach day                          |
| Sunglasses                                       | personal | International vacation, Beach day            |

**Near-duplicates that would both be added** (different names for similar things):
Tent / Lightweight tent, Camp stove / Backpacking stove, Cooking pot set / Cook pot,
Hiking shoes / Hiking boots. They are intentionally different (car camping vs carrying
everything), but a trip that applies Camping and Longer hike gets both of each.

## Questionable defaults to review

1. **Group-size items at a fixed 4-person default:** Camp chair (4), Beach chair (4),
   Tent (2 two-person tents), Beach mat (2), Lightweight tent (1 = 2 people). A pair or
   a family of six must edit them after applying.
2. **Trip-length consumables:** Gas canister (2), Water container (1), Hiking socks (3).
3. **Vague or combined items:** "Snacks to share", "Dish soap and sponge",
   "Plate, cup and cutlery", "Clothes for each day" (quantity 1 reads oddly),
   "Cards and some cash".
4. **Not always relevant:** Car rental documents, Satellite messenger (costly and
   optional), Bluetooth speaker (some beaches restrict them), Beach umbrella (shared
   shade varies).
5. **Category choices:** Trowel → toiletries (it is for sanitation; could be tools),
   Beach towel → toiletries (could be other), Lighter → cooking (could be tools),
   Lantern/Headlamp → electronics.
6. **Sensitive personal items** (Passport, Medications) are fine: personal items are
   private to their owner even from the Trip Owner (D16) and never appear in shared
   views.

## Decisions for the owner

- **A. Approve the lists as they are**, or with edits (names, categories, quantities,
  removals, additions).
- **B. Participant-scaled defaults: decided (owner, 2026-10-23): fixed defaults** for a
  group of about four. They are editable starting suggestions, not mandatory values:
  after applying, anyone can change an item's required quantity (any value from 1 to
  9,999, never below what is already assigned; compare-and-set, D49).
