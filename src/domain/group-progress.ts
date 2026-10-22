/**
 * Group equipment readiness (PRD §7.2, D2): item states from per-allocation statuses,
 * and group progress that never looks complete while anything is unassigned or
 * unpacked. Pure: no framework imports.
 */

export const ALLOCATION_STATUSES = ["not_ready", "ready", "packed"] as const;
export type AllocationStatus = (typeof ALLOCATION_STATUSES)[number];

/** Derived state of one item, from least to most prepared. */
export const ITEM_STATES = [
  "unassigned",
  "partial",
  "not_ready",
  "ready",
  "packed",
] as const;
export type ItemState = (typeof ITEM_STATES)[number];

export const EQUIPMENT_FILTERS = ["all", "unassigned", "not_packed"] as const;
export type EquipmentFilter = (typeof EQUIPMENT_FILTERS)[number];

export interface ShareLike {
  userId: string;
  quantity: number;
  status: AllocationStatus;
}

export interface ItemLike {
  quantityRequired: number;
  allocations: readonly ShareLike[];
}

export interface ItemProgress {
  required: number;
  assigned: number;
  /** Required units nobody brings yet ("N unassigned"). */
  remaining: number;
  notReady: number;
  ready: number;
  packed: number;
}

const STATUS_RANK: Record<AllocationStatus, number> = {
  not_ready: 0,
  ready: 1,
  packed: 2,
};

/**
 * Unit counts for one item. The database keeps Σ assigned ≤ required; should a
 * client ever hold an inconsistent snapshot, the counts are clamped so they still
 * add up and never exceed the requirement.
 */
export function itemProgress(item: ItemLike): ItemProgress {
  const required = Math.max(0, item.quantityRequired);
  const units = { not_ready: 0, ready: 0, packed: 0 };
  let budget = required;
  // Count the most prepared units first, so clamping never inflates readiness.
  const shares = [...item.allocations].sort(
    (a, b) => STATUS_RANK[b.status] - STATUS_RANK[a.status],
  );
  for (const share of shares) {
    const quantity = Math.min(Math.max(0, share.quantity), budget);
    units[share.status] += quantity;
    budget -= quantity;
  }
  const assigned = required - budget;
  return {
    required,
    assigned,
    remaining: required - assigned,
    notReady: units.not_ready,
    ready: units.ready,
    packed: units.packed,
  };
}

/**
 * An item is Unassigned when nobody brings any of it, Partial while some units are
 * unassigned, and otherwise as prepared as its least prepared share. It is Packed
 * only when every required unit is packed (the tent: A 2 Packed + B 2 Ready → Ready).
 */
export function itemState(item: ItemLike): ItemState {
  const progress = itemProgress(item);
  if (progress.assigned === 0) return "unassigned";
  if (progress.remaining > 0) return "partial";
  if (progress.notReady > 0) return "not_ready";
  if (progress.ready > 0) return "ready";
  return "packed";
}

export interface GroupProgress {
  items: number;
  required: number;
  assigned: number;
  unassigned: number;
  notReady: number;
  ready: number;
  packed: number;
  /** Packed units / required units in [0, 1], or null when there is nothing to pack. */
  packedShare: number | null;
  /** True only when every required unit of every item is packed. */
  complete: boolean;
}

/** Totals over a list of items, in units (a tent needing 4 counts 4). */
export function groupProgress(items: readonly ItemLike[]): GroupProgress {
  const totals = {
    required: 0,
    assigned: 0,
    notReady: 0,
    ready: 0,
    packed: 0,
  };
  for (const item of items) {
    const progress = itemProgress(item);
    totals.required += progress.required;
    totals.assigned += progress.assigned;
    totals.notReady += progress.notReady;
    totals.ready += progress.ready;
    totals.packed += progress.packed;
  }
  return {
    items: items.length,
    ...totals,
    unassigned: totals.required - totals.assigned,
    packedShare: totals.required === 0 ? null : totals.packed / totals.required,
    complete: totals.required > 0 && totals.packed === totals.required,
  };
}

/** List filters: Unassigned = some units still need a person; Not packed = not Packed. */
export function matchesFilter(item: ItemLike, filter: EquipmentFilter) {
  switch (filter) {
    case "all":
      return true;
    case "unassigned":
      return itemProgress(item).remaining > 0;
    case "not_packed":
      return itemState(item) !== "packed";
  }
}

/** The next status when a share's pill is tapped: Not ready → Ready → Packed → Not ready. */
export function nextStatus(status: AllocationStatus): AllocationStatus {
  return ALLOCATION_STATUSES[(STATUS_RANK[status] + 1) % 3];
}
