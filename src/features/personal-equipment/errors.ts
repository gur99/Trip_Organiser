import type { EquipmentValidationKey } from "@/features/group-equipment/schemas";

import type { PersonalItemField } from "./schemas";

/**
 * Translation keys under `personalEquipment.errors`. A private list has its own
 * wording: nobody else can change or delete its items.
 */
export const PERSONAL_ERROR_KEYS = [
  "unexpected",
  "tripNotFound",
  "itemNotFound",
  "deletionInProgress",
  "invalid",
  "tryAgain",
] as const;
export type PersonalErrorKey = (typeof PERSONAL_ERROR_KEYS)[number];

/** Database constraint name → the field it belongs to (see the M6 migration). */
const CONSTRAINT_FIELDS: Record<
  string,
  { field: PersonalItemField; key: EquipmentValidationKey }
> = {
  personal_items_name_length: { field: "name", key: "nameTooLong" },
  personal_items_custom_category_length: {
    field: "category",
    key: "customCategoryTooLong",
  },
  personal_items_one_category: { field: "category", key: "categoryInvalid" },
  personal_items_notes_length: { field: "notes", key: "notesTooLong" },
  personal_items_quantity_range: { field: "quantity", key: "quantityInvalid" },
};

interface DatabaseError {
  code?: string;
  message?: string;
}

export type PersonalWriteError =
  | { errorKey: PersonalErrorKey }
  | {
      errorKey: "invalid";
      fieldErrors: Partial<Record<PersonalItemField, EquipmentValidationKey>>;
    };

/**
 * Maps a Postgres/PostgREST error from a personal-item write to a message key or a
 * field error. Raw database messages are never shown. A refusal by RLS or a grant
 * (42501) means the caller can no longer reach the trip; with D55 an outsider sees
 * exactly that for every trip.
 */
export function personalWriteError(error: DatabaseError): PersonalWriteError {
  const message = error.message ?? "";
  if (message === "trip_deletion_in_progress") {
    return { errorKey: "deletionInProgress" };
  }
  if (error.code === "40P01" || error.code === "40001") {
    return { errorKey: "tryAgain" };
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
  if (error.code === "42501" || error.code === "23503") {
    return { errorKey: "tripNotFound" };
  }
  return { errorKey: "unexpected" };
}
