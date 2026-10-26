import { readFileSync } from "node:fs";

import { describe, expect, it } from "vitest";

import { EQUIPMENT_LIMITS } from "@/features/group-equipment/schemas";
import en from "../../../messages/en.json";
import he from "../../../messages/he.json";

import { PERSONAL_ERROR_KEYS, personalWriteError } from "./errors";
import { personalKeys, toPersonalItem } from "./personal-equipment";
import {
  newPersonalItemSchema,
  personalFieldErrors,
  personalItemPatchSchema,
} from "./schemas";

const fieldErrorsOf = (result: {
  success: boolean;
  error?: Parameters<typeof personalFieldErrors>[0];
}) =>
  result.success || !result.error ? {} : personalFieldErrors(result.error);

describe("newPersonalItemSchema (quick add)", () => {
  it("normalizes the name and defaults to one, uncategorized", () => {
    expect(newPersonalItemSchema.parse({ name: "  Passport " })).toEqual({
      name: "Passport",
      quantity: 1,
      category: null,
    });
  });

  it("keeps Hebrew names and custom labels as typed (never translated)", () => {
    expect(
      newPersonalItemSchema.parse({
        name: "דרכון",
        category: { kind: "custom", label: "מסמכים שלי" },
      }),
    ).toMatchObject({
      name: "דרכון",
      category: { kind: "custom", label: "מסמכים שלי" },
    });
  });

  it("uses the group limits and messages", () => {
    expect(
      fieldErrorsOf(newPersonalItemSchema.safeParse({ name: " " })),
    ).toEqual({ name: "nameRequired" });
    expect(
      fieldErrorsOf(
        newPersonalItemSchema.safeParse({
          name: "x".repeat(EQUIPMENT_LIMITS.name + 1),
        }),
      ),
    ).toEqual({ name: "nameTooLong" });
    for (const quantity of [0, 10000, 1.5]) {
      expect(
        fieldErrorsOf(
          newPersonalItemSchema.safeParse({ name: "Socks", quantity }),
        ),
      ).toEqual({ quantity: "quantityInvalid" });
    }
    expect(
      fieldErrorsOf(
        newPersonalItemSchema.safeParse({
          name: "Socks",
          category: { kind: "builtin", key: "weapons" },
        }),
      ),
    ).toEqual({ category: "categoryInvalid" });
  });

  it("has no way to name another owner or trip", () => {
    expect(
      newPersonalItemSchema.parse({
        name: "Gift",
        userId: "22222222-2222-2222-2222-222222222222",
      } as never),
    ).not.toHaveProperty("userId");
  });
});

describe("personalItemPatchSchema (only changed fields)", () => {
  it("accepts any single field, the status included", () => {
    expect(personalItemPatchSchema.parse({ status: "packed" })).toEqual({
      status: "packed",
    });
    expect(personalItemPatchSchema.parse({ quantity: 3 })).toEqual({
      quantity: 3,
    });
    expect(personalItemPatchSchema.parse({ notes: "   " })).toEqual({
      notes: null,
    });
    expect(personalItemPatchSchema.parse({ category: null })).toEqual({
      category: null,
    });
  });

  it("refuses an empty patch, unknown fields and bad statuses", () => {
    expect(personalItemPatchSchema.safeParse({}).success).toBe(false);
    for (const field of ["userId", "user_id", "tripId", "trip_id", "version"]) {
      expect(
        personalItemPatchSchema.safeParse({ name: "x", [field]: "y" }).success,
      ).toBe(false);
    }
    expect(
      fieldErrorsOf(personalItemPatchSchema.safeParse({ status: "lost" })),
    ).toEqual({ status: "statusInvalid" });
  });
});

describe("personalWriteError", () => {
  it("maps the database's reasons to message keys, never raw text", () => {
    expect(
      personalWriteError({
        code: "55000",
        message: "trip_deletion_in_progress",
      }),
    ).toEqual({ errorKey: "deletionInProgress" });
    expect(
      personalWriteError({
        code: "42501",
        message:
          'new row violates row-level security policy for table "personal_items"',
      }),
    ).toEqual({ errorKey: "tripNotFound" });
    expect(personalWriteError({ code: "40P01" })).toEqual({
      errorKey: "tryAgain",
    });
    expect(personalWriteError({ code: "XX000", message: "boom" })).toEqual({
      errorKey: "unexpected",
    });
  });

  it("maps constraint violations to the field they belong to", () => {
    expect(
      personalWriteError({
        code: "23514",
        message:
          'new row for relation "personal_items" violates check constraint "personal_items_quantity_range"',
      }),
    ).toEqual({
      errorKey: "invalid",
      fieldErrors: { quantity: "quantityInvalid" },
    });
    expect(
      personalWriteError({
        code: "23514",
        message: 'violates check constraint "personal_items_one_category"',
      }),
    ).toEqual({
      errorKey: "invalid",
      fieldErrors: { category: "categoryInvalid" },
    });
  });

  it("has a message for every key in both languages", () => {
    for (const key of PERSONAL_ERROR_KEYS) {
      expect(en.personalEquipment.errors[key]).toBeTruthy();
      expect(he.personalEquipment.errors[key]).toBeTruthy();
    }
  });
});

describe("data layer", () => {
  it("keeps private cache keys apart from the shared trip keys", () => {
    expect(personalKeys.list("t1")).toEqual([
      "me",
      "trip",
      "t1",
      "personal-equipment",
    ]);
    expect(personalKeys.list("t1")[0]).not.toBe("trip");
  });

  it("maps a row without the owner's id", () => {
    const item = toPersonalItem({
      id: "i1",
      trip_id: "t1",
      name: "Passport",
      category: null,
      custom_category: "Papers",
      quantity: 1,
      status: "ready",
      notes: null,
      version: 2,
      created_at: "2026-10-26T10:00:00Z",
    });
    expect(item.category).toEqual({ kind: "custom", label: "Papers" });
    expect(item).not.toHaveProperty("userId");
  });

  it("every write filters on the caller's own id as well as RLS", () => {
    const source = readFileSync(
      "src/features/personal-equipment/actions.ts",
      "utf8",
    );
    const updatesAndDeletes = source.match(/\.(update|delete)\(/g) ?? [];
    const ownerFilters = source.match(/\.eq\("user_id", user\.id\)/g) ?? [];
    expect(updatesAndDeletes.length).toBeGreaterThan(0);
    expect(ownerFilters.length).toBe(updatesAndDeletes.length);
    expect(source).not.toMatch(/user_id:/);
  });
});
