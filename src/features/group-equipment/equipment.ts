/**
 * Group equipment reads shared by Server Components (initial render) and the client
 * data layer (refetches after an equipment_version signal). Every read goes through
 * RLS with the caller's own session; the functions take the Supabase client to use.
 */
import type { SupabaseClient } from "@supabase/supabase-js";

import {
  categoryFromColumns,
  type EquipmentCategory,
  type ItemCategory,
} from "@/domain/equipment-categories";
import type { AllocationStatus, ItemLike } from "@/domain/group-progress";
import type { Database } from "@/lib/supabase/database.types";

type Client = SupabaseClient<Database>;

export interface Allocation {
  id: string;
  userId: string;
  quantity: number;
  status: AllocationStatus;
  /** Moves only when the quantity changes; status changes are conditional on it. */
  version: number;
}

export interface GroupItem extends ItemLike {
  id: string;
  tripId: string;
  name: string;
  category: ItemCategory;
  quantityRequired: number;
  notes: string | null;
  version: number;
  createdAt: string;
  allocations: Allocation[];
}

export interface TemplateItem {
  id: string;
  name: string;
  category: EquipmentCategory;
  defaultQuantity: number;
}

export interface EquipmentTemplate {
  id: string;
  slug: string;
  /** Shared with everyone (M5). */
  group: TemplateItem[];
  /** Only ever added to the caller's own list (M6, D20). */
  personal: TemplateItem[];
}

/** Explicit columns: created_by and updated_at are not part of the UI. */
export const ITEM_COLUMNS =
  "id, trip_id, name, category, custom_category, quantity_required, notes, version, created_at, allocations:group_allocations(id, user_id, quantity, status, version)";

interface ItemRow {
  id: string;
  trip_id: string;
  name: string;
  category: EquipmentCategory | null;
  custom_category: string | null;
  quantity_required: number;
  notes: string | null;
  version: number;
  created_at: string;
  allocations: {
    id: string;
    user_id: string;
    quantity: number;
    status: AllocationStatus;
    version: number;
  }[];
}

export function toGroupItem(row: ItemRow): GroupItem {
  return {
    id: row.id,
    tripId: row.trip_id,
    name: row.name,
    category: categoryFromColumns(row.category, row.custom_category),
    quantityRequired: row.quantity_required,
    notes: row.notes,
    version: row.version,
    createdAt: row.created_at,
    allocations: row.allocations
      .map((allocation) => ({
        id: allocation.id,
        userId: allocation.user_id,
        quantity: allocation.quantity,
        status: allocation.status,
        version: allocation.version,
      }))
      .sort((a, b) => a.userId.localeCompare(b.userId)),
  };
}

/** Every group item of the trip with its shares, oldest first. Empty for non-members. */
export async function fetchEquipment(
  supabase: Client,
  tripId: string,
): Promise<GroupItem[]> {
  const { data, error } = await supabase
    .from("group_items")
    .select(ITEM_COLUMNS)
    .eq("trip_id", tripId)
    .order("created_at")
    .order("id");
  if (error) throw error;
  return data.map(toGroupItem);
}

/** How many group items the trip has (shared data; the trip-deletion dialog, D54). */
export async function countGroupItems(
  supabase: Client,
  tripId: string,
): Promise<number> {
  const { count, error } = await supabase
    .from("group_items")
    .select("id", { count: "exact", head: true })
    .eq("trip_id", tripId);
  if (error) throw error;
  return count ?? 0;
}

/** The seeded starter templates, in their fixed order (D20). */
export async function fetchTemplates(
  supabase: Client,
): Promise<EquipmentTemplate[]> {
  const { data, error } = await supabase
    .from("equipment_templates")
    .select(
      "id, slug, position, items:equipment_template_items(id, kind, name, category, default_quantity, position)",
    )
    .order("position");
  if (error) throw error;
  return data.map((template) => {
    const items = [...template.items].sort((a, b) => a.position - b.position);
    const pick = (kind: "group" | "personal") =>
      items
        .filter((item) => item.kind === kind)
        .map((item) => ({
          id: item.id,
          name: item.name,
          category: item.category,
          defaultQuantity: item.default_quantity,
        }));
    return {
      id: template.id,
      slug: template.slug,
      group: pick("group"),
      personal: pick("personal"),
    };
  });
}
