/**
 * Shared helpers for integration tests against the local Supabase stack
 * (`npm run db:start`, then `npm run env:local`). Real accounts, real tokens.
 */
import { randomUUID } from "node:crypto";
import { existsSync } from "node:fs";

import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import postgres from "postgres";

import type { Database } from "@/lib/supabase/database.types";

for (const file of [".env.local", ".env.e2e.local"]) {
  if (existsSync(file)) process.loadEnvFile(file);
}
const URL = process.env.NEXT_PUBLIC_SUPABASE_URL!;
const PUBLISHABLE_KEY = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY!;
const SECRET_KEY = process.env.SUPABASE_SECRET_KEY!;
export const DB_URL = process.env.DB_URL!;

const PASSWORD = "Integration-trips-1!";

/** Test-only admin client (bypasses RLS) for fixtures and assertions. */
export const admin = createClient<Database>(URL, SECRET_KEY, {
  auth: { persistSession: false },
});

export const sql = postgres(DB_URL, { max: 4, onnotice: () => {} });

export interface Account {
  id: string;
  email: string;
  client: SupabaseClient<Database>;
  accessToken: string;
  /** The session id inside the access token (used to act as this user in SQL). */
  sessionId: string;
}

/** Creates a confirmed, onboarded account and signs it in on its own "device". */
export async function createAccount(prefix: string): Promise<Account> {
  const email = `${prefix}-${randomUUID().slice(0, 8)}@example.test`;
  const { data, error } = await admin.auth.admin.createUser({
    email,
    password: PASSWORD,
    email_confirm: true,
    user_metadata: { display_name: prefix },
  });
  if (error) throw error;
  await admin
    .from("profiles")
    .update({ onboarded_at: new Date().toISOString() })
    .eq("id", data.user.id);

  const client = createClient<Database>(URL, PUBLISHABLE_KEY, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
  const signIn = await client.auth.signInWithPassword({
    email,
    password: PASSWORD,
  });
  if (signIn.error) throw signIn.error;
  const accessToken = signIn.data.session.access_token;
  const claims = JSON.parse(
    Buffer.from(accessToken.split(".")[1], "base64url").toString(),
  );
  return {
    id: data.user.id,
    email,
    client,
    accessToken,
    sessionId: claims.session_id,
  };
}

/** Creates a trip as `owner` through the real RPC; returns its id. */
export async function createTrip(owner: Account, name = "Integration Trip") {
  const { data, error } = await owner.client.rpc("create_trip", {
    p_name: name,
    p_start_date: "2026-11-01",
    p_end_date: "2026-11-03",
    p_timezone: "Asia/Jerusalem",
  });
  if (error) throw error;
  return data;
}

/** Adds an Editor directly (tests that are not about invitations). */
export async function addEditor(tripId: string, editor: Account) {
  const { error } = await admin
    .from("trip_members")
    .insert({ trip_id: tripId, user_id: editor.id, role: "editor" });
  if (error) throw error;
}

export const webp = () => new Blob(["webp"], { type: "image/webp" });

/** Uploads a cover + thumbnail as `account` through the Storage API. */
export async function uploadCover(account: Account, tripId: string) {
  const prefix = `${tripId}/${randomUUID()}`;
  const bucket = account.client.storage.from("trip-covers");
  const results = await Promise.all([
    bucket.upload(`${prefix}-cover.webp`, webp(), {
      contentType: "image/webp",
    }),
    bucket.upload(`${prefix}-thumb.webp`, webp(), {
      contentType: "image/webp",
    }),
  ]);
  return { prefix, errors: results.map((result) => result.error) };
}

/** Number of storage objects in the trip's folder (read directly, bypassing RLS). */
export async function coverObjectCount(tripId: string): Promise<number> {
  const [row] = await sql<{ count: number }[]>`
    select count(*)::int as count from storage.objects
     where bucket_id = 'trip-covers' and name like ${`${tripId}/%`}`;
  return row.count;
}

export async function tripExists(tripId: string): Promise<boolean> {
  const { data } = await admin
    .from("trips")
    .select("id")
    .eq("id", tripId)
    .maybeSingle();
  return data !== null;
}

/** Opens a transaction that acts as `account` (as PostgREST does for its token). */
export async function sessionAs(account: Account) {
  const connection = await sql.reserve();
  await connection`begin`;
  await connection`select set_config('request.jwt.claims', ${JSON.stringify({
    sub: account.id,
    role: "authenticated",
    session_id: account.sessionId,
  })}, true)`;
  await connection`set local role authenticated`;
  const [{ pid }] = await connection<
    { pid: number }[]
  >`select pg_backend_pid() as pid`;
  return { connection, pid };
}

/**
 * A client that sends `accessToken` with every request (no session handling). Its
 * WebSockets are listed in `sockets`, so tests can drop a connection abnormally.
 */
export async function realtimeClient(accessToken: string) {
  const sockets: WebSocket[] = [];
  class TrackedWebSocket extends WebSocket {
    constructor(url: string | URL, protocols?: string | string[]) {
      super(url, protocols);
      sockets.push(this);
    }
  }
  // Like a signed-in browser client, it supplies its token whenever Realtime asks,
  // including when it rejoins channels after reconnecting.
  const client = createClient<Database>(URL, PUBLISHABLE_KEY, {
    accessToken: async () => accessToken || null,
    realtime: { transport: TrackedWebSocket },
  });
  await client.realtime.setAuth();
  return Object.assign(client, { sockets });
}

/** Waits until the given backend is blocked on a lock (deterministic, no sleeps). */
export async function waitUntilBlocked(pid: number, timeoutMs = 5000) {
  const deadline = Date.now() + timeoutMs;
  while (Date.now() < deadline) {
    const [row] = await sql<{ wait: string | null }[]>`
      select wait_event_type as wait from pg_stat_activity where pid = ${pid}`;
    if (row?.wait === "Lock") return;
    await new Promise((resolve) => setTimeout(resolve, 20));
  }
  throw new Error(`Backend ${pid} never blocked on a lock`);
}
