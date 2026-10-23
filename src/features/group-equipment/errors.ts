import type { EquipmentValidationKey, ItemField } from "./schemas";

/** Translation keys under `equipment.errors`. */
export const EQUIPMENT_ERROR_KEYS = [
  "unexpected",
  "tripNotFound",
  "itemNotFound",
  "deletionInProgress",
  "invalid",
  "exceedsRemaining",
  "allocationChanged",
  "requiredBelowAssigned",
  "quantityChanged",
  "insufficientSource",
  "notAParticipant",
  "templateNotFound",
  "tryAgain",
] as const;
export type EquipmentErrorKey = (typeof EQUIPMENT_ERROR_KEYS)[number];

/** Database constraint name → the field it belongs to (see the M5 migration). */
const CONSTRAINT_FIELDS: Record<
  string,
  { field: ItemField; key: EquipmentValidationKey }
> = {
  group_items_name_length: { field: "name", key: "nameTooLong" },
  group_items_custom_category_length: {
    field: "category",
    key: "customCategoryTooLong",
  },
  group_items_one_category: { field: "category", key: "categoryInvalid" },
  group_items_notes_length: { field: "notes", key: "notesTooLong" },
  group_items_quantity_range: {
    field: "quantityRequired",
    key: "quantityInvalid",
  },
};

/** Exceptions raised by the M5 functions and triggers (their message is the reason). */
const REASONS: Record<string, EquipmentErrorKey> = {
  trip_deletion_in_progress: "deletionInProgress",
  exceeds_remaining: "exceedsRemaining",
  allocation_changed: "allocationChanged",
  required_below_assigned: "requiredBelowAssigned",
  insufficient_source: "insufficientSource",
  not_a_participant: "notAParticipant",
  item_not_found: "itemNotFound",
  trip_not_found: "tripNotFound",
  template_not_found: "templateNotFound",
  invalid_changes: "invalid",
  invalid_transfer: "invalid",
  invalid_selection: "invalid",
};

interface DatabaseError {
  code?: string;
  message?: string;
}

export type EquipmentWriteError =
  | { errorKey: EquipmentErrorKey }
  | {
      errorKey: "invalid";
      fieldErrors: Partial<Record<ItemField, EquipmentValidationKey>>;
    };

/**
 * Maps a Postgres/PostgREST error from an equipment write to a message key or a
 * field error. Raw database messages are never shown to users. A deadlock or
 * serialization failure is safe to retry by hand (never automatically: quantity
 * changes are never retried for the user, D18).
 */
export function equipmentWriteError(error: DatabaseError): EquipmentWriteError {
  const message = error.message ?? "";
  const reason = REASONS[message];
  if (reason) return { errorKey: reason };
  if (error.code === "40P01" || error.code === "40001") {
    return { errorKey: "tryAgain" };
  }
  if (
    error.code === "23503" &&
    message.includes("group_allocations_user_is_participant")
  ) {
    return { errorKey: "notAParticipant" };
  }
  if (error.code === "23514") {
    for (const [constraint, { field, key }] of Object.entries(
      CONSTRAINT_FIELDS,
    )) {
      if (message.includes(constraint)) {
        return { errorKey: "invalid", fieldErrors: { [field]: key } };
      }
    }
  }
  if (error.code === "42501") return { errorKey: "tripNotFound" };
  return { errorKey: "unexpected" };
}
