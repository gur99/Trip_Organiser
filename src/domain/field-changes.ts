/**
 * Field-level edits (D46): a form remembers the values it opened with (its base),
 * sends only the fields the user changed, and keeps other people's newer values for
 * everything else. Pure functions; values compare with Object.is.
 */

/** The fields of `draft` that differ from `base`: the patch a save sends. */
export function changedFields<T extends Record<string, unknown>>(
  base: T,
  draft: T,
): Partial<T> {
  const patch: Partial<T> = {};
  for (const key of Object.keys(draft) as (keyof T)[]) {
    if (!Object.is(base[key], draft[key])) patch[key] = draft[key];
  }
  return patch;
}

/**
 * Brings an open form up to date with the latest saved values: fields the user has
 * not touched take the latest value, the user's own edits stay as typed, and the
 * latest values become the new base (so a later save sends only real edits).
 */
export function mergeLatest<T extends Record<string, unknown>>(
  base: T,
  draft: T,
  latest: T,
): { base: T; draft: T } {
  return { base: latest, draft: { ...latest, ...changedFields(base, draft) } };
}
