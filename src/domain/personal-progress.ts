/**
 * Personal equipment readiness (PRD §7.1, D2, D53): one status per item, the same
 * values as group shares, and progress counted in items (the quantity is
 * informational). Visible only to the list's owner. Pure: no framework imports.
 */
import {
  ALLOCATION_STATUSES,
  type AllocationStatus,
} from "@/domain/group-progress";

/** The personal statuses are the group values (D53), in their cycle order. */
export const PERSONAL_STATUSES = ALLOCATION_STATUSES;
export type PersonalStatus = AllocationStatus;

/** Tapping the status cycles Not ready → Ready → Packed → Not ready. */
export function nextPersonalStatus(status: PersonalStatus): PersonalStatus {
  const index = PERSONAL_STATUSES.indexOf(status);
  return PERSONAL_STATUSES[(index + 1) % PERSONAL_STATUSES.length];
}

export interface PersonalProgress {
  total: number;
  notReady: number;
  ready: number;
  packed: number;
  /** True only when there is something to pack and all of it is packed. */
  complete: boolean;
}

export function personalProgress(
  items: readonly { status: PersonalStatus }[],
): PersonalProgress {
  const count = (status: PersonalStatus) =>
    items.filter((item) => item.status === status).length;
  const packed = count("packed");
  return {
    total: items.length,
    notReady: count("not_ready"),
    ready: count("ready"),
    packed,
    complete: items.length > 0 && packed === items.length,
  };
}
