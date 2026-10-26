/**
 * Personal equipment against the real API and Postgres (M6): real tokens for the Trip
 * Owner, Editors, an outsider and a revoked session (D16); nothing about a private
 * list reaches anyone else through REST, RPC or Realtime (D17, D41); leaving, removal
 * and trip deletion delete the lists (D21); templates add personal items only to the
 * caller's list, also when applied concurrently (D20).
 */
import { randomUUID } from "node:crypto";

import type { RealtimeChannel } from "@supabase/supabase-js";
import { afterAll, beforeAll, describe, expect, it } from "vitest";

import { personalWriteError } from "@/features/personal-equipment/errors";
import {
  countPersonalItems,
  fetchPersonalItems,
} from "@/features/personal-equipment/personal-equipment";

import {
  type Account,
  addEditor,
  admin,
  createAccount,
  createTrip,
  realtimeClient,
  sql,
} from "./helpers";

const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

let owner: Account;
let editor: Account;
let other: Account;

beforeAll(async () => {
  [owner, editor, other] = await Promise.all([
    createAccount("personal-owner"),
    createAccount("personal-editor"),
    createAccount("personal-other"),
  ]);
});

afterAll(async () => {
  await sql.end();
});

/** A trip owned by `owner` with `editor` and `other` as Editors. */
async function sharedTrip(name: string) {
  const tripId = await createTrip(owner, name);
  await addEditor(tripId, editor);
  await addEditor(tripId, other);
  return tripId;
}

/** A name nobody else could produce, so finding it anywhere means it leaked. */
const marker = (label: string) => `${label} ${randomUUID().slice(0, 8)}`;

async function addPersonal(account: Account, tripId: string, name: string) {
  const { data, error } = await account.client
    .from("personal_items")
    .insert({ trip_id: tripId, name, notes: `${name} notes` })
    .select("id, user_id")
    .single();
  if (error) throw error;
  return data;
}

/** The user's list in the trip as stored (read directly, bypassing RLS). */
async function storedList(tripId: string, userId: string) {
  const rows = await sql<{ name: string }[]>`
    select name from public.personal_items
     where trip_id = ${tripId} and user_id = ${userId} order by name`;
  return rows.map((row) => row.name);
}

async function counters(tripId: string) {
  const [row] =
    await sql`select details_version, members_version, tasks_version, equipment_version
                            from public.trip_signals where trip_id = ${tripId}`;
  return row;
}

describe("privacy through the API", () => {
  it("only the owner of an item reads or changes it; the Trip Owner gets nothing", async () => {
    const tripId = await sharedTrip("Private Lists");
    const passport = marker("Passport");
    const item = await addPersonal(editor, tripId, passport);
    expect(item.user_id).toBe(editor.id);
    await addPersonal(owner, tripId, "Owner's headlamp");

    const own = await editor.client
      .from("personal_items")
      .select("name, status, quantity")
      .eq("trip_id", tripId);
    expect(own.data).toEqual([
      { name: passport, status: "not_ready", quantity: 1 },
    ]);

    // The Trip Owner: reads by trip, by id and counts see only their own row.
    const byTrip = await owner.client
      .from("personal_items")
      .select("name")
      .eq("trip_id", tripId);
    expect(byTrip.data).toEqual([{ name: "Owner's headlamp" }]);
    const byId = await owner.client
      .from("personal_items")
      .select("*")
      .eq("id", item.id);
    expect(byId.error).toBeNull();
    expect(byId.data).toEqual([]);
    const count = await owner.client
      .from("personal_items")
      .select("*", { count: "exact", head: true })
      .eq("trip_id", tripId);
    expect(count.count).toBe(1);

    // Writes match nothing (zero rows, no error), so nothing reveals the row exists.
    const update = await owner.client
      .from("personal_items")
      .update({ name: "Hacked", status: "packed" })
      .eq("id", item.id)
      .select("id");
    expect(update.error).toBeNull();
    expect(update.data).toEqual([]);
    const remove = await owner.client
      .from("personal_items")
      .delete()
      .eq("id", item.id)
      .select("id");
    expect(remove.error).toBeNull();
    expect(remove.data).toEqual([]);

    // Planting an item in someone else's list is refused by the column grant.
    const plant = await owner.client.from("personal_items").insert({
      trip_id: tripId,
      user_id: editor.id,
      name: "Planted",
    });
    expect(plant.error?.code).toBe("42501");

    const another = await other.client
      .from("personal_items")
      .select("name")
      .eq("trip_id", tripId);
    expect(another.data).toEqual([]);

    expect(await storedList(tripId, editor.id)).toEqual([passport]);
    const [stored] = await sql<{ status: string; version: number }[]>`
      select status::text, version from public.personal_items where id = ${item.id}`;
    expect(stored).toEqual({ status: "not_ready", version: 1 });
  });

  it("no trip data the Owner can read mentions an Editor's private item", async () => {
    const tripId = await sharedTrip("Payload Sweep");
    const passport = marker("Passport");
    const notes = `${passport} notes`;
    const item = await addPersonal(editor, tripId, passport);

    const responses = await Promise.all([
      owner.client.from("trips").select("*").eq("id", tripId),
      owner.client.from("my_trips").select("*").eq("id", tripId),
      owner.client.from("trip_members").select("*").eq("trip_id", tripId),
      owner.client.rpc("trip_participants", { p_trip_id: tripId }),
      owner.client.from("profiles").select("*"),
      owner.client.from("trip_signals").select("*").eq("trip_id", tripId),
      owner.client.from("tasks").select("*").eq("trip_id", tripId),
      owner.client.from("group_items").select("*").eq("trip_id", tripId),
      owner.client.from("group_allocations").select("*").eq("trip_id", tripId),
      owner.client.from("personal_items").select("*").eq("trip_id", tripId),
    ]);
    for (const response of responses) expect(response.error).toBeNull();
    const everything = JSON.stringify(responses.map((r) => r.data));
    for (const secret of [passport, notes, item.id]) {
      expect(everything).not.toContain(secret);
    }
  });

  it("outsiders and revoked sessions can neither read nor write", async () => {
    const tripId = await sharedTrip("Locked Out");
    const outsider = await createAccount("personal-outsider");
    const outsiderInsert = await outsider.client
      .from("personal_items")
      .insert({ trip_id: tripId, name: "Intruder" });
    expect(outsiderInsert.error?.code).toBe("42501");

    const revoked = await createAccount("personal-revoked");
    await addEditor(tripId, revoked);
    const mine = await addPersonal(revoked, tripId, marker("Own item"));
    await sql`delete from auth.sessions where id = ${revoked.sessionId}`;

    const read = await revoked.client.from("personal_items").select("id");
    expect(read.data).toEqual([]);
    const insert = await revoked.client
      .from("personal_items")
      .insert({ trip_id: tripId, name: "Late" });
    expect(insert.error?.code).toBe("42501");
    const update = await revoked.client
      .from("personal_items")
      .update({ status: "packed" })
      .eq("id", mine.id)
      .select("id");
    expect(update.data).toEqual([]);
    const remove = await revoked.client
      .from("personal_items")
      .delete()
      .eq("id", mine.id)
      .select("id");
    expect(remove.data).toEqual([]);
    const template = await revoked.client.rpc("apply_template", {
      p_trip_id: tripId,
      p_template_id: randomUUID(),
      p_include_group: false,
      p_include_personal: true,
    });
    expect(template.error).not.toBeNull();

    const [stored] = await sql<{ status: string }[]>`
      select status::text from public.personal_items where id = ${mine.id}`;
    expect(stored.status).toBe("not_ready");
  });
});

describe("membership and deletion", () => {
  it("removal and leaving delete only that user's items in that trip", async () => {
    const tripId = await sharedTrip("Cascade Trip");
    const elsewhere = await createTrip(owner, "Other Trip");
    await addEditor(elsewhere, editor);
    await addPersonal(editor, tripId, "Editor's tent pegs");
    await addPersonal(editor, elsewhere, "Editor's sunglasses");
    await addPersonal(other, tripId, "Other's towel");
    await addPersonal(owner, tripId, "Owner's map");

    const removed = await owner.client.rpc("remove_member", {
      p_trip_id: tripId,
      p_user_id: editor.id,
    });
    expect(removed.error).toBeNull();
    expect(await storedList(tripId, editor.id)).toEqual([]);
    expect(await storedList(elsewhere, editor.id)).toEqual([
      "Editor's sunglasses",
    ]);
    expect(await storedList(tripId, owner.id)).toEqual(["Owner's map"]);

    const left = await other.client.rpc("leave_trip", { p_trip_id: tripId });
    expect(left.error).toBeNull();
    expect(await storedList(tripId, other.id)).toEqual([]);
    expect(await storedList(tripId, owner.id)).toEqual(["Owner's map"]);

    const after = await editor.client
      .from("personal_items")
      .insert({ trip_id: tripId, name: "Back again" });
    expect(after.error?.code).toBe("42501");
  });

  it("permanent deletion removes every participant's list", async () => {
    const tripId = await sharedTrip("Delete Me");
    await addPersonal(editor, tripId, "Editor's boots");
    await addPersonal(owner, tripId, "Owner's boots");

    for (const step of ["begin_trip_deletion", "delete_trip"] as const) {
      const { error } = await owner.client.rpc(step, {
        p_trip_id: tripId,
        p_confirm_name: "Delete Me",
      });
      expect(error).toBeNull();
    }
    const [{ count }] = await sql<{ count: number }[]>`
      select count(*)::int as count from public.personal_items where trip_id = ${tripId}`;
    expect(count).toBe(0);
  });
});

describe("templates", () => {
  let templateId: string;
  let sleepingBag: string;

  beforeAll(async () => {
    const slug = `it_${randomUUID()
      .replace(/[^a-f]/g, "")
      .slice(0, 12)}`;
    const [template] = await sql<{ id: string }[]>`
      insert into public.equipment_templates (slug, position)
      values (${slug}, ${200000 + Math.floor(Math.random() * 100000)}) returning id`;
    templateId = template.id;
    const items = await sql<{ id: string; name: string }[]>`
      insert into public.equipment_template_items
        (template_id, kind, name, category, default_quantity, position)
      values (${templateId}, 'group', 'Tent', 'shelter', 2, 1),
             (${templateId}, 'personal', 'Sleeping bag', 'sleeping', 1, 2),
             (${templateId}, 'personal', 'Headlamp', 'electronics', 1, 3)
      returning id, name`;
    sleepingBag = items.find((item) => item.name === "Sleeping bag")!.id;
  });

  afterAll(async () => {
    await sql`delete from public.equipment_templates where id = ${templateId}`;
  });

  const applyPersonal = (
    account: Account,
    tripId: string,
    personalIds: string[] | null = null,
  ) =>
    account.client.rpc("apply_template", {
      p_trip_id: tripId,
      p_template_id: templateId,
      p_include_group: false,
      p_include_personal: true,
      ...(personalIds ? { p_personal_item_ids: personalIds } : {}),
    });

  it("concurrent applications fill each caller's own list once", async () => {
    const tripId = await sharedTrip("Template Personal");
    const results = await Promise.all([
      applyPersonal(owner, tripId),
      applyPersonal(owner, tripId),
      applyPersonal(editor, tripId),
    ]);
    for (const result of results) expect(result.error).toBeNull();
    const ownerAdded = results
      .slice(0, 2)
      .map((result) => result.data?.[0].personal_added)
      .sort();
    expect(ownerAdded).toEqual([0, 2]);
    expect(results[2].data?.[0]).toEqual({
      added: 0,
      skipped: 0,
      personal_added: 2,
      personal_skipped: 0,
    });

    expect(await storedList(tripId, owner.id)).toEqual([
      "Headlamp",
      "Sleeping bag",
    ]);
    expect(await storedList(tripId, editor.id)).toEqual([
      "Headlamp",
      "Sleeping bag",
    ]);
    expect(await storedList(tripId, other.id)).toEqual([]);
    const { data: shared } = await admin
      .from("group_items")
      .select("id")
      .eq("trip_id", tripId);
    expect(shared).toEqual([]);
  });

  it("a selection adds only the kept items, and another user's list is never compared", async () => {
    const tripId = await sharedTrip("Template Selection");
    await addPersonal(editor, tripId, "Sleeping bag");
    const result = await applyPersonal(other, tripId, [sleepingBag]);
    expect(result.data?.[0]).toMatchObject({
      personal_added: 1,
      personal_skipped: 0,
    });
    expect(await storedList(tripId, other.id)).toEqual(["Sleeping bag"]);
    expect(await storedList(tripId, editor.id)).toEqual(["Sleeping bag"]);
  });
});

describe("realtime", () => {
  const channels: RealtimeChannel[] = [];

  afterAll(async () => {
    await Promise.all(channels.map((channel) => channel.unsubscribe()));
  });

  it("personal changes move no shared counter and are never broadcast", async () => {
    const tripId = await sharedTrip("Quiet Lists");

    // The Trip Owner listens to the trip's change signals...
    const signalClient = await realtimeClient(owner.accessToken);
    const signals: Record<string, unknown>[] = [];
    const signalChannel = signalClient.channel(`trip:${tripId}`, {
      config: { private: true },
    });
    const signalState = await new Promise<string>((resolve) => {
      signalChannel
        .on(
          "postgres_changes",
          {
            event: "UPDATE",
            schema: "public",
            table: "trip_signals",
            filter: `trip_id=eq.${tripId}`,
          },
          (payload) => signals.push(payload.new as Record<string, unknown>),
        )
        .subscribe((status) => {
          if (status !== "CLOSED") resolve(status);
        });
    });
    channels.push(signalChannel);
    expect(signalState).toBe("SUBSCRIBED");

    // ...and both the Owner and the item's owner try to listen to the table itself.
    const tablePayloads: unknown[] = [];
    for (const account of [owner, editor]) {
      const client = await realtimeClient(account.accessToken);
      const channel = client.channel(`user:${account.id}`, {
        config: { private: true },
      });
      await new Promise<string>((resolve) => {
        channel
          .on(
            "postgres_changes",
            { event: "*", schema: "public", table: "personal_items" },
            (payload) => tablePayloads.push(payload),
          )
          .subscribe((status) => {
            if (status !== "CLOSED") resolve(status);
          });
      });
      channels.push(channel);
    }

    // Prove the signal channel delivers before checking that nothing arrives.
    for (let attempt = 0; attempt < 60 && signals.length === 0; attempt++) {
      await sql`update public.trip_signals set details_version = details_version + 1 where trip_id = ${tripId}`;
      await sleep(250);
    }
    expect(signals.length).toBeGreaterThan(0);
    signals.length = 0;
    const before = await counters(tripId);

    const passport = marker("Passport");
    const item = await addPersonal(editor, tripId, passport);
    await editor.client
      .from("personal_items")
      .update({ status: "packed", notes: `${passport} renewed` })
      .eq("id", item.id);
    await editor.client.from("personal_items").delete().eq("id", item.id);

    // A control change afterwards: once it arrives, anything earlier would have too.
    await sql`update public.trip_signals set details_version = details_version + 1 where trip_id = ${tripId}`;
    for (let attempt = 0; attempt < 40 && signals.length === 0; attempt++) {
      await sleep(250);
    }
    expect(signals).toHaveLength(1);
    expect(Number(signals[0].equipment_version)).toBe(
      Number(before.equipment_version),
    );
    expect(tablePayloads).toEqual([]);
    const after = await counters(tripId);
    expect({ ...after, details_version: before.details_version }).toEqual(
      before,
    );
  });
});

describe("data layer (Phase 2)", () => {
  it("fetchers return only the caller's own list, whoever's id they are given", async () => {
    const tripId = await sharedTrip("Fetchers");
    const passport = marker("Passport");
    await addPersonal(editor, tripId, passport);
    await addPersonal(owner, tripId, "Owner's map");

    const own = await fetchPersonalItems(editor.client, tripId, editor.id);
    expect(own.map((item) => item.name)).toEqual([passport]);
    expect(own[0]).toMatchObject({ quantity: 1, status: "not_ready" });
    expect(own[0]).not.toHaveProperty("userId");
    expect(await countPersonalItems(editor.client, tripId, editor.id)).toBe(1);

    // The Trip Owner asking for the Editor's list by id gets nothing.
    expect(await fetchPersonalItems(owner.client, tripId, editor.id)).toEqual(
      [],
    );
    expect(await countPersonalItems(owner.client, tripId, editor.id)).toBe(0);
    expect(await countPersonalItems(owner.client, tripId, owner.id)).toBe(1);
    expect(
      JSON.stringify(await fetchPersonalItems(owner.client, tripId, owner.id)),
    ).not.toContain(passport);
  });

  it("real database refusals map to message keys and fields", async () => {
    const tripId = await sharedTrip("Mapped Errors");
    const insert = (account: Account, row: Record<string, unknown>) =>
      account.client
        .from("personal_items")
        .insert({ trip_id: tripId, name: "Item", ...row } as never);

    const quantity = await insert(editor, { quantity: 0 });
    expect(personalWriteError(quantity.error!)).toEqual({
      errorKey: "invalid",
      fieldErrors: { quantity: "quantityInvalid" },
    });
    const both = await insert(editor, {
      category: "tools",
      custom_category: "Mine",
    });
    expect(personalWriteError(both.error!)).toEqual({
      errorKey: "invalid",
      fieldErrors: { category: "categoryInvalid" },
    });
    const notes = await insert(editor, { notes: "x".repeat(2001) });
    expect(personalWriteError(notes.error!)).toEqual({
      errorKey: "invalid",
      fieldErrors: { notes: "notesTooLong" },
    });

    const outsider = await createAccount("personal-mapped-outsider");
    const refused = await outsider.client
      .from("personal_items")
      .insert({ trip_id: tripId, name: "Intruder" });
    expect(personalWriteError(refused.error!)).toEqual({
      errorKey: "tripNotFound",
    });

    const begun = await owner.client.rpc("begin_trip_deletion", {
      p_trip_id: tripId,
      p_confirm_name: "Mapped Errors",
    });
    expect(begun.error).toBeNull();
    const late = await insert(editor, {});
    expect(personalWriteError(late.error!)).toEqual({
      errorKey: "deletionInProgress",
    });
    // An outsider still cannot tell (D55).
    const stillRefused = await outsider.client
      .from("personal_items")
      .insert({ trip_id: tripId, name: "Intruder" });
    expect(personalWriteError(stillRefused.error!)).toEqual({
      errorKey: "tripNotFound",
    });
  });
});
