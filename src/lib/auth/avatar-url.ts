import "server-only";

import { cache } from "react";

import { AVATAR_BUCKET } from "@/features/profile/avatar";
import { createClient } from "@/lib/supabase/server";

/** Short-lived signed URL for a private avatar (RLS: only the owner may read it). */
export const getAvatarUrl = cache(async (path: string | null) => {
  if (!path) return null;
  const supabase = await createClient();
  const { data } = await supabase.storage
    .from(AVATAR_BUCKET)
    .createSignedUrl(path, 60 * 60);
  return data?.signedUrl ?? null;
});
