import { z } from "zod";

import { PERSONAL_STATUSES } from "@/domain/personal-progress";
import {
  type EquipmentValidationKey,
  itemCategorySchema,
  itemNameSchema,
  itemNotesSchema,
  itemQuantitySchema,
} from "@/features/group-equipment/schemas";

/**
 * Personal equipment validation shared by the UI (UX) and the server actions
 * (authoritative). The database enforces the same rules again. The field rules and
 * messages are the group ones (`equipment.validation`): same limits, same words.
 */

export const personalItemIdSchema = z.uuid();

export const personalStatusSchema = z.enum(PERSONAL_STATUSES, {
  error: "statusInvalid",
});

/** Quick add: a name, optionally a quantity and a category. Starts Not ready. */
export const newPersonalItemSchema = z.object({
  name: itemNameSchema,
  quantity: itemQuantitySchema.default(1),
  category: itemCategorySchema.default(null),
});

export type NewPersonalItemInput = z.input<typeof newPersonalItemSchema>;

/**
 * A save: only the fields the user changed (D46, D53). Nobody else can edit the
 * list, so every field, the quantity included, is last write wins between the
 * owner's own devices.
 */
export const personalItemPatchSchema = z
  .strictObject({
    name: itemNameSchema.optional(),
    category: itemCategorySchema.optional(),
    quantity: itemQuantitySchema.optional(),
    status: personalStatusSchema.optional(),
    notes: itemNotesSchema.optional(),
  })
  .refine((patch) => Object.keys(patch).length > 0, { error: "empty" });

export type PersonalItemPatchInput = z.input<typeof personalItemPatchSchema>;
export type PersonalItemPatch = z.output<typeof personalItemPatchSchema>;
export type PersonalItemField = keyof PersonalItemPatch;

/** Field → validation key, from a Zod error (the first issue per field wins). */
export function personalFieldErrors(
  error: z.ZodError,
): Partial<Record<PersonalItemField, EquipmentValidationKey>> {
  const result: Partial<Record<PersonalItemField, EquipmentValidationKey>> = {};
  for (const issue of error.issues) {
    const field = issue.path[0];
    if (typeof field === "string" && !(field in result)) {
      result[field as PersonalItemField] =
        issue.message as EquipmentValidationKey;
    }
  }
  return result;
}
