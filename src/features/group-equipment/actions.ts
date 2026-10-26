"use server";

import type { AllocationChange } from "@/domain/allocation-draft";
import { categoryColumns } from "@/domain/equipment-categories";
import type { AllocationStatus } from "@/domain/group-progress";
import { tripIdSchema } from "@/features/trips/schemas";
import { endSessionIfRevoked, requireActiveUser } from "@/lib/auth/session";
import type { Database } from "@/lib/supabase/database.types";
import { createClient } from "@/lib/supabase/server";

import { type GroupItem, ITEM_COLUMNS, toGroupItem } from "./equipment";
import { type EquipmentErrorKey, equipmentWriteError } from "./errors";
import {
  allocationChangesSchema,
  allocationIdSchema,
  allocationStatusSchema,
  type EquipmentValidationKey,
  type ItemField,
  itemFieldErrors,
  type ItemPatchInput,
  itemPatchSchema,
  type NewItemInput,
  newItemSchema,
  templateIdSchema,
  templateSelectionSchema,
  type TransferInput,
  transferSchema,
} from "./schemas";

/**
 * Group equipment mutations (M5). Every participant may change every item, share
 * and status of their trip; the database enforces membership (RLS), the quantity
 * invariant and lock order (D18, D51) and the deletion guard. Quantity changes are
 * never retried for the user. Callers keep their own input (and their assignment
 * draft) on failure; messages are translation keys under `equipment.errors` /
 * `equipment.validation`.
 */

type EquipmentFailure = {
  ok: false;
  errorKey: EquipmentErrorKey;
  fieldErrors?: Partial<Record<ItemField, EquipmentValidationKey>>;
};
export type ItemResult = { ok: true; item: GroupItem } | EquipmentFailure;
export type EquipmentDoneResult = { ok: true } | EquipmentFailure;
/** statusReset: participants whose Ready/Packed share grew and is Not ready again. */
export type AllocationResult =
  { ok: true; statusReset: string[] } | EquipmentFailure;
/** added / skipped: the shared list; personalAdded / personalSkipped: the caller's own. */
export type TemplateResult =
  | {
      ok: true;
      added: number;
      skipped: number;
      personalAdded: number;
      personalSkipped: number;
    }
  | EquipmentFailure;

type ItemUpdate = Database["public"]["Tables"]["group_items"]["Update"];

const isUuid = (...values: string[]) =>
  values.every((value) => tripIdSchema.safeParse(value).success);

/** A refused write: a revoked session ends here (cookies cleared, redirect). */
async function writeFailure(error: {
  code?: string;
  message?: string;
}): Promise<EquipmentFailure> {
  await endSessionIfRevoked();
  return { ok: false, ...equipmentWriteError(error) };
}

/**
 * Nothing matched: the session ended (handled first), the caller is no longer a
 * participant, the trip's deletion has started (updates then match nothing), or
 * the item was deleted by someone else.
 */
async function missingItem(tripId: string): Promise<EquipmentFailure> {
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

/** Quick add: a name, a required quantity and optionally a category. */
export async function createItem(
  tripId: string,
  input: NewItemInput,
): Promise<ItemResult> {
  await requireActiveUser();
  if (!isUuid(tripId)) return { ok: false, errorKey: "tripNotFound" };
  const parsed = newItemSchema.safeParse(input);
  if (!parsed.success) {
    return {
      ok: false,
      errorKey: "invalid",
      fieldErrors: itemFieldErrors(parsed.error),
    };
  }

  const supabase = await createClient();
  const { data, error } = await supabase
    .from("group_items")
    .insert({
      trip_id: tripId,
      name: parsed.data.name,
      quantity_required: parsed.data.quantityRequired,
      ...categoryColumns(parsed.data.category),
    })
    .select(ITEM_COLUMNS)
    .single();
  if (error) return writeFailure(error);
  return { ok: true, item: toGroupItem(data) };
}

/**
 * Saves only the fields the user changed (D49): name, category and notes are last
 * write wins per field. A required-quantity change is saved only while the stored
 * value is still the one the user saw; otherwise nothing is saved and the caller
 * gets quantityChanged (and keeps the input).
 */
export async function updateItem(
  tripId: string,
  itemId: string,
  patch: ItemPatchInput,
): Promise<ItemResult> {
  await requireActiveUser();
  if (!isUuid(tripId, itemId)) return { ok: false, errorKey: "itemNotFound" };
  const parsed = itemPatchSchema.safeParse(patch);
  if (!parsed.success) {
    return {
      ok: false,
      errorKey: "invalid",
      fieldErrors: itemFieldErrors(parsed.error),
    };
  }

  const values = parsed.data;
  const changes: ItemUpdate = {};
  if (values.name !== undefined) changes.name = values.name;
  // Category and custom label are one field: both columns, so concurrent changes
  // never leave both set.
  if (values.category !== undefined) {
    Object.assign(changes, categoryColumns(values.category));
  }
  if (values.notes !== undefined) changes.notes = values.notes;
  if (values.quantityRequired !== undefined) {
    changes.quantity_required = values.quantityRequired.value;
  }

  const supabase = await createClient();
  let query = supabase
    .from("group_items")
    .update(changes)
    .eq("id", itemId)
    .eq("trip_id", tripId);
  if (values.quantityRequired !== undefined) {
    query = query.eq("quantity_required", values.quantityRequired.expected);
  }
  const { data, error } = await query.select(ITEM_COLUMNS);
  if (error) return writeFailure(error);
  if (data.length) return { ok: true, item: toGroupItem(data[0]) };

  if (values.quantityRequired !== undefined) {
    const { data: current } = await supabase
      .from("group_items")
      .select("quantity_required")
      .eq("id", itemId)
      .maybeSingle();
    if (
      current &&
      current.quantity_required !== values.quantityRequired.expected
    ) {
      return { ok: false, errorKey: "quantityChanged" };
    }
  }
  return missingItem(tripId);
}

/**
 * Deletes an item and its shares (any participant). An item someone else already
 * deleted counts as deleted; a trip the caller can no longer reach does not.
 */
export async function deleteItem(
  tripId: string,
  itemId: string,
): Promise<EquipmentDoneResult> {
  await requireActiveUser();
  if (!isUuid(tripId, itemId)) return { ok: false, errorKey: "itemNotFound" };
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("group_items")
    .delete()
    .eq("id", itemId)
    .eq("trip_id", tripId)
    .select("id");
  if (error) return writeFailure(error);
  if (!data.length) {
    const missing = await missingItem(tripId);
    return missing.errorKey === "itemNotFound" ? { ok: true } : missing;
  }
  return { ok: true };
}

/**
 * Sets the preparation status of anyone's share (PRD §7.2). Conditional on the share
 * version the user saw: if its quantity changed meanwhile (which may have reset the
 * status), nothing is saved and the caller gets allocationChanged.
 */
export async function setAllocationStatus(
  tripId: string,
  allocationId: string,
  status: AllocationStatus,
  expectedVersion: number,
): Promise<EquipmentDoneResult> {
  await requireActiveUser();
  if (
    !isUuid(tripId) ||
    !allocationIdSchema.safeParse(allocationId).success ||
    !allocationStatusSchema.safeParse(status).success ||
    !Number.isInteger(expectedVersion)
  ) {
    return { ok: false, errorKey: "invalid" };
  }
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("group_allocations")
    .update({ status })
    .eq("id", allocationId)
    .eq("trip_id", tripId)
    .eq("version", expectedVersion)
    .select("id");
  if (error) return writeFailure(error);
  if (data.length) return { ok: true };

  const { data: current } = await supabase
    .from("group_allocations")
    .select("version")
    .eq("id", allocationId)
    .maybeSingle();
  // Still there with another version: its quantity changed. Same version: nothing
  // matched for another reason (session, membership, deletion under way).
  if (current && current.version !== expectedVersion) {
    return { ok: false, errorKey: "allocationChanged" };
  }
  return missingItem(tripId);
}

/** The item sheet's Save (D50): every changed share at once, all or nothing. */
export async function saveAllocations(
  tripId: string,
  itemId: string,
  changes: AllocationChange[],
): Promise<AllocationResult> {
  await requireActiveUser();
  if (!isUuid(tripId, itemId)) return { ok: false, errorKey: "itemNotFound" };
  const parsed = allocationChangesSchema.safeParse(changes);
  if (!parsed.success) return { ok: false, errorKey: "invalid" };

  const supabase = await createClient();
  const { data, error } = await supabase.rpc("set_allocations", {
    p_item_id: itemId,
    p_changes: parsed.data.map((change) => ({
      user_id: change.userId,
      quantity: change.quantity,
      expected_quantity: change.expectedQuantity,
    })),
  });
  if (error) return writeFailure(error);
  return { ok: true, statusReset: data.map((row) => row.user_id) };
}

/** Quick actions: "I'll bring the rest", "Assign remaining to…", "Remove". */
export async function setAllocation(
  tripId: string,
  itemId: string,
  change: AllocationChange,
): Promise<AllocationResult> {
  await requireActiveUser();
  if (!isUuid(tripId, itemId)) return { ok: false, errorKey: "itemNotFound" };
  const parsed = allocationChangesSchema.safeParse([change]);
  if (!parsed.success) return { ok: false, errorKey: "invalid" };
  const [valid] = parsed.data;

  const supabase = await createClient();
  const { data, error } = await supabase.rpc("set_allocation", {
    p_item_id: itemId,
    p_user_id: valid.userId,
    p_quantity: valid.quantity,
    p_expected_quantity: valid.expectedQuantity,
  });
  if (error) return writeFailure(error);
  return {
    ok: true,
    statusReset: data === "status_reset" ? [valid.userId] : [],
  };
}

/** "Move N to…": part of one share to another participant, atomically. */
export async function transferAllocation(
  tripId: string,
  itemId: string,
  input: TransferInput,
): Promise<AllocationResult> {
  await requireActiveUser();
  if (!isUuid(tripId, itemId)) return { ok: false, errorKey: "itemNotFound" };
  const parsed = transferSchema.safeParse(input);
  if (!parsed.success) return { ok: false, errorKey: "invalid" };

  const supabase = await createClient();
  const { data, error } = await supabase.rpc("transfer_allocation", {
    p_item_id: itemId,
    p_from: parsed.data.fromUserId,
    p_to: parsed.data.toUserId,
    p_quantity: parsed.data.quantity,
  });
  if (error) return writeFailure(error);
  return {
    ok: true,
    statusReset: data === "status_reset" ? [parsed.data.toUserId] : [],
  };
}

/**
 * Adds the template items the user kept in the preview (D52, D54): group items to
 * the shared list and personal items to the caller's own list only (D20), skipping
 * names each list already has (the personal check compares only the caller's own
 * list). Quantities are editable suggestions and nobody is assigned.
 */
export async function applyTemplate(
  tripId: string,
  templateId: string,
  groupItemIds: string[],
  personalItemIds: string[] = [],
): Promise<TemplateResult> {
  await requireActiveUser();
  if (!isUuid(tripId)) return { ok: false, errorKey: "tripNotFound" };
  if (!templateIdSchema.safeParse(templateId).success) {
    return { ok: false, errorKey: "templateNotFound" };
  }
  const selection = templateSelectionSchema.safeParse({
    group: groupItemIds,
    personal: personalItemIds,
  });
  if (!selection.success) return { ok: false, errorKey: "invalid" };
  const { group, personal } = selection.data;
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("apply_template", {
    p_trip_id: tripId,
    p_template_id: templateId,
    p_include_group: group.length > 0,
    p_include_personal: personal.length > 0,
    p_group_item_ids: group,
    p_personal_item_ids: personal,
  });
  if (error) return writeFailure(error);
  const [counts] = data;
  return {
    ok: true,
    added: counts.added,
    skipped: counts.skipped,
    personalAdded: counts.personal_added,
    personalSkipped: counts.personal_skipped,
  };
}
