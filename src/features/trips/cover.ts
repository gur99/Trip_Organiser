/** Trip cover storage rules shared by the uploader (client) and server code. */

export const TRIP_COVERS_BUCKET = "trip-covers";
/** Longest side of the full cover and of the dashboard thumbnail, in pixels. */
export const COVER_MAX_SIDE = 1600;
export const THUMB_MAX_SIDE = 400;
/** Source photos are re-encoded in the browser; the bucket itself allows 5 MB. */
export const MAX_SOURCE_COVER_BYTES = 20 * 1024 * 1024;
export const MAX_COVER_BYTES = 5 * 1024 * 1024;
export const ACCEPTED_COVER_TYPES = [
  "image/jpeg",
  "image/png",
  "image/webp",
] as const;

const UUID = "[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}";

/**
 * A cover is stored under a fresh prefix "<trip id>/<upload id>" for every upload,
 * so replacing it is an atomic switch of trips.cover_path and never serves a stale
 * cached image. Files: "<prefix>-cover.webp" and "<prefix>-thumb.webp".
 */
export function newCoverPrefix(tripId: string): string {
  return `${tripId}/${crypto.randomUUID()}`;
}

export function isCoverPrefixOf(prefix: string, tripId: string): boolean {
  return new RegExp(`^${tripId}/${UUID}$`).test(prefix);
}

export const coverFile = (prefix: string) => `${prefix}-cover.webp`;
export const thumbFile = (prefix: string) => `${prefix}-thumb.webp`;
export const coverFiles = (prefix: string) => [
  coverFile(prefix),
  thumbFile(prefix),
];
