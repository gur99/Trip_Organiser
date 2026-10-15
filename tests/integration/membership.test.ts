/**
 * Membership and invitation links against the real API and Postgres (M3): real
 * tokens, the failed-attempt limit, caps under parallel requests, deterministic races
 * between transactions, and Realtime change signals for members and removed members.
 */
import { randomUUID } from "node:crypto";

import type { RealtimeChannel } from "@supabase/supabase-js";
import { afterAll, beforeAll, describe, expect, it } from "vitest";

import {
  type Account,
  addEditor,
  admin,
  createAccount,
  createTrip,
  realtimeClient,
  sessionAs,
  sql,
  waitUntilBlocked,
} from "./helpers";

const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

let owner: Account;

beforeAll(async () => {
  owner = await createAccount("member-owner");
});

afterAll(async () => {
  await sql`delete from auth.users where email like 'placeholder-%@example.test'`;
  await sql.end();
});

async function createInvite(account: Account, tripId: string) {
  const { data, error } = await account.client.rpc("create_invite", {
    p_trip_id: tripId,
  });
  if (error) throw error;
  return data[0];
}

async function accept(account: Account, token: string) {
  const { data, error } = await account.client.rpc("accept_invite", {
    p_token: token,
  });
  if (error) throw error;
  return data[0];
}

async function roleIn(tripId: string, userId: string) {
  const { data } = await admin
    .from("trip_members")
    .select("role")
    .eq("trip_id", tripId)
    .eq("user_id", userId)
    .maybeSingle();
  return data?.role ?? null;
}

async function failuresOf(userId: string) {
  const [row] = await sql<{ count: number }[]>`
    select count(*)::int as count from private.invite_accept_failures where user_id = ${userId}`;
  return row.count;
}

/**
 * Adds `count` placeholder participants straight in the database (fast fixtures).
 * Auth cannot read users whose token columns are NULL, so they are set to ''.
 * The placeholders are deleted after the suite.
 */
async function addPlaceholderMembers(tripId: string, count: number) {
  await sql`
    with created as (
      insert into auth.users (instance_id, id, aud, role, email, raw_user_meta_data, created_at, updated_at,
                              confirmation_token, recovery_token, email_change_token_new, email_change)
      select '00000000-0000-0000-0000-000000000000', gen_random_uuid(), 'authenticated', 'authenticated',
             'placeholder-' || gen_random_uuid() || '@example.test', '{"display_name": "Placeholder"}', now(), now(),
             '', '', '', ''
        from generate_series(1, ${count})
      returning id
    )
    insert into public.trip_members (trip_id, user_id, role)
    select ${tripId}, id, 'editor' from created`;
}

describe("invitation links through the API", () => {
  it("a signed-in user joins as an Editor; a visitor without a session cannot", async () => {
    const tripId = await createTrip(owner, "Link Trip");
    const invite = await createInvite(owner, tripId);
    expect(invite.token).toMatch(/^[A-Za-z0-9_-]{43}$/);

    const visitor = await realtimeClient("");
    const anonymous = await visitor.rpc("accept_invite", {
      p_token: invite.token,
    });
    expect(anonymous.error).not.toBeNull();

    const joiner = await createAccount("member-joiner");
    expect(await accept(joiner, invite.token)).toEqual({
      status: "joined",
      trip_id: tripId,
    });
    expect(await roleIn(tripId, joiner.id)).toBe("editor");
  });

  it("only the hash is stored, and nobody can read it, not even the Owner", async () => {
    const tripId = await createTrip(owner, "Hidden Hash");
    const invite = await createInvite(owner, tripId);

    const hash = await owner.client
      .from("trip_invites")
      .select("token_hash")
      .eq("id", invite.invite_id);
    expect(hash.error).not.toBeNull();

    const listed = await owner.client
      .from("trip_invites")
      .select("id, expires_at, use_count")
      .eq("trip_id", tripId);
    expect(listed.data).toHaveLength(1);
    expect(JSON.stringify(listed.data)).not.toContain(invite.token);

    const [stored] = await sql<{ matches: boolean }[]>`
      select token_hash = extensions.digest(
               decode(translate(${invite.token}, '-_', '+/') || '=', 'base64'), 'sha256') as matches
        from public.trip_invites where id = ${invite.invite_id}`;
    expect(stored.matches).toBe(true);
  });

  it("brute force: after 5 failures every attempt is refused, even in a parallel burst", async () => {
    const tripId = await createTrip(owner, "Brute Force");
    const invite = await createInvite(owner, tripId);
    const attacker = await createAccount("member-attacker");

    const guesses = Array.from({ length: 12 }, () =>
      accept(attacker, randomUUID().replaceAll("-", "").padEnd(43, "A")),
    );
    const statuses = (await Promise.all(guesses)).map((r) => r.status);
    expect(statuses.filter((s) => s === "invalid")).toHaveLength(5);
    expect(statuses.filter((s) => s === "rate_limited")).toHaveLength(7);
    expect(await failuresOf(attacker.id)).toBe(5);

    // The real token is refused too while the limit applies.
    expect((await accept(attacker, invite.token)).status).toBe("rate_limited");
    expect(await roleIn(tripId, attacker.id)).toBeNull();
  });

  it("ten people joining at once all get in, and the use count is exact", async () => {
    const tripId = await createTrip(owner, "Busy Link");
    const invite = await createInvite(owner, tripId);
    const people = await Promise.all(
      Array.from({ length: 10 }, (_, i) => createAccount(`member-crowd-${i}`)),
    );

    const results = await Promise.all(
      people.map((person) => accept(person, invite.token)),
    );
    expect(results.every((r) => r.status === "joined")).toBe(true);

    const { data } = await admin
      .from("trip_invites")
      .select("use_count")
      .eq("id", invite.invite_id)
      .single();
    expect(data?.use_count).toBe(10);
    const { count } = await admin
      .from("trip_members")
      .select("*", { count: "exact", head: true })
      .eq("trip_id", tripId);
    expect(count).toBe(11);
  });

  it("parallel requests cannot exceed 20 active links", async () => {
    const tripId = await createTrip(owner, "Many Links");
    const results = await Promise.all(
      Array.from({ length: 25 }, () =>
        owner.client.rpc("create_invite", { p_trip_id: tripId }),
      ),
    );
    expect(results.filter((r) => !r.error)).toHaveLength(20);
    expect(
      results.filter((r) => r.error?.message === "invite_limit_reached"),
    ).toHaveLength(5);
  });

  it("parallel joins cannot exceed 50 participants", async () => {
    const tripId = await createTrip(owner, "Nearly Full");
    await addPlaceholderMembers(tripId, 47); // 48 with the Owner
    const invite = await createInvite(owner, tripId);
    const people = await Promise.all(
      Array.from({ length: 5 }, (_, i) => createAccount(`member-late-${i}`)),
    );

    const statuses = (
      await Promise.all(people.map((person) => accept(person, invite.token)))
    ).map((r) => r.status);
    expect(statuses.filter((s) => s === "joined")).toHaveLength(2);
    expect(statuses.filter((s) => s === "trip_full")).toHaveLength(3);
    const { count } = await admin
      .from("trip_members")
      .select("*", { count: "exact", head: true })
      .eq("trip_id", tripId);
    expect(count).toBe(50);
  });
});

describe("races between transactions", () => {
  /**
   * Starts a statement in an open transaction (postgres.js runs a query only once it
   * is awaited) and resolves to its error, or null.
   */
  function pending(promise: Promise<unknown>) {
    return promise.then(
      () => null,
      (error: Error) => error,
    );
  }

  /** Starts accept_invite in an open transaction; resolves to its status. */
  function pendingAccept(
    session: Awaited<ReturnType<typeof sessionAs>>,
    token: string,
  ) {
    return session.connection<{ status: string }[]>`
      select status from public.accept_invite(${token})`.then(
      (rows) => rows[0].status,
    );
  }

  it("a revocation that commits first makes a waiting accept fail", async () => {
    const tripId = await createTrip(owner, "Revoke First");
    const invite = await createInvite(owner, tripId);
    const joiner = await createAccount("member-race-revoke");

    const revoking = await sessionAs(owner);
    await revoking.connection`select public.revoke_invite(${invite.invite_id})`;

    const joining = await sessionAs(joiner);
    const result = pendingAccept(joining, invite.token);
    await waitUntilBlocked(joining.pid);
    await revoking.connection`commit`;
    revoking.connection.release();

    expect(await result).toBe("invalid");
    await joining.connection`commit`;
    joining.connection.release();
    expect(await roleIn(tripId, joiner.id)).toBeNull();
  });

  it("an accept that commits first is kept; the link is revoked afterwards", async () => {
    const tripId = await createTrip(owner, "Accept First");
    const invite = await createInvite(owner, tripId);
    const joiner = await createAccount("member-race-accept");

    const joining = await sessionAs(joiner);
    const [joined] = await joining.connection<{ status: string }[]>`
      select status from public.accept_invite(${invite.token})`;
    expect(joined.status).toBe("joined");

    const revoking = await sessionAs(owner);
    const revoked = pending(
      revoking.connection`select public.revoke_invite(${invite.invite_id})`,
    );
    await waitUntilBlocked(revoking.pid);
    await joining.connection`commit`;
    joining.connection.release();
    expect(await revoked).toBeNull();
    await revoking.connection`commit`;
    revoking.connection.release();

    expect(await roleIn(tripId, joiner.id)).toBe("editor");
    const late = await createAccount("member-race-late");
    expect((await accept(late, invite.token)).status).toBe("invalid");
  });

  it("nobody can join a trip whose deletion is starting", async () => {
    const tripId = await createTrip(owner, "Closing Down");
    const invite = await createInvite(owner, tripId);
    const joiner = await createAccount("member-race-delete");

    const deleting = await sessionAs(owner);
    await deleting.connection`select public.begin_trip_deletion(${tripId}, 'Closing Down')`;

    const joining = await sessionAs(joiner);
    const result = pendingAccept(joining, invite.token);
    await waitUntilBlocked(joining.pid);
    await deleting.connection`commit`;
    deleting.connection.release();

    expect(await result).toBe("invalid");
    await joining.connection`commit`;
    joining.connection.release();
    expect(await roleIn(tripId, joiner.id)).toBeNull();
  });

  it("two joins through different links cannot both take the last place", async () => {
    const tripId = await createTrip(owner, "Last Place");
    await addPlaceholderMembers(tripId, 48); // 49 with the Owner
    const [first, second] = await Promise.all([
      createInvite(owner, tripId),
      createInvite(owner, tripId),
    ]);
    const [early, late] = await Promise.all([
      createAccount("member-race-early"),
      createAccount("member-race-late-cap"),
    ]);

    const joiningEarly = await sessionAs(early);
    expect(await pendingAccept(joiningEarly, first.token)).toBe("joined");

    // A different link, so only the trip row lock can serialize the two joins.
    const joiningLate = await sessionAs(late);
    const result = pendingAccept(joiningLate, second.token);
    await waitUntilBlocked(joiningLate.pid);
    await joiningEarly.connection`commit`;
    joiningEarly.connection.release();

    expect(await result).toBe("trip_full");
    await joiningLate.connection`commit`;
    joiningLate.connection.release();
    const { count } = await admin
      .from("trip_members")
      .select("*", { count: "exact", head: true })
      .eq("trip_id", tripId);
    expect(count).toBe(50);
  });

  it("a stale Owner request waiting behind a transfer is refused", async () => {
    const tripId = await createTrip(owner, "Handover");
    const [heir, bystander] = await Promise.all([
      createAccount("member-heir"),
      createAccount("member-bystander"),
    ]);
    await addEditor(tripId, heir);
    await addEditor(tripId, bystander);

    // The same Owner, in two tabs: one transfers, the other removes someone.
    const transferring = await sessionAs(owner);
    await transferring.connection`select public.transfer_ownership(${tripId}, ${heir.id})`;

    const removing = await sessionAs(owner);
    const removal = pending(
      removing.connection`select public.remove_member(${tripId}, ${bystander.id})`,
    );
    await waitUntilBlocked(removing.pid);
    await transferring.connection`commit`;
    transferring.connection.release();

    expect((await removal)?.message).toBe("not_owner");
    await removing.connection`rollback`;
    removing.connection.release();

    expect(await roleIn(tripId, owner.id)).toBe("editor");
    expect(await roleIn(tripId, heir.id)).toBe("owner");
    expect(await roleIn(tripId, bystander.id)).toBe("editor");
  });

  it("a transfer to someone who leaves at the same moment fails cleanly", async () => {
    const tripId = await createTrip(owner, "Changing Minds");
    const heir = await createAccount("member-leaver");
    await addEditor(tripId, heir);

    const leaving = await sessionAs(heir);
    await leaving.connection`select public.leave_trip(${tripId})`;

    const transferring = await sessionAs(owner);
    const transfer = pending(
      transferring.connection`select public.transfer_ownership(${tripId}, ${heir.id})`,
    );
    await waitUntilBlocked(transferring.pid);
    await leaving.connection`commit`;
    leaving.connection.release();

    expect((await transfer)?.message).toBe("member_not_found");
    await transferring.connection`rollback`;
    transferring.connection.release();

    // Exactly one Owner, as before.
    expect(await roleIn(tripId, owner.id)).toBe("owner");
    expect(await roleIn(tripId, heir.id)).toBeNull();
  });
});

describe("realtime change signals", () => {
  const channels: RealtimeChannel[] = [];

  afterAll(async () => {
    await Promise.all(channels.map((channel) => channel.unsubscribe()));
  });

  /** Subscribes like useTripRealtime: the private trip channel, signal updates only. */
  async function watchTrip(account: Account, tripId: string) {
    const client = await realtimeClient(account.accessToken);
    const versions: number[] = [];
    const channel = client.channel(`trip:${tripId}`, {
      config: { private: true },
    });
    const state = await new Promise<string>((resolve) => {
      channel
        .on(
          "postgres_changes",
          {
            event: "UPDATE",
            schema: "public",
            table: "trip_signals",
            filter: `trip_id=eq.${tripId}`,
          },
          (payload) =>
            versions.push(
              (payload.new as { members_version: number }).members_version,
            ),
        )
        .subscribe((status) => {
          if (status !== "CLOSED") resolve(status);
        });
    });
    channels.push(channel);
    return { versions, state };
  }

  /** The user's own private channel, where membership notices arrive. */
  async function watchNotices(account: Account) {
    const client = await realtimeClient(account.accessToken);
    const notices: { trip_id: string }[] = [];
    const channel = client.channel(`user:${account.id}`, {
      config: { private: true },
    });
    await new Promise<void>((resolve, reject) => {
      channel
        .on("broadcast", { event: "membership_ended" }, (message) =>
          notices.push(message.payload as { trip_id: string }),
        )
        .subscribe((status) => {
          if (status === "SUBSCRIBED") resolve();
          if (status === "CHANNEL_ERROR" || status === "TIMED_OUT")
            reject(new Error(status));
        });
    });
    channels.push(channel);
    return notices;
  }

  async function bump(tripId: string) {
    await sql`update public.trip_signals set members_version = members_version + 1 where trip_id = ${tripId}`;
  }

  /** Bumps until every watcher has received a signal, so negative checks mean something. */
  async function untilFlowing(tripId: string, watchers: number[][]) {
    for (let attempt = 0; attempt < 60; attempt++) {
      await bump(tripId);
      await sleep(250);
      if (watchers.every((versions) => versions.length > 0)) {
        watchers.forEach((versions) => (versions.length = 0));
        return;
      }
    }
    throw new Error("Realtime never delivered a change signal");
  }

  it("members get signals; a removed member stops at once and is told on their own channel", async () => {
    const tripId = await createTrip(owner, "Live Trip");
    const [stayer, removed] = await Promise.all([
      createAccount("member-stayer"),
      createAccount("member-removed"),
    ]);
    await addEditor(tripId, stayer);
    await addEditor(tripId, removed);

    const stayerWatch = await watchTrip(stayer, tripId);
    const removedWatch = await watchTrip(removed, tripId);
    expect([stayerWatch.state, removedWatch.state]).toEqual([
      "SUBSCRIBED",
      "SUBSCRIBED",
    ]);
    const notices = await watchNotices(removed);
    await untilFlowing(tripId, [stayerWatch.versions, removedWatch.versions]);

    const { error } = await owner.client.rpc("remove_member", {
      p_trip_id: tripId,
      p_user_id: removed.id,
    });
    expect(error).toBeNull();
    await sleep(1500);
    expect(notices).toEqual([expect.objectContaining({ trip_id: tripId })]);
    expect(stayerWatch.versions.length).toBeGreaterThan(0); // the removal itself

    // Later changes reach the remaining member only, on the very same channels.
    stayerWatch.versions.length = 0;
    removedWatch.versions.length = 0;
    await owner.client
      .from("trips")
      .update({ description: "Changed after the removal" })
      .eq("id", tripId);
    await bump(tripId);
    await sleep(2500);
    expect(stayerWatch.versions.length).toBeGreaterThan(0);
    expect(removedWatch.versions).toEqual([]);
  });

  it("a member whose session was revoked stops receiving signals", async () => {
    const tripId = await createTrip(owner, "Revoked Viewer");
    const member = await createAccount("member-revoked");
    await addEditor(tripId, member);
    const watch = await watchTrip(member, tripId);
    await untilFlowing(tripId, [watch.versions]);

    await sql`delete from auth.sessions where id = ${member.sessionId}`;
    await bump(tripId);
    await bump(tripId);
    await sleep(2500);
    expect(watch.versions).toEqual([]);
  });

  it("non-members cannot join a trip's channel", async () => {
    const tripId = await createTrip(owner, "Closed Channel");
    const outsider = await createAccount("member-outsider");
    const { state } = await watchTrip(outsider, tripId);
    expect(state).toBe("CHANNEL_ERROR");
  });

  it("DELETE events, which skip RLS, reveal only a random id", async () => {
    const tripId = await createTrip(owner, "Deleted While Watched");
    const outsider = await createAccount("member-snooper");
    // The worst case: a public channel with no topic policy (hosted projects turn on
    // "private channels only", which rules even this out).
    const client = await realtimeClient(outsider.accessToken);
    const deletes: Record<string, unknown>[] = [];
    const channel = client.channel(`snoop-${randomUUID()}`);
    await new Promise<void>((resolve) => {
      channel
        .on(
          "postgres_changes",
          { event: "DELETE", schema: "public", table: "trip_signals" },
          (payload) => deletes.push(payload.old),
        )
        .subscribe((status) => {
          if (status === "SUBSCRIBED") resolve();
        });
    });
    channels.push(channel);

    // Delete throwaway trips until events flow, then the watched one.
    for (let attempt = 0; attempt < 40 && deletes.length === 0; attempt++) {
      const throwaway = await createTrip(owner, "Throwaway");
      await sql`delete from public.trips where id = ${throwaway}`;
      await sleep(250);
    }
    deletes.length = 0;
    await sql`delete from public.trips where id = ${tripId}`;
    await sleep(2000);

    expect(deletes.length).toBeGreaterThan(0);
    for (const old of deletes) {
      expect(Object.keys(old)).toEqual(["id"]);
      expect(old.id).not.toBe(tripId);
    }
  });
});
