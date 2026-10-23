/**
 * The item sheet's assignment draft (D50): steppers edit target quantities locally,
 * and one Save sends every changed share with the quantity the user saw, all or
 * nothing. Quick actions compute a single target. Pure: no framework imports.
 */
import type { AllocationStatus, ShareLike } from "./group-progress";

/** Target quantity per participant (user id → units; 0 or absent = brings none). */
export type AllocationDraft = Readonly<Record<string, number>>;

export interface AllocationChange {
  userId: string;
  quantity: number;
  /** The share the user saw (0 = none); the database refuses the Save if it moved. */
  expectedQuantity: number;
}

const savedQuantity = (shares: readonly ShareLike[], userId: string) =>
  shares.find((share) => share.userId === userId)?.quantity ?? 0;

/** A draft that starts from the saved shares. */
export function draftFrom(shares: readonly ShareLike[]): AllocationDraft {
  return Object.fromEntries(
    shares.map((share) => [share.userId, share.quantity]),
  );
}

const draftQuantity = (draft: AllocationDraft, userId: string) =>
  draft[userId] ?? 0;

/** Units the draft assigns in total. */
export function draftTotal(draft: AllocationDraft) {
  return Object.values(draft).reduce((sum, quantity) => sum + quantity, 0);
}

/** Units the draft leaves unassigned (negative when the draft asks for too many). */
export function draftRemaining(required: number, draft: AllocationDraft) {
  return required - draftTotal(draft);
}

/** The most this participant's stepper may reach: their draft share plus what is left. */
export function stepperMax(
  required: number,
  draft: AllocationDraft,
  userId: string,
) {
  return (
    draftQuantity(draft, userId) + Math.max(0, draftRemaining(required, draft))
  );
}

/** Sets one participant's target, clamped to [0, stepperMax]. */
export function setDraftQuantity(
  required: number,
  draft: AllocationDraft,
  userId: string,
  quantity: number,
): AllocationDraft {
  const clamped = Math.min(
    Math.max(0, Math.trunc(quantity)),
    stepperMax(required, draft, userId),
  );
  return { ...draft, [userId]: clamped };
}

/** The changes a Save sends: only participants whose target differs from what they saw. */
export function draftChanges(
  base: readonly ShareLike[],
  draft: AllocationDraft,
): AllocationChange[] {
  const people = new Set([
    ...base.map((share) => share.userId),
    ...Object.keys(draft),
  ]);
  const changes: AllocationChange[] = [];
  for (const userId of [...people].sort()) {
    const expectedQuantity = savedQuantity(base, userId);
    const quantity = draftQuantity(draft, userId);
    if (quantity !== expectedQuantity) {
      changes.push({ userId, quantity, expectedQuantity });
    }
  }
  return changes;
}

const isPrepared = (status: AllocationStatus) => status !== "not_ready";

/**
 * Shares the Save would grow while they are Ready or Packed: the database resets
 * them to Not ready, so the sheet warns before saving (PRD §7.2).
 */
export function statusResets(
  base: readonly ShareLike[],
  draft: AllocationDraft,
): ShareLike[] {
  return base.filter(
    (share) =>
      isPrepared(share.status) &&
      draftQuantity(draft, share.userId) > share.quantity,
  );
}

/** "I'll bring the rest": my share grows by everything still unassigned. */
export function bringTheRest(
  required: number,
  shares: readonly ShareLike[],
  userId: string,
): AllocationChange | null {
  const assigned = shares.reduce((sum, share) => sum + share.quantity, 0);
  const remaining = required - assigned;
  if (remaining <= 0) return null;
  const expectedQuantity = savedQuantity(shares, userId);
  return { userId, quantity: expectedQuantity + remaining, expectedQuantity };
}

/** "Remove": the participant no longer brings any of the item. */
export function removeShare(
  shares: readonly ShareLike[],
  userId: string,
): AllocationChange | null {
  const expectedQuantity = savedQuantity(shares, userId);
  return expectedQuantity === 0
    ? null
    : { userId, quantity: 0, expectedQuantity };
}
