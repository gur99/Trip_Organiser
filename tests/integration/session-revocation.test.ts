/**
 * Mandatory M1 security requirement: after a password change or reset, every
 * previously issued session (all devices, including the one that made the change)
 * is rejected immediately — even though its access token has not expired yet.
 *
 * Runs against the local Supabase stack with real tokens.
 */
import { randomUUID } from "node:crypto";
import { existsSync } from "node:fs";

import {
  createClient,
  type Session,
  type SupabaseClient,
} from "@supabase/supabase-js";
import postgres from "postgres";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";

for (const file of [".env.local", ".env.e2e.local"]) {
  if (existsSync(file)) process.loadEnvFile(file);
}
const URL = process.env.NEXT_PUBLIC_SUPABASE_URL!;
const PUBLISHABLE_KEY = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY!;
const SECRET_KEY = process.env.SUPABASE_SECRET_KEY!;
const DB_URL = process.env.DB_URL!;

const OLD_PASSWORD = "Revocation-old-1!";
const NEW_PASSWORD = "Revocation-new-2!";
const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

const admin = createClient(URL, SECRET_KEY, {
  auth: { persistSession: false },
});
const sql = postgres(DB_URL, { max: 1, onnotice: () => {} });

/** A client that acts with exactly this access token (an old token replayed). */
function withToken(accessToken: string): SupabaseClient {
  return createClient(URL, PUBLISHABLE_KEY, {
    global: { headers: { Authorization: `Bearer ${accessToken}` } },
    auth: { persistSession: false, autoRefreshToken: false },
  });
}

function freshClient(): SupabaseClient {
  return createClient(URL, PUBLISHABLE_KEY, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
}

async function createAccount() {
  const email = `revoke-${randomUUID().slice(0, 8)}@example.test`;
  const { data, error } = await admin.auth.admin.createUser({
    email,
    password: OLD_PASSWORD,
    email_confirm: true,
  });
  if (error) throw error;
  return { id: data.user.id, email };
}

/** Signs in as a separate "device" and returns its client and session. */
async function signInDevice(email: string, password = OLD_PASSWORD) {
  const client = freshClient();
  const { data, error } = await client.auth.signInWithPassword({
    email,
    password,
  });
  if (error) throw error;
  return { client, session: data.session as Session };
}

// What a device can still do with its (possibly revoked) session -------------------

async function readsProfile(token: string) {
  const { data } = await withToken(token).from("profiles").select("id");
  return (data ?? []).length === 1;
}

async function updatesProfile(token: string, userId: string) {
  const { data } = await withToken(token)
    .from("profiles")
    .update({ display_name: "Changed by old token" })
    .eq("id", userId)
    .select("id");
  return (data ?? []).length === 1;
}

async function uploadsFile(token: string, userId: string) {
  const { error } = await withToken(token)
    .storage.from("avatars")
    .upload(
      `${userId}/${randomUUID()}.webp`,
      new Blob(["x"], { type: "image/webp" }),
      {
        contentType: "image/webp",
      },
    );
  return !error;
}

async function authServerAccepts(token: string) {
  const { error } = await freshClient().auth.getUser(token);
  return !error;
}

async function refreshes(refreshToken: string) {
  const { error } = await freshClient().auth.refreshSession({
    refresh_token: refreshToken,
  });
  return !error;
}

/** Joins the user's private Realtime channel the way a (re)connecting device does. */
async function joinsPrivateChannel(token: string, userId: string) {
  const client = freshClient();
  await client.realtime.setAuth(token);
  const status = await new Promise<string>((resolve) => {
    client
      .channel(`user:${userId}`, { config: { private: true } })
      .subscribe((state) => resolve(state));
    setTimeout(() => resolve("TIMED_OUT"), 10_000);
  });
  await client.removeAllChannels();
  return status === "SUBSCRIBED";
}

interface Capabilities {
  readsProfile: boolean;
  updatesProfile: boolean;
  uploadsFile: boolean;
  authServerAccepts: boolean;
  joinsPrivateChannel: boolean;
}

async function capabilities(
  session: Session,
  userId: string,
): Promise<Capabilities> {
  return {
    readsProfile: await readsProfile(session.access_token),
    updatesProfile: await updatesProfile(session.access_token, userId),
    uploadsFile: await uploadsFile(session.access_token, userId),
    authServerAccepts: await authServerAccepts(session.access_token),
    joinsPrivateChannel: await joinsPrivateChannel(
      session.access_token,
      userId,
    ),
  };
}

const ALL_ALLOWED: Capabilities = {
  readsProfile: true,
  updatesProfile: true,
  uploadsFile: true,
  authServerAccepts: true,
  joinsPrivateChannel: true,
};
const ALL_DENIED: Capabilities = {
  readsProfile: false,
  updatesProfile: false,
  uploadsFile: false,
  authServerAccepts: false,
  joinsPrivateChannel: false,
};

function expectNotExpired(session: Session) {
  // The point of these tests: the tokens are still within their lifetime.
  expect(session.expires_at! * 1000).toBeGreaterThan(Date.now());
}

// Realtime database changes: a temporary table published like future shared data ---

beforeAll(async () => {
  await sql`create table if not exists public.revocation_probe (
    id bigint generated always as identity primary key,
    user_id uuid not null,
    note text not null
  )`;
  await sql`alter table public.revocation_probe enable row level security`;
  await sql`grant select on public.revocation_probe to authenticated`;
  await sql`drop policy if exists revocation_probe_read on public.revocation_probe`;
  await sql`create policy revocation_probe_read on public.revocation_probe
    for select to authenticated using (user_id = (select private.current_user_id()))`;
  await sql`alter publication supabase_realtime add table public.revocation_probe`.catch(
    () => {},
  );
  await sleep(1500);
});

afterAll(async () => {
  await sql`alter publication supabase_realtime drop table public.revocation_probe`.catch(
    () => {},
  );
  await sql`drop table if exists public.revocation_probe`;
  await sql.end();
});

/** Subscribes to database changes with a token; returns the notes it receives. */
async function subscribeToChanges(token: string) {
  const client = freshClient();
  await client.realtime.setAuth(token);
  const received: string[] = [];
  await new Promise<void>((resolve, reject) => {
    client
      .channel(`changes-${randomUUID()}`)
      .on(
        "postgres_changes",
        { event: "INSERT", schema: "public", table: "revocation_probe" },
        (payload) => received.push((payload.new as { note: string }).note),
      )
      .subscribe((state) => {
        if (state === "SUBSCRIBED") resolve();
        if (state === "CHANNEL_ERROR" || state === "TIMED_OUT")
          reject(new Error(state));
      });
  });
  return { client, received };
}

/**
 * "SUBSCRIBED" can arrive slightly before database changes start flowing. Insert
 * warm-up rows until one is delivered, so the negative check later is meaningful.
 */
async function waitUntilChangesFlow(userId: string, received: string[]) {
  // A freshly started Realtime service can take tens of seconds to begin streaming.
  for (let attempt = 0; attempt < 60; attempt++) {
    const note = `warm-up-${attempt}`;
    await sql`insert into public.revocation_probe (user_id, note) values (${userId}, ${note})`;
    for (let wait = 0; wait < 10; wait++) {
      if (received.includes(note)) {
        received.length = 0;
        return;
      }
      await sleep(100);
    }
  }
  throw new Error("Realtime never delivered a change");
}

async function insertProbe(userId: string, note: string) {
  await sql`insert into public.revocation_probe (user_id, note) values (${userId}, ${note})`;
  await sleep(2500);
}

// ----------------------------------------------------------------------------------

describe("password change from a signed-in device", () => {
  it("rejects every existing session immediately, including the device that changed it", async () => {
    const account = await createAccount();
    const deviceA = await signInDevice(account.email); // changes the password
    const deviceB = await signInDevice(account.email); // another browser
    const deviceC = await signInDevice(account.email); // e.g. a phone that goes offline

    for (const device of [deviceA, deviceB, deviceC]) {
      expect(await capabilities(device.session, account.id)).toEqual(
        ALL_ALLOWED,
      );
    }

    const { error } = await deviceA.client.auth.updateUser({
      password: NEW_PASSWORD,
    });
    expect(error).toBeNull();

    for (const device of [deviceA, deviceB, deviceC]) {
      expectNotExpired(device.session);
      expect(await capabilities(device.session, account.id)).toEqual(
        ALL_DENIED,
      );
      // An offline device reconnecting cannot renew its session either.
      expect(await refreshes(device.session.refresh_token)).toBe(false);
    }
  });

  it("allows a fresh sign-in with the new password, and not with the old one", async () => {
    const account = await createAccount();
    const device = await signInDevice(account.email);
    await device.client.auth.updateUser({ password: NEW_PASSWORD });

    const { error: oldPasswordError } =
      await freshClient().auth.signInWithPassword({
        email: account.email,
        password: OLD_PASSWORD,
      });
    expect(oldPasswordError?.code).toBe("invalid_credentials");

    const fresh = await signInDevice(account.email, NEW_PASSWORD);
    expect(await capabilities(fresh.session, account.id)).toEqual(ALL_ALLOWED);
  });

  it("does not affect other users' sessions", async () => {
    const account = await createAccount();
    const bystander = await createAccount();
    const bystanderDevice = await signInDevice(bystander.email);
    const device = await signInDevice(account.email);

    await device.client.auth.updateUser({ password: NEW_PASSWORD });
    expect(await readsProfile(bystanderDevice.session.access_token)).toBe(true);
  });
});

describe("password reset through the emailed link", () => {
  it("rejects the recovery session and every other device", async () => {
    const account = await createAccount();
    const otherDevice = await signInDevice(account.email);

    // The recovery email contains a one-time token hash; opening it signs the user in.
    const { data: link, error: linkError } =
      await admin.auth.admin.generateLink({
        type: "recovery",
        email: account.email,
      });
    expect(linkError).toBeNull();
    const recoveryClient = freshClient();
    const { data: recovered, error: verifyError } =
      await recoveryClient.auth.verifyOtp({
        type: "recovery",
        token_hash: link.properties!.hashed_token,
      });
    expect(verifyError).toBeNull();
    const recoverySession = recovered.session!;
    expect(await readsProfile(recoverySession.access_token)).toBe(true);

    const { error } = await recoveryClient.auth.updateUser({
      password: NEW_PASSWORD,
    });
    expect(error).toBeNull();

    for (const session of [recoverySession, otherDevice.session]) {
      expectNotExpired(session);
      expect(await capabilities(session, account.id)).toEqual(ALL_DENIED);
      expect(await refreshes(session.refresh_token)).toBe(false);
    }
    const fresh = await signInDevice(account.email, NEW_PASSWORD);
    expect(await readsProfile(fresh.session.access_token)).toBe(true);
  });
});

describe("Realtime after a password change", () => {
  it("stops delivering database changes to an already-connected device", async () => {
    const account = await createAccount();
    const device = await signInDevice(account.email);
    const listener = await subscribeToChanges(device.session.access_token);
    await waitUntilChangesFlow(account.id, listener.received);

    await insertProbe(account.id, "before");
    expect(listener.received).toEqual(["before"]);

    // The listening device changes its own password (the hardest case: Supabase
    // keeps the changing device's session unless our trigger revokes it).
    await device.client.auth.updateUser({ password: NEW_PASSWORD });
    await insertProbe(account.id, "after");
    expect(listener.received).toEqual(["before"]);

    await listener.client.removeAllChannels();
  }, 120_000);

  it("refuses to let a device reconnect to its private channel with the old token", async () => {
    const account = await createAccount();
    const device = await signInDevice(account.email);
    expect(
      await joinsPrivateChannel(device.session.access_token, account.id),
    ).toBe(true);

    await device.client.auth.updateUser({ password: NEW_PASSWORD });
    expect(
      await joinsPrivateChannel(device.session.access_token, account.id),
    ).toBe(false);
  });
});

describe("failed password changes revoke nothing", () => {
  it.each([
    ["a password that is too short", "short"],
    ["the same password", OLD_PASSWORD],
  ])("rejecting %s leaves every session valid", async (_label, attempted) => {
    const account = await createAccount();
    const deviceA = await signInDevice(account.email);
    const deviceB = await signInDevice(account.email);

    const { error } = await deviceA.client.auth.updateUser({
      password: attempted,
    });
    expect(error).not.toBeNull();

    for (const device of [deviceA, deviceB]) {
      expect(await readsProfile(device.session.access_token)).toBe(true);
      expect(await refreshes(device.session.refresh_token)).toBe(true);
    }
    // The old password still works.
    await signInDevice(account.email, OLD_PASSWORD);
  });

  it("an already-revoked session cannot change the password again", async () => {
    const account = await createAccount();
    const device = await signInDevice(account.email);
    await device.client.auth.updateUser({ password: NEW_PASSWORD });

    // Replay the old token directly against the Auth API, as an attacker would.
    const response = await fetch(`${URL}/auth/v1/user`, {
      method: "PUT",
      headers: {
        apikey: PUBLISHABLE_KEY,
        Authorization: `Bearer ${device.session.access_token}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({ password: "Attacker-chosen-3!" }),
    });
    expect(response.status).toBe(403);
    expect((await response.json()).error_code).toBe("session_not_found");
    await signInDevice(account.email, NEW_PASSWORD);
  });

  it("other account updates (profile, metadata) do not sign anyone out", async () => {
    const account = await createAccount();
    const device = await signInDevice(account.email);
    await device.client.auth.updateUser({ data: { locale: "he" } });
    await withToken(device.session.access_token)
      .from("profiles")
      .update({ display_name: "Renamed" })
      .eq("id", account.id);
    expect(await readsProfile(device.session.access_token)).toBe(true);
  });
});

describe("Realtime broadcast cannot carry client-supplied data", () => {
  /** Joins the user's private channel and records broadcast messages it receives. */
  async function listen(token: string, userId: string) {
    const client = freshClient();
    await client.realtime.setAuth(token);
    const received: unknown[] = [];
    const channel = client.channel(`user:${userId}`, {
      config: { private: true },
    });
    await new Promise<void>((resolve, reject) => {
      channel
        .on("broadcast", { event: "note" }, (message) =>
          received.push(message.payload),
        )
        .subscribe((state) => {
          if (state === "SUBSCRIBED") resolve();
          else reject(new Error(state));
        });
    });
    return { client, channel, received };
  }

  it("signed-in users cannot publish to private channels (no insert policy)", async () => {
    const account = await createAccount();
    const listener = await listen(
      (await signInDevice(account.email)).session.access_token,
      account.id,
    );
    const sender = await listen(
      (await signInDevice(account.email)).session.access_token,
      account.id,
    );

    // Without acknowledgements, send() only reports that the message left the client.
    await sender.channel.send({
      type: "broadcast",
      event: "note",
      payload: { secret: "from a client" },
    });
    await sleep(2000);
    expect(listener.received).toEqual([]);

    // Control: the listener does receive messages the server is allowed to send.
    await admin
      .channel(`user:${account.id}`, { config: { private: true } })
      .httpSend("note", { from: "server" });
    await vi.waitFor(
      () => expect(listener.received).toEqual([{ from: "server" }]),
      {
        timeout: 5000,
      },
    );

    await listener.client.removeAllChannels();
    await sender.client.removeAllChannels();
  });
});
