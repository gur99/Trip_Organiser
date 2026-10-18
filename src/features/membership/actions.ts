"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";

import { HOME_PATH } from "@/domain/auth-routes";
import { invitePath } from "@/domain/invite";
import { tripIdSchema } from "@/features/trips/schemas";
import { endSessionIfRevoked, requireActiveUser } from "@/lib/auth/session";
import { siteUrl } from "@/lib/site-url";
import { createClient } from "@/lib/supabase/server";

import {
  acceptOutcome,
  type MembershipErrorKey,
  membershipErrorKey,
} from "./errors";
import { clearInviteCookie, readInviteCookie } from "./invite-cookie";

const idSchema = z.uuid();

export type MembershipResult =
  { ok: true } | { ok: false; errorKey: MembershipErrorKey };

function refreshTrip(tripId: string) {
  revalidatePath("/");
  revalidatePath(`/trips/${tripId}`, "layout");
}

/**
 * Turns an RPC error into a result. A revoked session ends here (cookies cleared,
 * redirect) instead of being reported as an ordinary failure.
 */
async function failure(error: { code?: string; message?: string }) {
  await endSessionIfRevoked();
  return { ok: false as const, errorKey: membershipErrorKey(error) };
}

// Joining ---------------------------------------------------------------------

export interface JoinState {
  status: "idle" | "joined" | "invalid" | "rateLimited" | "error";
  tripId?: string;
}

/**
 * The "Join trip" button on /invite (an explicit POST, never a page load, D42).
 * The token comes only from the httpOnly cookie. The cookie is kept after a rate
 * limit (the link may still be valid) and cleared after every other answer.
 */
export async function joinTrip(): Promise<JoinState> {
  await requireActiveUser();
  const token = await readInviteCookie();
  if (!token) return { status: "invalid" };

  const supabase = await createClient();
  const { data, error } = await supabase.rpc("accept_invite", {
    p_token: token,
  });
  if (error || !data[0]) {
    await endSessionIfRevoked();
    return { status: "error" };
  }

  const outcome = acceptOutcome(data[0].status);
  if (outcome === "rateLimited") return { status: "rateLimited" };
  await clearInviteCookie();
  if (outcome === "invalid") return { status: "invalid" };

  refreshTrip(data[0].trip_id);
  return { status: "joined", tripId: data[0].trip_id };
}

/** "Not now": forgets the invitation in this browser. */
export async function dismissInvite(): Promise<void> {
  await requireActiveUser();
  await clearInviteCookie();
  redirect(HOME_PATH);
}

// Owner and participant actions -------------------------------------------------

export type CreateInviteResult =
  | { ok: true; url: string; expiresAt: string }
  | { ok: false; errorKey: MembershipErrorKey };

/**
 * Creates an invitation link (Owner only). The full URL is returned once, for the
 * share sheet; it is never stored or shown again (only its hash is kept).
 */
export async function createInvite(
  tripId: string,
): Promise<CreateInviteResult> {
  await requireActiveUser();
  if (!tripIdSchema.safeParse(tripId).success) {
    return { ok: false, errorKey: "notFound" };
  }
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("create_invite", {
    p_trip_id: tripId,
  });
  if (error || !data[0]) return failure(error ?? {});

  revalidatePath(`/trips/${tripId}/participants`);
  return {
    ok: true,
    url: siteUrl(invitePath(data[0].token)),
    expiresAt: data[0].expires_at,
  };
}

export async function revokeInvite(
  tripId: string,
  inviteId: string,
): Promise<MembershipResult> {
  await requireActiveUser();
  if (!idSchema.safeParse(inviteId).success) {
    return { ok: false, errorKey: "inviteNotFound" };
  }
  const supabase = await createClient();
  const { error } = await supabase.rpc("revoke_invite", {
    p_invite_id: inviteId,
  });
  if (error) return failure(error);
  revalidatePath(`/trips/${tripId}/participants`);
  return { ok: true };
}

export async function removeParticipant(
  tripId: string,
  userId: string,
): Promise<MembershipResult> {
  await requireActiveUser();
  if (!tripIdSchema.safeParse(tripId).success) {
    return { ok: false, errorKey: "notFound" };
  }
  if (!idSchema.safeParse(userId).success) {
    return { ok: false, errorKey: "memberNotFound" };
  }
  const supabase = await createClient();
  const { error } = await supabase.rpc("remove_member", {
    p_trip_id: tripId,
    p_user_id: userId,
  });
  if (error) return failure(error);
  refreshTrip(tripId);
  return { ok: true };
}

/** Leaves a trip (Editors). The caller then navigates away from it. */
export async function leaveTrip(tripId: string): Promise<MembershipResult> {
  await requireActiveUser();
  if (!tripIdSchema.safeParse(tripId).success) {
    return { ok: false, errorKey: "notFound" };
  }
  const supabase = await createClient();
  const { error } = await supabase.rpc("leave_trip", { p_trip_id: tripId });
  if (error) return failure(error);
  revalidatePath("/");
  return { ok: true };
}

export async function transferOwnership(
  tripId: string,
  newOwnerId: string,
): Promise<MembershipResult> {
  await requireActiveUser();
  if (!tripIdSchema.safeParse(tripId).success) {
    return { ok: false, errorKey: "notFound" };
  }
  if (!idSchema.safeParse(newOwnerId).success) {
    return { ok: false, errorKey: "memberNotFound" };
  }
  const supabase = await createClient();
  const { error } = await supabase.rpc("transfer_ownership", {
    p_trip_id: tripId,
    p_new_owner_id: newOwnerId,
  });
  if (error) return failure(error);
  refreshTrip(tripId);
  return { ok: true };
}
