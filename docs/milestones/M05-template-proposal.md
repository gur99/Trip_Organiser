# M5 — Starter template contents (proposal, Checkpoint 2)

**Status:** proposed, **waiting for the owner's approval**. Nothing below is seeded yet;
the migration only creates the five template rows. After approval the items are added
by a seed migration and this file is folded into the M5 record.

Rules applied (PRD §7.3, D12, D19, D20):

- Item names are English and are inserted as user content (never translated; "Tent"
  stays "Tent" in a Hebrew UI). Template titles are translated (`equipment.templates`).
- Every item is tagged **group** (shared list, added in M5) or **personal** (only ever
  added to the caller's own private list; shown and applied from M6).
- Categories are the built-in keys; quantities are defaults the group adjusts.
- Applying a template skips names the trip's list already has (case-insensitive).

## 1. Camping (`camping`)

| Group item           | Category         | Qty |
| -------------------- | ---------------- | --: |
| Tent                 | shelter          |   2 |
| Tarp                 | shelter          |   1 |
| Camp stove           | cooking          |   1 |
| Gas canister         | cooking          |   2 |
| Cooking pot set      | cooking          |   1 |
| Lighter              | cooking          |   2 |
| Dish soap and sponge | cooking          |   1 |
| Cooler               | food_water       |   1 |
| Water container      | food_water       |   1 |
| Camp chair           | other            |   4 |
| Folding table        | other            |   1 |
| Lantern              | electronics      |   2 |
| First-aid kit        | safety_first_aid |   1 |
| Multi-tool           | tools            |   1 |
| Trash bags           | other            |   1 |

| Personal item (M6)     | Category    | Qty |
| ---------------------- | ----------- | --: |
| Sleeping bag           | sleeping    |   1 |
| Sleeping pad           | sleeping    |   1 |
| Pillow                 | sleeping    |   1 |
| Headlamp               | electronics |   1 |
| Warm layer             | clothing    |   1 |
| Rain jacket            | clothing    |   1 |
| Water bottle           | food_water  |   1 |
| Plate, cup and cutlery | cooking     |   1 |
| Toiletry kit           | toiletries  |   1 |
| Sunscreen              | toiletries  |   1 |
| Insect repellent       | toiletries  |   1 |

## 2. Day hike (`day_hike`)

| Group item        | Category         | Qty |
| ----------------- | ---------------- | --: |
| First-aid kit     | safety_first_aid |   1 |
| Emergency blanket | safety_first_aid |   1 |
| Trail map         | navigation       |   1 |
| Power bank        | electronics      |   1 |
| Snacks to share   | food_water       |   1 |

| Personal item (M6) | Category         | Qty |
| ------------------ | ---------------- | --: |
| Daypack            | other            |   1 |
| Water bottle       | food_water       |   2 |
| Snacks             | food_water       |   1 |
| Hiking shoes       | clothing         |   1 |
| Sun hat            | clothing         |   1 |
| Rain jacket        | clothing         |   1 |
| Sunscreen          | toiletries       |   1 |
| Whistle            | safety_first_aid |   1 |

## 3. Longer hike (`long_hike`, multi-day)

| Group item          | Category         | Qty |
| ------------------- | ---------------- | --: |
| Lightweight tent    | shelter          |   1 |
| Backpacking stove   | cooking          |   1 |
| Gas canister        | cooking          |   2 |
| Cook pot            | cooking          |   1 |
| Water filter        | food_water       |   1 |
| First-aid kit       | safety_first_aid |   1 |
| Map and compass     | navigation       |   1 |
| Satellite messenger | electronics      |   1 |
| Power bank          | electronics      |   1 |
| Repair kit          | tools            |   1 |
| Rope                | tools            |   1 |
| Trowel              | toiletries       |   1 |

| Personal item (M6) | Category         | Qty |
| ------------------ | ---------------- | --: |
| Backpack           | other            |   1 |
| Sleeping bag       | sleeping         |   1 |
| Sleeping pad       | sleeping         |   1 |
| Headlamp           | electronics      |   1 |
| Rain jacket        | clothing         |   1 |
| Warm layer         | clothing         |   1 |
| Hiking boots       | clothing         |   1 |
| Hiking socks       | clothing         |   3 |
| Water bottle       | food_water       |   2 |
| Mug and spork      | cooking          |   1 |
| Toiletry kit       | toiletries       |   1 |
| Sunscreen          | toiletries       |   1 |
| Blister kit        | safety_first_aid |   1 |

## 4. International vacation (`international_vacation`)

| Group item                  | Category         | Qty |
| --------------------------- | ---------------- | --: |
| Accommodation confirmations | documents        |   1 |
| Car rental documents        | documents        |   1 |
| Guidebook or offline maps   | navigation       |   1 |
| Travel power strip          | electronics      |   1 |
| First-aid kit               | safety_first_aid |   1 |

| Personal item (M6)       | Category         | Qty |
| ------------------------ | ---------------- | --: |
| Passport                 | documents        |   1 |
| Travel insurance details | documents        |   1 |
| Cards and some cash      | documents        |   1 |
| Phone charger            | electronics      |   1 |
| Plug adapter             | electronics      |   1 |
| Clothes for each day     | clothing         |   1 |
| Walking shoes            | clothing         |   1 |
| Sunglasses               | clothing         |   1 |
| Day bag                  | other            |   1 |
| Toiletry kit             | toiletries       |   1 |
| Medications              | safety_first_aid |   1 |

## 5. Beach day (`beach`)

| Group item        | Category         | Qty |
| ----------------- | ---------------- | --: |
| Beach umbrella    | shelter          |   1 |
| Beach mat         | other            |   2 |
| Beach chair       | other            |   4 |
| Cooler            | food_water       |   1 |
| Water container   | food_water       |   1 |
| Bluetooth speaker | electronics      |   1 |
| Beach games       | other            |   1 |
| Trash bags        | other            |   1 |
| First-aid kit     | safety_first_aid |   1 |

| Personal item (M6) | Category   | Qty |
| ------------------ | ---------- | --: |
| Swimsuit           | clothing   |   1 |
| Flip-flops         | clothing   |   1 |
| Sun hat            | clothing   |   1 |
| Sunglasses         | clothing   |   1 |
| Change of clothes  | clothing   |   1 |
| Beach towel        | toiletries |   1 |
| Sunscreen          | toiletries |   1 |
| Water bottle       | food_water |   1 |

**Totals:** 46 group items and 51 personal items across the five templates.
