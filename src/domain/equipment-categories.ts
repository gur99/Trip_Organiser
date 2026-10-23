/**
 * Built-in equipment categories (D19), shared by group (M5) and personal (M6)
 * equipment. Their labels are translated system strings; a custom category is a
 * user-typed label stored on the item instead (never translated, D12). Pure.
 */
export const EQUIPMENT_CATEGORIES = [
  "shelter",
  "sleeping",
  "cooking",
  "food_water",
  "clothing",
  "navigation",
  "safety_first_aid",
  "tools",
  "electronics",
  "documents",
  "toiletries",
  "other",
] as const;
export type EquipmentCategory = (typeof EQUIPMENT_CATEGORIES)[number];

/** An item's category: a built-in key, a custom label, or none. */
export type ItemCategory =
  | { kind: "builtin"; key: EquipmentCategory }
  | { kind: "custom"; label: string }
  | null;

/** The two database columns (at most one is set; the database checks it too). */
export function categoryColumns(category: ItemCategory) {
  return {
    category: category?.kind === "builtin" ? category.key : null,
    custom_category: category?.kind === "custom" ? category.label : null,
  };
}

export function categoryFromColumns(
  category: EquipmentCategory | null,
  customCategory: string | null,
): ItemCategory {
  if (category) return { kind: "builtin", key: category };
  if (customCategory) return { kind: "custom", label: customCategory };
  return null;
}
