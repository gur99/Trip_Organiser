import { describe, expect, it } from "vitest";

import {
  categoryColumns,
  categoryFromColumns,
  EQUIPMENT_CATEGORIES,
} from "@/domain/equipment-categories";
import { ALLOCATION_STATUSES, ITEM_STATES } from "@/domain/group-progress";
import en from "../../../messages/en.json";
import he from "../../../messages/he.json";

import { EQUIPMENT_ERROR_KEYS, equipmentWriteError } from "./errors";
import {
  allocationChangesSchema,
  EQUIPMENT_LIMITS,
  EQUIPMENT_VALIDATION_KEYS,
  itemFieldErrors,
  itemPatchSchema,
  newItemSchema,
  templateSelectionSchema,
  transferSchema,
} from "./schemas";

const a = "7a000000-0000-4000-8000-00000000000a";
const b = "7b000000-0000-4000-8000-00000000000b";

const fieldErrorsOf = (result: {
  success: boolean;
  error?: Parameters<typeof itemFieldErrors>[0];
}) => (result.success || !result.error ? {} : itemFieldErrors(result.error));

describe("newItemSchema (quick add)", () => {
  it("normalizes the name and defaults to 1 with no category", () => {
    expect(newItemSchema.parse({ name: "  Tent " })).toEqual({
      name: "Tent",
      quantityRequired: 1,
      category: null,
    });
  });

  it("keeps Hebrew names as typed (user content is never translated)", () => {
    expect(newItemSchema.parse({ name: "אוהל" }).name).toBe("אוהל");
  });

  it("rejects empty or too long names, counting code points", () => {
    expect(fieldErrorsOf(newItemSchema.safeParse({ name: "  " }))).toEqual({
      name: "nameRequired",
    });
    expect(
      fieldErrorsOf(
        newItemSchema.safeParse({
          name: "x".repeat(EQUIPMENT_LIMITS.name + 1),
        }),
      ),
    ).toEqual({ name: "nameTooLong" });
    expect(
      newItemSchema.safeParse({ name: "⛺".repeat(EQUIPMENT_LIMITS.name) })
        .success,
    ).toBe(true);
  });

  it("accepts quantities from 1 to 9999 only", () => {
    for (const quantityRequired of [0, -1, 1.5, 10000]) {
      expect(
        fieldErrorsOf(
          newItemSchema.safeParse({ name: "Tent", quantityRequired }),
        ),
      ).toEqual({ quantityRequired: "quantityInvalid" });
    }
    expect(
      newItemSchema.parse({ name: "Tent", quantityRequired: 9999 })
        .quantityRequired,
    ).toBe(9999);
  });

  it("takes a built-in or a custom category (D19)", () => {
    expect(
      newItemSchema.parse({
        name: "Tent",
        category: { kind: "builtin", key: "shelter" },
      }).category,
    ).toEqual({ kind: "builtin", key: "shelter" });
    expect(
      newItemSchema.parse({
        name: "Tent",
        category: { kind: "custom", label: " Evening gear " },
      }).category,
    ).toEqual({ kind: "custom", label: "Evening gear" });
    expect(
      fieldErrorsOf(
        newItemSchema.safeParse({
          name: "Tent",
          category: { kind: "builtin", key: "spaceship" },
        }),
      ),
    ).toEqual({ category: "categoryInvalid" });
    expect(
      fieldErrorsOf(
        newItemSchema.safeParse({
          name: "Tent",
          category: { kind: "custom", label: "x".repeat(41) },
        }),
      ),
    ).toEqual({ category: "customCategoryTooLong" });
  });
});

describe("itemPatchSchema (item sheet saves, D49)", () => {
  it("keeps only the fields that were sent", () => {
    expect(itemPatchSchema.parse({ notes: "Two of them" })).toEqual({
      notes: "Two of them",
    });
  });

  it("clears notes and the category with empty values", () => {
    expect(itemPatchSchema.parse({ notes: "  ", category: null })).toEqual({
      notes: null,
      category: null,
    });
  });

  it("needs the value the user saw with every required-quantity change", () => {
    expect(
      itemPatchSchema.parse({ quantityRequired: { value: 6, expected: 4 } }),
    ).toEqual({ quantityRequired: { value: 6, expected: 4 } });
    expect(
      itemPatchSchema.safeParse({ quantityRequired: { value: 6 } }).success,
    ).toBe(false);
  });

  it("refuses an empty patch and unknown fields", () => {
    expect(itemPatchSchema.safeParse({}).success).toBe(false);
    expect(itemPatchSchema.safeParse({ version: 3 }).success).toBe(false);
  });
});

describe("allocationChangesSchema (one Save, D50)", () => {
  it("accepts changed shares with the quantity seen", () => {
    expect(
      allocationChangesSchema.parse([
        { userId: a, quantity: 0, expectedQuantity: 2 },
        { userId: b, quantity: 3, expectedQuantity: 0 },
      ]),
    ).toHaveLength(2);
  });

  it("refuses empty, duplicate, negative, fractional or oversized changes", () => {
    const one = { userId: a, quantity: 1, expectedQuantity: 0 };
    for (const changes of [
      [],
      [one, one],
      [{ ...one, quantity: -1 }],
      [{ ...one, quantity: 1.5 }],
      [{ ...one, expectedQuantity: 10000 }],
      [{ userId: "not-a-uuid", quantity: 1, expectedQuantity: 0 }],
      Array.from({ length: 51 }, (_, n) => ({
        ...one,
        userId: `7a000000-0000-4000-8000-${String(n).padStart(12, "0")}`,
      })),
    ]) {
      expect(allocationChangesSchema.safeParse(changes).success).toBe(false);
    }
  });
});

describe("transferSchema", () => {
  it("moves at least 1 between two different people", () => {
    expect(
      transferSchema.safeParse({ fromUserId: a, toUserId: b, quantity: 1 })
        .success,
    ).toBe(true);
    expect(
      transferSchema.safeParse({ fromUserId: a, toUserId: a, quantity: 1 })
        .success,
    ).toBe(false);
    expect(
      transferSchema.safeParse({ fromUserId: a, toUserId: b, quantity: 0 })
        .success,
    ).toBe(false);
  });
});

describe("templateSelectionSchema (D52, D54)", () => {
  const valid = (group: string[], personal: string[]) =>
    templateSelectionSchema.safeParse({ group, personal }).success;

  it("takes distinct template item ids, at least one in total", () => {
    expect(valid([a, b], [])).toBe(true);
    expect(valid([], [a])).toBe(true);
    expect(valid([a], [b])).toBe(true);
    expect(valid([], [])).toBe(false);
    expect(valid([a, a], [])).toBe(false);
    expect(valid([], [b, b])).toBe(false);
    expect(valid(["x"], [])).toBe(false);
  });

  it("refuses more than 200 ids per part and unknown keys", () => {
    const many = Array.from(
      { length: 201 },
      (_, n) => `7a000000-0000-4000-8000-${String(n).padStart(12, "0")}`,
    );
    expect(valid(many, [])).toBe(false);
    expect(valid(many.slice(0, 200), many.slice(0, 200))).toBe(true);
    expect(
      templateSelectionSchema.safeParse({ group: [a], personal: [], all: true })
        .success,
    ).toBe(false);
  });
});

describe("categories", () => {
  it("map to exactly one database column", () => {
    expect(categoryColumns({ kind: "builtin", key: "tools" })).toEqual({
      category: "tools",
      custom_category: null,
    });
    expect(categoryColumns({ kind: "custom", label: "Kids" })).toEqual({
      category: null,
      custom_category: "Kids",
    });
    expect(categoryColumns(null)).toEqual({
      category: null,
      custom_category: null,
    });
  });

  it("round-trip from the columns", () => {
    expect(categoryFromColumns("tools", null)).toEqual({
      kind: "builtin",
      key: "tools",
    });
    expect(categoryFromColumns(null, "Kids")).toEqual({
      kind: "custom",
      label: "Kids",
    });
    expect(categoryFromColumns(null, null)).toBeNull();
  });
});

describe("equipmentWriteError", () => {
  it("maps every reason the database gives to a message key", () => {
    const cases: [string, string, string][] = [
      ["55000", "trip_deletion_in_progress", "deletionInProgress"],
      ["23514", "exceeds_remaining", "exceedsRemaining"],
      ["55000", "allocation_changed", "allocationChanged"],
      ["23514", "required_below_assigned", "requiredBelowAssigned"],
      ["22023", "insufficient_source", "insufficientSource"],
      ["23503", "not_a_participant", "notAParticipant"],
      ["P0002", "item_not_found", "itemNotFound"],
      ["P0002", "trip_not_found", "tripNotFound"],
      ["P0002", "template_not_found", "templateNotFound"],
      ["22023", "invalid_changes", "invalid"],
      ["22023", "invalid_transfer", "invalid"],
      ["22023", "invalid_selection", "invalid"],
    ];
    for (const [code, message, errorKey] of cases) {
      expect(equipmentWriteError({ code, message })).toEqual({ errorKey });
    }
  });

  it("offers a manual retry for deadlocks and serialization failures", () => {
    expect(
      equipmentWriteError({ code: "40P01", message: "deadlock detected" }),
    ).toEqual({ errorKey: "tryAgain" });
    expect(equipmentWriteError({ code: "40001", message: "x" })).toEqual({
      errorKey: "tryAgain",
    });
  });

  it("maps constraint violations to the field they belong to", () => {
    expect(
      equipmentWriteError({
        code: "23514",
        message:
          'new row for relation "group_items" violates check constraint "group_items_name_length"',
      }),
    ).toEqual({ errorKey: "invalid", fieldErrors: { name: "nameTooLong" } });
    expect(
      equipmentWriteError({
        code: "23514",
        message: 'violates check constraint "group_items_quantity_range"',
      }),
    ).toEqual({
      errorKey: "invalid",
      fieldErrors: { quantityRequired: "quantityInvalid" },
    });
  });

  it("maps the participant foreign key, refused policies and anything else", () => {
    expect(
      equipmentWriteError({
        code: "23503",
        message:
          'violates foreign key constraint "group_allocations_user_is_participant"',
      }),
    ).toEqual({ errorKey: "notAParticipant" });
    expect(
      equipmentWriteError({ code: "42501", message: "permission denied" }),
    ).toEqual({ errorKey: "tripNotFound" });
    expect(equipmentWriteError({ code: "XX000", message: "boom" })).toEqual({
      errorKey: "unexpected",
    });
  });
});

describe("messages", () => {
  it("translate every key the equipment code can produce, in both languages", () => {
    for (const messages of [en.equipment, he.equipment]) {
      expect(Object.keys(messages.errors).sort()).toEqual(
        [...EQUIPMENT_ERROR_KEYS].sort(),
      );
      expect(Object.keys(messages.validation).sort()).toEqual(
        [...EQUIPMENT_VALIDATION_KEYS].sort(),
      );
      expect(Object.keys(messages.categories).sort()).toEqual(
        [...EQUIPMENT_CATEGORIES, "none"].sort(),
      );
      expect(Object.keys(messages.status).sort()).toEqual(
        [...ALLOCATION_STATUSES].sort(),
      );
      expect(Object.keys(messages.state).sort()).toEqual(
        [...ITEM_STATES].sort(),
      );
      expect(Object.keys(messages.templates).sort()).toEqual([
        "beach",
        "camping",
        "day_hike",
        "international_vacation",
        "long_hike",
      ]);
    }
  });
});
