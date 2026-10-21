import { existsSync } from "node:fs";

import { randomBytes } from "node:crypto";

import { createClient } from "@supabase/supabase-js";
import postgres from "postgres";

import { dbUrl, supabaseUrl } from "./env";
import type { TestUser } from "./users";

// The publishable key is public (it ships to every browser); it lives in .env.local.
if (existsSync(".env.local")) process.loadEnvFile(".env.local");

/** A client signed in as `user` through the real Auth API (no admin rights). */
export async function signedInClient(
  user: Pick<TestUser, "email" | "password">,
) {
  const key = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;
  if (!key) throw new Error("Run `npm run env:local` first.");
  const client = createClient(supabaseUrl(), key, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
  const { error } = await client.auth.signInWithPassword(user);
  if (error) throw error;
  return client;
}

/** Creates an invitation link as the trip's Owner, through the real RPC. */
export async function createInviteLink(owner: TestUser, tripId: string) {
  const client = await signedInClient(owner);
  const { data, error } = await client.rpc("create_invite", {
    p_trip_id: tripId,
  });
  if (error) throw error;
  const [invite] = data as { invite_id: string; token: string }[];
  return {
    id: invite.invite_id,
    token: invite.token,
    path: `/invite/${invite.token}`,
  };
}

export async function revokeInviteLink(owner: TestUser, inviteId: string) {
  const client = await signedInClient(owner);
  const { error } = await client.rpc("revoke_invite", {
    p_invite_id: inviteId,
  });
  if (error) throw error;
}

/**
 * An already expired link for the trip. Expiry can never be changed (a database
 * guard), so it is inserted directly with a past creation time.
 */
export async function createExpiredInviteLink(tripId: string, ownerId: string) {
  const token = randomBytes(32).toString("base64url");
  const sql = postgres(dbUrl(), { max: 1, onnotice: () => {} });
  try {
    await sql`
      insert into public.trip_invites (trip_id, token_hash, created_by, created_at, expires_at)
      values (${tripId}, extensions.digest(decode(translate(${token}, '-_', '+/') || '=', 'base64'), 'sha256'),
              ${ownerId}, now() - interval '15 days', now() - interval '1 day')`;
  } finally {
    await sql.end();
  }
  return { token, path: `/invite/${token}` };
}
