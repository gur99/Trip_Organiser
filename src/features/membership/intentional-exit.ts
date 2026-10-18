/**
 * Trips this browser is leaving on purpose (the user chose "Leave trip"). The
 * live-updates listener then skips its "no longer have access" notice, because the
 * leave dialog already says what happened. Client-only, in memory.
 */
const leaving = new Set<string>();

export function markIntentionalExit(tripId: string) {
  leaving.add(tripId);
}

/** Whether the exit was intentional; forgets it either way. */
export function consumeIntentionalExit(tripId: string): boolean {
  return leaving.delete(tripId);
}
