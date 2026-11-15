import { z } from "zod";

import { EQUIPMENT_CATEGORIES } from "@/domain/equipment-categories";
import { ALLOCATION_STATUSES } from "@/domain/group-progress";
import { normalizeText } from "@/features/trips/schemas";

/**
 * Group equipment validation shared by the UI (UX) and the server actions
 * (authoritative). The database enforces the same rules again. Messages are
 * translation keys under `equipment.validation`. Text limits count code points, as
 * Postgres char_length does.
 */
export const EQUIPMENT_LIMITS = {
  name: 200,
  customCategory: 40,
  notes: 2000,
  quantity: 9999,
  /** Participants one Save may change (the database refuses more). */
  changes: 50,
} as const;

export const EQUIPMENT_VALIDATION_KEYS = [
  "nameRequired",
  "nameTooLong",
  "customCategoryRequired",
  "customCategoryTooLong",
  "categoryInvalid",
  "notesTooLong",
  "quantityInvalid",
  "statusInvalid",
  "changesInvalid",
] as const;
export type EquipmentValidationKey = (typeof EQUIPMENT_VALIDATION_KEYS)[number];

const codePoints = (value: string) => [...value].length;

export const itemIdSchema = z.uuid();
export const allocationIdSchema = z.uuid();
export const templateIdSchema = z.uuid();
export const userIdSchema = z.uuid();

const name = z
  .string()
  .transform(normalizeText)
  .refine((value) => value.length > 0, { error: "nameRequired" })
  .refine((value) => codePoints(value) <= EQUIPMENT_LIMITS.name, {
    error: "nameTooLong",
  });

/** A built-in key, a custom label (user content), or none (D19). */
const category = z
  .discriminatedUnion(
    "kind",
    [
      z.strictObject({
        kind: z.literal("builtin"),
        key: z.enum(EQUIPMENT_CATEGORIES, { error: "categoryInvalid" }),
      }),
      z.strictObject({
        kind: z.literal("custom"),
        label: z
          .string()
          .transform(normalizeText)
          .refine((value) => value.length > 0, {
            error: "customCategoryRequired",
          })
          .refine(
            (value) => codePoints(value) <= EQUIPMENT_LIMITS.customCategory,
            { error: "customCategoryTooLong" },
          ),
      }),
    ],
    { error: "categoryInvalid" },
  )
  .nullable();

/** Empty or missing → null (no notes). */
const notes = z
  .string()
  .nullable()
  .transform((value) => {
    const text = value === null ? "" : normalizeText(value);
    return text === "" ? null : text;
  })
  .refine(
    (value) => value === null || codePoints(value) <= EQUIPMENT_LIMITS.notes,
    { error: "notesTooLong" },
  );

const quantityRequired = z
  .number({ error: "quantityInvalid" })
  .int({ error: "quantityInvalid" })
  .min(1, { error: "quantityInvalid" })
  .max(EQUIPMENT_LIMITS.quantity, { error: "quantityInvalid" });

/** A share: 0 (none) to the maximum. */
const shareQuantity = z
  .number({ error: "quantityInvalid" })
  .int({ error: "quantityInvalid" })
  .min(0, { error: "quantityInvalid" })
  .max(EQUIPMENT_LIMITS.quantity, { error: "quantityInvalid" });

export const allocationStatusSchema = z.enum(ALLOCATION_STATUSES, {
  error: "statusInvalid",
});

/** Quick add: a name and a required quantity; the category is optional. */
export const newItemSchema = z.object({
  name,
  quantityRequired: quantityRequired.default(1),
  category: category.default(null),
});

export type NewItemInput = z.input<typeof newItemSchema>;

/**
 * A save from the item sheet: only the fields the user changed (D49). The
 * required quantity travels with the value the user saw, so a stale one is refused
 * instead of silently overwriting someone else's change.
 */
export const itemPatchSchema = z
  .strictObject({
    name: name.optional(),
    category: category.optional(),
    notes: notes.optional(),
    quantityRequired: z
      .strictObject({ value: quantityRequired, expected: quantityRequired })
      .optional(),
  })
  .refine((patch) => Object.keys(patch).length > 0, { error: "empty" });

export type ItemPatchInput = z.input<typeof itemPatchSchema>;
export type ItemPatch = z.output<typeof itemPatchSchema>;
export type ItemField = keyof ItemPatch;

/** One Save of the item sheet (D50): every changed share with the quantity seen. */
export const allocationChangesSchema = z
  .array(
    z.strictObject({
      userId: userIdSchema,
      quantity: shareQuantity,
      expectedQuantity: shareQuantity,
    }),
    { error: "changesInvalid" },
  )
  .min(1, { error: "changesInvalid" })
  .max(EQUIPMENT_LIMITS.changes, { error: "changesInvalid" })
  .refine(
    (changes) =>
      new Set(changes.map((change) => change.userId)).size === changes.length,
    { error: "changesInvalid" },
  );

export type AllocationChangesInput = z.input<typeof allocationChangesSchema>;

export const transferSchema = z
  .strictObject({
    fromUserId: userIdSchema,
    toUserId: userIdSchema,
    quantity: quantityRequired,
  })
  .refine((transfer) => transfer.fromUserId !== transfer.toUserId, {
    error: "changesInvalid",
  });

export type TransferInput = z.input<typeof transferSchema>;

const templateItemIds = z
  .array(z.uuid({ error: "changesInvalid" }), { error: "changesInvalid" })
  .max(200, { error: "changesInvalid" })
  .refine((ids) => new Set(ids).size === ids.length, {
    error: "changesInvalid",
  });

/**
 * The template items the user kept in the preview (D52, D54): group items for the
 * shared list and personal items for the caller's own list. Either part may be
 * empty, not both.
 */
export const templateSelectionSchema = z
  .strictObject({ group: templateItemIds, personal: templateItemIds })
  .refine(
    (selection) => selection.group.length + selection.personal.length > 0,
    {
      error: "changesInvalid",
    },
  );

export type TemplateSelection = z.input<typeof templateSelectionSchema>;

/** Field rules shared with personal equipment (M6): same limits and messages. */
export {
  category as itemCategorySchema,
  name as itemNameSchema,
  notes as itemNotesSchema,
  quantityRequired as itemQuantitySchema,
};

/** Field → validation key, from a Zod error (the first issue per field wins). */
export function itemFieldErrors(
  error: z.ZodError,
): Partial<Record<ItemField, EquipmentValidationKey>> {
  const result: Partial<Record<ItemField, EquipmentValidationKey>> = {};
  for (const issue of error.issues) {
    const field = issue.path[0];
    if (typeof field === "string" && !(field in result)) {
      result[field as ItemField] = issue.message as EquipmentValidationKey;
    }
  }
  return result;
}
