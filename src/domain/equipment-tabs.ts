/**
 * The Equipment section's two lists (D54): Group, the shared list (the default),
 * and Mine, the caller's private checklist. Kept in the URL as `?tab=mine`. Pure.
 */
export const EQUIPMENT_TABS = ["group", "mine"] as const;
export type EquipmentTab = (typeof EQUIPMENT_TABS)[number];
