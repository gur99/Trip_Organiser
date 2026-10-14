import { toMaxSideWebp } from "@/features/profile/resize-image";
import { createClient } from "@/lib/supabase/client";

import {
  ACCEPTED_COVER_TYPES,
  COVER_MAX_SIDE,
  coverFile,
  MAX_COVER_BYTES,
  MAX_SOURCE_COVER_BYTES,
  newCoverPrefix,
  THUMB_MAX_SIDE,
  thumbFile,
  TRIP_COVERS_BUCKET,
} from "./cover";

export type CoverFileProblem = "coverType" | "coverTooLarge";

/** Checks a picked file before any work is done (the bucket enforces limits too). */
export function coverFileProblem(file: File): CoverFileProblem | null {
  if (!(ACCEPTED_COVER_TYPES as readonly string[]).includes(file.type)) {
    return "coverType";
  }
  if (file.size > MAX_SOURCE_COVER_BYTES) return "coverTooLarge";
  return null;
}

/**
 * Resizes the photo in the browser (which also strips EXIF data such as GPS
 * location) and uploads the cover and its thumbnail under a fresh prefix with
 * the user's own session. Storage policies allow this only for the trip's Owner,
 * and the database refuses it once the trip's deletion has started.
 * Returns the prefix to save with saveTripCover.
 */
export async function uploadCover(tripId: string, file: File): Promise<string> {
  const [cover, thumb] = await Promise.all([
    toMaxSideWebp(file, COVER_MAX_SIDE),
    toMaxSideWebp(file, THUMB_MAX_SIDE),
  ]);
  if (cover.size > MAX_COVER_BYTES) throw new Error("Cover too large");

  const prefix = newCoverPrefix(tripId);
  const bucket = createClient().storage.from(TRIP_COVERS_BUCKET);
  const options = { contentType: "image/webp", upsert: false };
  const [coverUpload, thumbUpload] = await Promise.all([
    bucket.upload(coverFile(prefix), cover, options),
    bucket.upload(thumbFile(prefix), thumb, options),
  ]);
  if (coverUpload.error || thumbUpload.error) {
    // Best effort: don't leave half a cover behind.
    await bucket.remove([coverFile(prefix), thumbFile(prefix)]);
    throw new Error("Upload failed");
  }
  return prefix;
}
