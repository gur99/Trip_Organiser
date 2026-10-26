/**
 * Personal equipment reads shared by Server Components (initial render) and the
 * client data layer (refetches on focus and after every change; there is no Realtime
 * for personal items, D17). Every read goes through RLS with the caller's own
 * session, which only ever returns the caller's rows (D16); the explicit user filter
 * states that intent and keeps the query identical if a policy ever changed. The
 * functions take the Supabase client to use.
 */
import type { SupabaseClient } from "@supabase/supabase-js";

import {
  categoryFromColumns,
  type EquipmentCategory,
  type ItemCategory,
} from "@/domain/equipment-categories";
import type { PersonalStatus } from "@/domain/personal-progress";
import type { Database } from "@/lib/supabase/database.types";

type Client = SupabaseClient<Database>;

export interface PersonalItem {
  id: string;
  tripId: string;
  name: string;
  category: ItemCategory;
  quantity: number;
  status: PersonalStatus;
  notes: string | null;
  version: number;
  createdAt: string;
}

/**
 * Private cache keys live under `me`, apart from the shared `['trip', id, …]` keys,
 * so nothing that invalidates or broadcasts trip data ever touches them, and they
 * can be dropped on their own when the user's membership ends.
 */
export const personalKeys = {
  all: ["me", "trip"] as const,
  list: (tripId: string) =>
    ["me", "trip", tripId, "personal-equipment"] as const,
};

/** Explicit columns: user_id is always the caller, updated_at is not shown. */
export const PERSONAL_ITEM_COLUMNS =
  "id, trip_id, name, category, custom_category, quantity, status, notes, version, created_at";

interface PersonalItemRow {
  id: string;
  trip_id: string;
  name: string;
  category: EquipmentCategory | null;
  custom_category: string | null;
  quantity: number;
  status: PersonalStatus;
  notes: string | null;
  version: number;
  created_at: string;
}

export function toPersonalItem(row: PersonalItemRow): PersonalItem {
  return {
    id: row.id,
    tripId: row.trip_id,
    name: row.name,
    category: categoryFromColumns(row.category, row.custom_category),
    quantity: row.quantity,
    status: row.status,
    notes: row.notes,
    version: row.version,
    createdAt: row.created_at,
  };
}

/** The caller's own list for the trip, oldest first. Empty for anyone else. */
export async function fetchPersonalItems(
  supabase: Client,
  tripId: string,
  userId: string,
): Promise<PersonalItem[]> {
  const { data, error } = await supabase
    .from("personal_items")
    .select(PERSONAL_ITEM_COLUMNS)
    .eq("trip_id", tripId)
    .eq("user_id", userId)
    .order("created_at")
    .order("id");
  if (error) throw error;
  return data.map(toPersonalItem);
}

/**
 * How many items the caller's own list holds (the leave and trip-deletion dialogs,
 * D54). Never anyone else's: RLS and the filter both limit it to the caller.
 */
export async function countPersonalItems(
  supabase: Client,
  tripId: string,
  userId: string,
): Promise<number> {
  const { count, error } = await supabase
    .from("personal_items")
    .select("id", { count: "exact", head: true })
    .eq("trip_id", tripId)
    .eq("user_id", userId);
  if (error) throw error;
  return count ?? 0;
}
