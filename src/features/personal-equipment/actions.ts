"use server";

import { categoryColumns } from "@/domain/equipment-categories";
import type { EquipmentValidationKey } from "@/features/group-equipment/schemas";
import { tripIdSchema } from "@/features/trips/schemas";
import { endSessionIfRevoked, requireActiveUser } from "@/lib/auth/session";
import type { Database } from "@/lib/supabase/database.types";
import { createClient } from "@/lib/supabase/server";

import { type PersonalErrorKey, personalWriteError } from "./errors";
import {
  PERSONAL_ITEM_COLUMNS,
  type PersonalItem,
  toPersonalItem,
} from "./personal-equipment";
import {
  type NewPersonalItemInput,
  newPersonalItemSchema,
  personalFieldErrors,
  type PersonalItemField,
  type PersonalItemPatchInput,
  personalItemPatchSchema,
} from "./schemas";

/**
 * Personal equipment mutations (M6). Each participant manages only their own list
 * (D16): the database enforces it (every policy is user_id = current_user_id()),
 * and each write also filters on the caller's id. Results carry translation keys
 * (`personalEquipment.errors`, `equipment.validation`); callers keep their input on
 * failure. Raw database messages never reach the user.
 */

type PersonalFailure = {
  ok: false;
  errorKey: PersonalErrorKey;
  fieldErrors?: Partial<Record<PersonalItemField, EquipmentValidationKey>>;
};
export type PersonalItemResult =
  { ok: true; item: PersonalItem } | PersonalFailure;
export type PersonalDoneResult = { ok: true } | PersonalFailure;

type PersonalItemUpdate =
  Database["public"]["Tables"]["personal_items"]["Update"];

const isUuid = (...values: string[]) =>
  values.every((value) => tripIdSchema.safeParse(value).success);

/** A refused write: a revoked session ends here (cookies cleared, redirect). */
async function writeFailure(error: {
  code?: string;
  message?: string;
}): Promise<PersonalFailure> {
  await endSessionIfRevoked();
  return { ok: false, ...personalWriteError(error) };
}

/**
 * Nothing matched: the session ended (handled first), the caller is no longer a
 * participant, the trip's deletion has started (writes then match nothing), or the
 * item was deleted on another of the caller's devices. The trip row is read through
 * RLS, so only participants learn about a deletion.
 */
async function missingItem(tripId: string): Promise<PersonalFailure> {
  await endSessionIfRevoked();
  const supabase = await createClient();
  const { data } = await supabase
    .from("trips")
    .select("deletion_started_at")
    .eq("id", tripId)
    .maybeSingle();
  if (!data) return { ok: false, errorKey: "tripNotFound" };
  if (data.deletion_started_at) {
    return { ok: false, errorKey: "deletionInProgress" };
  }
  return { ok: false, errorKey: "itemNotFound" };
}

/** Quick add to the caller's own list. The owner is always the caller (database default). */
export async function createPersonalItem(
  tripId: string,
  input: NewPersonalItemInput,
): Promise<PersonalItemResult> {
  await requireActiveUser();
  if (!isUuid(tripId)) return { ok: false, errorKey: "tripNotFound" };
  const parsed = newPersonalItemSchema.safeParse(input);
  if (!parsed.success) {
    return {
      ok: false,
      errorKey: "invalid",
      fieldErrors: personalFieldErrors(parsed.error),
    };
  }

  const supabase = await createClient();
  const { data, error } = await supabase
    .from("personal_items")
    .insert({
      trip_id: tripId,
      name: parsed.data.name,
      quantity: parsed.data.quantity,
      ...categoryColumns(parsed.data.category),
    })
    .select(PERSONAL_ITEM_COLUMNS)
    .single();
  if (error) return writeFailure(error);
  return { ok: true, item: toPersonalItem(data) };
}

/**
 * Saves only the fields the user changed, the status included (the status cycle
 * and the item sheet both use this). Last write wins per field (D46, D53).
 */
export async function updatePersonalItem(
  tripId: string,
  itemId: string,
  patch: PersonalItemPatchInput,
): Promise<PersonalItemResult> {
  const user = await requireActiveUser();
  if (!isUuid(tripId, itemId)) return { ok: false, errorKey: "itemNotFound" };
  const parsed = personalItemPatchSchema.safeParse(patch);
  if (!parsed.success) {
    return {
      ok: false,
      errorKey: "invalid",
      fieldErrors: personalFieldErrors(parsed.error),
    };
  }

  const values = parsed.data;
  const changes: PersonalItemUpdate = {};
  if (values.name !== undefined) changes.name = values.name;
  // Category and custom label are one field: both columns, never both set.
  if (values.category !== undefined) {
    Object.assign(changes, categoryColumns(values.category));
  }
  if (values.quantity !== undefined) changes.quantity = values.quantity;
  if (values.status !== undefined) changes.status = values.status;
  if (values.notes !== undefined) changes.notes = values.notes;

  const supabase = await createClient();
  const { data, error } = await supabase
    .from("personal_items")
    .update(changes)
    .eq("id", itemId)
    .eq("trip_id", tripId)
    .eq("user_id", user.id)
    .select(PERSONAL_ITEM_COLUMNS);
  if (error) return writeFailure(error);
  if (data.length) return { ok: true, item: toPersonalItem(data[0]) };
  return missingItem(tripId);
}

/**
 * Deletes one of the caller's items. An item already deleted on another of their
 * devices counts as deleted; a trip the caller can no longer reach does not.
 */
export async function deletePersonalItem(
  tripId: string,
  itemId: string,
): Promise<PersonalDoneResult> {
  const user = await requireActiveUser();
  if (!isUuid(tripId, itemId)) return { ok: false, errorKey: "itemNotFound" };
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("personal_items")
    .delete()
    .eq("id", itemId)
    .eq("trip_id", tripId)
    .eq("user_id", user.id)
    .select("id");
  if (error) return writeFailure(error);
  if (!data.length) {
    const missing = await missingItem(tripId);
    return missing.errorKey === "itemNotFound" ? { ok: true } : missing;
  }
  return { ok: true };
}
