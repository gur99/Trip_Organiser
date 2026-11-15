/**
 * Group equipment against the real API and Postgres (M5): real tokens for every role,
 * the quantity invariant under truly concurrent transactions (D18), the lock order and
 * deferred change signals that keep membership removal, allocations and trip deletion
 * free of deadlocks (D51), Realtime signals that never carry equipment content, and a
 * randomized soak test across five clients.
 */
import { randomUUID } from "node:crypto";

import type { RealtimeChannel } from "@supabase/supabase-js";
import { afterAll, beforeAll, describe, expect, it } from "vitest";

import {
  fetchEquipment,
  fetchTemplates,
} from "@/features/group-equipment/equipment";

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
let editor: Account;

beforeAll(async () => {
  [owner, editor] = await Promise.all([
    createAccount("equipment-owner"),
    createAccount("equipment-editor"),
  ]);
});

afterAll(async () => {
  await sql.end();
});

/** A trip owned by `owner` with `editor` as an Editor. */
async function sharedTrip(name: string) {
  const tripId = await createTrip(owner, name);
  await addEditor(tripId, editor);
  return tripId;
}

async function addItem(
  account: Account,
  tripId: string,
  name: string,
  quantityRequired: number,
) {
  const { data, error } = await account.client
    .from("group_items")
    .insert({ trip_id: tripId, name, quantity_required: quantityRequired })
    .select("id")
    .single();
  if (error) throw error;
  return data.id;
}

async function assign(
  account: Account,
  itemId: string,
  userId: string,
  quantity: number,
  expected = 0,
) {
  const { data, error } = await account.client.rpc("set_allocation", {
    p_item_id: itemId,
    p_user_id: userId,
    p_quantity: quantity,
    p_expected_quantity: expected,
  });
  if (error) throw error;
  return data;
}

/** Every share of the item as stored (read directly, bypassing RLS). */
async function shares(itemId: string) {
  return sql<
    { user_id: string; quantity: number; status: string; version: number }[]
  >`select user_id, quantity, status::text, version from public.group_allocations
     where item_id = ${itemId} order by user_id`;
}

async function shareOf(itemId: string, userId: string) {
  return (await shares(itemId)).find((share) => share.user_id === userId);
}

async function counters(tripId: string) {
  const [row] = await sql<
    {
      details_version: string;
      members_version: string;
      tasks_version: string;
      equipment_version: string;
    }[]
  >`select details_version, members_version, tasks_version, equipment_version
      from public.trip_signals where trip_id = ${tripId}`;
  return row;
}

/**
 * Wraps a statement sent on a reserved connection that is expected to block, so it is
 * sent at once (postgres.js queries are lazy until awaited) and resolves to its
 * error, or null.
 */
function pending(promise: Promise<unknown>) {
  return promise.then(
    () => null,
    (error: Error & { code?: string }) => error,
  );
}

describe("group equipment through the API", () => {
  it("every participant manages items, shares and statuses; the totals hold", async () => {
    const tripId = await sharedTrip("Wadi Camp");
    const tent = await addItem(editor, tripId, "Tent", 4);

    expect(await assign(editor, tent, owner.id, 2)).toBe("ok");
    expect(await assign(owner, tent, editor.id, 2)).toBe("ok");
    const over = await owner.client.rpc("set_allocation", {
      p_item_id: tent,
      p_user_id: owner.id,
      p_quantity: 3,
      p_expected_quantity: 2,
    });
    expect(over.error?.message).toBe("exceeds_remaining");

    // Status: any participant, any share, conditional on the version they saw.
    const packed = await editor.client
      .from("group_allocations")
      .update({ status: "packed" })
      .eq("item_id", tent)
      .eq("user_id", owner.id)
      .eq("version", 1)
      .select("id");
    expect(packed.data).toHaveLength(1);

    const direct = await editor.client
      .from("group_allocations")
      .update({ quantity: 4 } as never)
      .eq("item_id", tent);
    expect(direct.error?.code).toBe("42501");

    // The required quantity is compare-and-set, and never below what is assigned.
    const lowered = await editor.client
      .from("group_items")
      .update({ quantity_required: 3 })
      .eq("id", tent)
      .eq("quantity_required", 4)
      .select("id");
    expect(lowered.error?.message).toBe("required_below_assigned");
    const stale = await editor.client
      .from("group_items")
      .update({ quantity_required: 6 })
      .eq("id", tent)
      .eq("quantity_required", 5)
      .select("id");
    expect(stale.data).toEqual([]);

    expect(await shares(tent)).toHaveLength(2);
  });

  it("a Save (set_allocations) is all or nothing: any refused entry leaves every share as it was", async () => {
    const tripId = await sharedTrip("Atomic Save");
    const tent = await addItem(owner, tripId, "Tent", 4);
    await assign(owner, tent, owner.id, 2);
    await assign(owner, tent, editor.id, 1);
    const outsider = await createAccount("equipment-batch-outsider");
    const before = await shares(tent);
    const countersBefore = await counters(tripId);

    const save = (
      changes: {
        user_id: string;
        quantity: number;
        expected_quantity: number;
      }[],
    ) =>
      editor.client.rpc("set_allocations", {
        p_item_id: tent,
        p_changes: changes,
      });

    // Valid entries first, then a refused one: nothing of the batch is applied.
    const notParticipant = await save([
      { user_id: owner.id, quantity: 0, expected_quantity: 2 },
      { user_id: editor.id, quantity: 2, expected_quantity: 1 },
      { user_id: outsider.id, quantity: 1, expected_quantity: 0 },
    ]);
    expect(notParticipant.error?.message).toBe("not_a_participant");
    const stale = await save([
      { user_id: owner.id, quantity: 1, expected_quantity: 2 },
      { user_id: editor.id, quantity: 3, expected_quantity: 9 },
    ]);
    expect(stale.error?.message).toBe("allocation_changed");
    const tooMany = await save([
      { user_id: owner.id, quantity: 1, expected_quantity: 2 },
      { user_id: editor.id, quantity: 4, expected_quantity: 1 },
    ]);
    expect(tooMany.error?.message).toBe("exceeds_remaining");
    const malformed = await save([
      { user_id: owner.id, quantity: 1, expected_quantity: 2 },
      { user_id: editor.id, quantity: -1, expected_quantity: 1 },
    ]);
    expect(malformed.error?.message).toBe("invalid_changes");

    expect(await shares(tent)).toEqual(before);
    // Refused Saves commit nothing, so no change signal either.
    expect(await counters(tripId)).toEqual(countersBefore);

    // The same batch without the refused entry is applied whole.
    const applied = await save([
      { user_id: owner.id, quantity: 0, expected_quantity: 2 },
      { user_id: editor.id, quantity: 4, expected_quantity: 1 },
    ]);
    expect(applied.error).toBeNull();
    expect(await shares(tent)).toMatchObject([
      { user_id: editor.id, quantity: 4 },
    ]);
  });

  it("the list read returns every item with its shares through RLS; outsiders get none", async () => {
    const tripId = await sharedTrip("Read Model");
    const tent = await addItem(owner, tripId, "Tent", 4);
    const { error } = await owner.client
      .from("group_items")
      .update({ custom_category: "Evening gear", notes: "Two-room" })
      .eq("id", tent);
    expect(error).toBeNull();
    await assign(owner, tent, editor.id, 2);
    await assign(owner, tent, owner.id, 1);

    const [item] = await fetchEquipment(editor.client, tripId);
    expect(item).toMatchObject({
      id: tent,
      tripId,
      name: "Tent",
      category: { kind: "custom", label: "Evening gear" },
      quantityRequired: 4,
      notes: "Two-room",
    });
    expect(
      item.allocations.map((a) => [a.userId, a.quantity, a.status]),
    ).toEqual(
      [
        [owner.id, 1, "not_ready"],
        [editor.id, 2, "not_ready"],
      ].sort((x, y) => (x[0] as string).localeCompare(y[0] as string)),
    );

    const outsider = await createAccount("equipment-reader");
    expect(await fetchEquipment(outsider.client, tripId)).toEqual([]);

    const templates = await fetchTemplates(editor.client);
    expect(templates.slice(0, 5).map((template) => template.slug)).toEqual([
      "camping",
      "day_hike",
      "long_hike",
      "international_vacation",
      "beach",
    ]);
  });

  it("an outsider and a revoked session can neither read nor change anything", async () => {
    const tripId = await sharedTrip("Closed Camp");
    const tent = await addItem(owner, tripId, "Tent", 2);
    await assign(owner, tent, editor.id, 1);
    const outsider = await createAccount("equipment-outsider");

    const items = await outsider.client
      .from("group_items")
      .select("id")
      .eq("trip_id", tripId);
    expect(items.data).toEqual([]);
    const claim = await outsider.client.rpc("set_allocation", {
      p_item_id: tent,
      p_user_id: outsider.id,
      p_quantity: 1,
      p_expected_quantity: 0,
    });
    expect(claim.error?.message).toBe("item_not_found");

    // Sign out everywhere: the access token keeps a valid signature, but its session
    // is gone, so every check through current_user_id() fails at once.
    const revoked = await createAccount("equipment-revoked");
    await addEditor(tripId, revoked);
    await sql`delete from auth.sessions where id = ${revoked.sessionId}`;
    const read = await revoked.client
      .from("group_allocations")
      .select("id")
      .eq("trip_id", tripId);
    expect(read.data).toEqual([]);
    const write = await revoked.client.rpc("set_allocation", {
      p_item_id: tent,
      p_user_id: revoked.id,
      p_quantity: 1,
      p_expected_quantity: 0,
    });
    expect(write.error?.code).toBe("42501");
  });
});

describe("concurrent transactions", () => {
  it("the item lock makes a second claim wait, then see the first one", async () => {
    const tripId = await sharedTrip("Last Units");
    const chairs = await addItem(owner, tripId, "Chairs", 4);

    const first = await sessionAs(owner);
    await first.connection`select public.set_allocation(${chairs}, ${owner.id}, 3, 0)`;

    const second = await sessionAs(editor);
    const claim = pending(
      second.connection`select public.set_allocation(${chairs}, ${editor.id}, 2, 0)`,
    );
    await waitUntilBlocked(second.pid);
    await first.connection`commit`;
    first.connection.release();

    expect((await claim)?.message).toBe("exceeds_remaining");
    await second.connection`rollback`;
    second.connection.release();
    expect(await shares(chairs)).toMatchObject([
      { user_id: owner.id, quantity: 3 },
    ]);
  });

  it("a stale expected quantity is rejected after waiting for the lock", async () => {
    const tripId = await sharedTrip("Stale Share");
    const stove = await addItem(owner, tripId, "Stove", 3);
    await assign(owner, stove, editor.id, 1);

    const first = await sessionAs(owner);
    await first.connection`select public.set_allocation(${stove}, ${editor.id}, 2, 1)`;
    const second = await sessionAs(editor);
    const edit = pending(
      second.connection`select public.set_allocation(${stove}, ${editor.id}, 3, 1)`,
    );
    await waitUntilBlocked(second.pid);
    await first.connection`commit`;
    first.connection.release();

    expect((await edit)?.message).toBe("allocation_changed");
    await second.connection`rollback`;
    second.connection.release();
    expect((await shareOf(stove, editor.id))?.quantity).toBe(2);
  });

  it("parallel claims for the last units never exceed the required quantity", async () => {
    const tripId = await sharedTrip("Parallel Claims");
    const extras = await Promise.all(
      [1, 2, 3].map((n) => createAccount(`equipment-claimer-${n}`)),
    );
    await Promise.all(extras.map((account) => addEditor(tripId, account)));
    const kayaks = await addItem(owner, tripId, "Kayak", 3);

    const results = await Promise.all(
      [owner, editor, ...extras].map((account) =>
        account.client.rpc("set_allocation", {
          p_item_id: kayaks,
          p_user_id: account.id,
          p_quantity: 1,
          p_expected_quantity: 0,
        }),
      ),
    );
    const failed = results.filter((result) => result.error);
    expect(failed).toHaveLength(2);
    for (const result of failed) {
      expect(result.error?.message).toBe("exceeds_remaining");
    }
    const total = (await shares(kayaks)).reduce(
      (sum, s) => sum + s.quantity,
      0,
    );
    expect(total).toBe(3);
  });

  it("lowering the required quantity and a claim serialize, in either order", async () => {
    const tripId = await sharedTrip("Shrinking Need");
    const mats = await addItem(owner, tripId, "Mats", 4);

    // The claim commits first: the waiting reduction finds too much assigned.
    const claiming = await sessionAs(editor);
    await claiming.connection`select public.set_allocation(${mats}, ${editor.id}, 3, 0)`;
    const reducing = await sessionAs(owner);
    const reduce = pending(
      reducing.connection`update public.group_items set quantity_required = 2
                           where id = ${mats} and quantity_required = 4`,
    );
    await waitUntilBlocked(reducing.pid);
    await claiming.connection`commit`;
    claiming.connection.release();
    expect((await reduce)?.message).toBe("required_below_assigned");
    await reducing.connection`rollback`;
    reducing.connection.release();

    // The reduction commits first: the waiting claim finds less room.
    const reducingFirst = await sessionAs(owner);
    await reducingFirst.connection`update public.group_items set quantity_required = 3
                                    where id = ${mats} and quantity_required = 4`;
    const claimingLater = await sessionAs(editor);
    const claim = pending(
      claimingLater.connection`select public.set_allocation(${mats}, ${owner.id}, 1, 0)`,
    );
    await waitUntilBlocked(claimingLater.pid);
    await reducingFirst.connection`commit`;
    reducingFirst.connection.release();
    expect((await claim)?.message).toBe("exceeds_remaining");
    await claimingLater.connection`rollback`;
    claimingLater.connection.release();
  });

  it("a transfer and a reduction serialize; the total never changes in a transfer", async () => {
    const tripId = await sharedTrip("Moving Shares");
    const lamps = await addItem(owner, tripId, "Lamp", 4);
    await assign(owner, lamps, owner.id, 3);

    const moving = await sessionAs(editor);
    await moving.connection`select public.transfer_allocation(${lamps}, ${owner.id}, ${editor.id}, 2)`;
    const reducing = await sessionAs(owner);
    const reduce = pending(
      reducing.connection`update public.group_items set quantity_required = 2 where id = ${lamps}`,
    );
    await waitUntilBlocked(reducing.pid);
    await moving.connection`commit`;
    moving.connection.release();

    expect((await reduce)?.message).toBe("required_below_assigned");
    await reducing.connection`rollback`;
    reducing.connection.release();
    expect(await shares(lamps)).toEqual(
      expect.arrayContaining([
        expect.objectContaining({ user_id: owner.id, quantity: 1 }),
        expect.objectContaining({ user_id: editor.id, quantity: 2 }),
      ]),
    );
  });

  it("an item deleted while a claim waits makes the claim fail cleanly", async () => {
    const tripId = await sharedTrip("Vanishing Item");
    const grill = await addItem(owner, tripId, "Grill", 1);

    const deleting = await sessionAs(owner);
    await deleting.connection`delete from public.group_items where id = ${grill}`;
    const claiming = await sessionAs(editor);
    const claim = pending(
      claiming.connection`select public.set_allocation(${grill}, ${editor.id}, 1, 0)`,
    );
    await waitUntilBlocked(claiming.pid);
    await deleting.connection`commit`;
    deleting.connection.release();

    expect((await claim)?.message).toBe("item_not_found");
    await claiming.connection`rollback`;
    claiming.connection.release();
  });

  it("a status change based on a share that just grew matches nothing", async () => {
    const tripId = await sharedTrip("Growing Share");
    const pots = await addItem(owner, tripId, "Pot", 3);
    await assign(owner, pots, editor.id, 1);
    await editor.client
      .from("group_allocations")
      .update({ status: "ready" })
      .eq("item_id", pots);

    const raising = await sessionAs(owner);
    const [{ result }] = await raising.connection<{ result: string }[]>`
      select public.set_allocation(${pots}, ${editor.id}, 2, 1) as result`;
    expect(result).toBe("status_reset");

    const packing = await sessionAs(editor);
    const pack = packing.connection`
      update public.group_allocations set status = 'packed'
       where item_id = ${pots} and user_id = ${editor.id} and version = 1`;
    const packed = pack.then((rows) => rows.count);
    await waitUntilBlocked(packing.pid);
    await raising.connection`commit`;
    raising.connection.release();

    expect(await packed).toBe(0);
    await packing.connection`commit`;
    packing.connection.release();
    expect(await shareOf(pots, editor.id)).toMatchObject({
      quantity: 2,
      status: "not_ready",
      version: 2,
    });
  });

  it("a claim racing the removal of its participant fails cleanly or is cascaded", async () => {
    const tripId = await sharedTrip("Claim Versus Removal");
    const tarps = await addItem(owner, tripId, "Tarp", 3);
    const leavingFirst = await createAccount("equipment-leaving-1");
    const leavingSecond = await createAccount("equipment-leaving-2");
    await addEditor(tripId, leavingFirst);
    await addEditor(tripId, leavingSecond);

    // The removal commits first: the waiting claim reports not_a_participant (not a
    // raw foreign-key error).
    const removing = await sessionAs(owner);
    await removing.connection`select public.remove_member(${tripId}, ${leavingFirst.id})`;
    const claiming = await sessionAs(editor);
    const claim = pending(
      claiming.connection`select public.set_allocation(${tarps}, ${leavingFirst.id}, 1, 0)`,
    );
    await waitUntilBlocked(claiming.pid);
    await removing.connection`commit`;
    removing.connection.release();
    const error = await claim;
    expect(error?.code).toBe("23503");
    expect(error?.message).toBe("not_a_participant");
    await claiming.connection`rollback`;
    claiming.connection.release();

    // The claim commits first: the waiting removal deletes the new share.
    const claimingFirst = await sessionAs(editor);
    await claimingFirst.connection`select public.set_allocation(${tarps}, ${leavingSecond.id}, 2, 0)`;
    const removingLater = await sessionAs(owner);
    const removal = pending(
      removingLater.connection`select public.remove_member(${tripId}, ${leavingSecond.id})`,
    );
    await waitUntilBlocked(removingLater.pid);
    await claimingFirst.connection`commit`;
    claimingFirst.connection.release();
    expect(await removal).toBeNull();
    await removingLater.connection`commit`;
    removingLater.connection.release();
    expect(await shares(tarps)).toEqual([]);
  });

  it("trip deletion and allocation changes serialize without deadlocks", async () => {
    // Deletion is marked first: a waiting claim is refused.
    const markedTrip = await sharedTrip("Marked Trip");
    const ropes = await addItem(owner, markedTrip, "Rope", 2);
    const marking = await sessionAs(owner);
    await marking.connection`select public.begin_trip_deletion(${markedTrip}, 'Marked Trip')`;
    const claiming = await sessionAs(editor);
    const claim = pending(
      claiming.connection`select public.set_allocation(${ropes}, ${editor.id}, 1, 0)`,
    );
    await waitUntilBlocked(claiming.pid);
    await marking.connection`commit`;
    marking.connection.release();
    expect((await claim)?.message).toBe("trip_deletion_in_progress");
    await claiming.connection`rollback`;
    claiming.connection.release();

    // A claim holds the trip first: deletion waits for it, then removes everything.
    const busyTrip = await sharedTrip("Busy Trip");
    const flags = await addItem(owner, busyTrip, "Flag", 2);
    const claimingFirst = await sessionAs(editor);
    await claimingFirst.connection`select public.set_allocation(${flags}, ${editor.id}, 2, 0)`;
    const deleting = await sessionAs(owner);
    const begin = pending(
      deleting.connection`select public.begin_trip_deletion(${busyTrip}, 'Busy Trip')`,
    );
    await waitUntilBlocked(deleting.pid);
    await claimingFirst.connection`commit`;
    claimingFirst.connection.release();
    expect(await begin).toBeNull();
    await deleting.connection`commit`;
    deleting.connection.release();

    // delete_trip holds the trip while it cascades: a claim waits, then finds nothing.
    const finishing = await sessionAs(owner);
    await finishing.connection`select public.delete_trip(${busyTrip}, 'Busy Trip')`;
    const late = await sessionAs(editor);
    const lateClaim = pending(
      late.connection`select public.set_allocation(${flags}, ${editor.id}, 1, 2)`,
    );
    await waitUntilBlocked(late.pid);
    await finishing.connection`commit`;
    finishing.connection.release();
    expect((await lateClaim)?.message).toBe("item_not_found");
    await late.connection`rollback`;
    late.connection.release();
    expect(await shares(flags)).toEqual([]);
  });
});

describe("deadlock freedom (D51)", () => {
  /**
   * The removed participant has a task and a share, so removal cascades into two
   * tables: tasks (unassigned) and group_allocations (deleted). A second transaction
   * holds the share's row and has not yet bumped the trip's signal.
   */
  async function removalScenario(name: string) {
    const tripId = await sharedTrip(name);
    const leaving = await createAccount("equipment-deadlock");
    await addEditor(tripId, leaving);
    const tent = await addItem(owner, tripId, "Tent", 2);
    await assign(owner, tent, leaving.id, 1);
    await owner.client
      .from("tasks")
      .insert({ trip_id: tripId, title: "Buy pegs", assignee_id: leaving.id });
    return { tripId, leaving, tent };
  }

  it("removal cascading into a share that a status writer holds waits, then completes", async () => {
    const { tripId, leaving, tent } = await removalScenario("No Deadlock");
    const before = await counters(tripId);

    const writer = await sessionAs(editor);
    await writer.connection`select 1 from public.group_allocations
                             where item_id = ${tent} and user_id = ${leaving.id} for no key update`;
    const remover = await sessionAs(owner);
    const removal = pending(
      remover.connection`select public.remove_member(${tripId}, ${leaving.id})`,
    );
    await waitUntilBlocked(remover.pid);
    const status = pending(
      writer.connection`update public.group_allocations set status = 'ready'
                         where item_id = ${tent} and user_id = ${leaving.id}`,
    );
    expect(await status).toBeNull();
    await writer.connection`commit`;
    writer.connection.release();

    expect(await removal).toBeNull();
    await remover.connection`commit`;
    remover.connection.release();

    expect(await shares(tent)).toEqual([]);
    const after = await counters(tripId);
    expect(BigInt(after.members_version)).toBeGreaterThan(
      BigInt(before.members_version),
    );
    expect(BigInt(after.tasks_version)).toBeGreaterThan(
      BigInt(before.tasks_version),
    );
    expect(BigInt(after.equipment_version)).toBeGreaterThan(
      BigInt(before.equipment_version),
    );
  });

  /**
   * A transaction that writes and then waits for another row (the shape of every
   * multi-statement function) against a single-statement status writer.
   */
  async function writeThenWait(immediate: boolean) {
    const tripId = await sharedTrip(
      immediate ? "Immediate Bumps" : "Deferred Bumps",
    );
    const tent = await addItem(owner, tripId, "Tent", 2);
    await assign(owner, tent, editor.id, 1);
    const [{ id: shareId }] = await sql<{ id: string }[]>`
      select id from public.group_allocations where item_id = ${tent}`;

    const first = await sessionAs(owner);
    const second = await sessionAs(editor);
    if (immediate) {
      await first.connection`set constraints all immediate`;
      await second.connection`set constraints all immediate`;
    }
    await first.connection`update public.group_items set notes = 'Checked' where id = ${tent}`;
    const secondWrite = pending(
      second.connection`update public.group_allocations set status = 'ready' where id = ${shareId}`,
    );
    if (immediate) await waitUntilBlocked(second.pid);
    else expect(await secondWrite).toBeNull();
    const firstWrite = pending(
      first.connection`update public.group_allocations set status = 'packed' where id = ${shareId}`,
    );
    if (!immediate) {
      await waitUntilBlocked(first.pid);
      await second.connection`commit`;
    }
    const errors = await Promise.all([firstWrite, secondWrite]);
    await first.connection`rollback`;
    await second.connection`rollback`;
    first.connection.release();
    second.connection.release();
    return errors.map((error) => error?.code ?? null);
  }

  it("a transaction that writes, then waits for a row, never deadlocks through trip_signals", async () => {
    expect(await writeThenWait(false)).toEqual([null, null]);
  });

  it("why the bumps are deferred: with immediate bumps the same interleaving deadlocks", async () => {
    expect(await writeThenWait(true)).toContain("40P01");
  });

  it("a transfer waiting for a share that a status writer holds decides the reset after the lock", async () => {
    const tripId = await sharedTrip("Transfer Versus Status");
    const cups = await addItem(owner, tripId, "Cups", 4);
    await assign(owner, cups, owner.id, 2);
    await assign(owner, cups, editor.id, 1);

    const writer = await sessionAs(editor);
    await writer.connection`select 1 from public.group_allocations
                             where item_id = ${cups} and user_id = ${editor.id} for no key update`;
    const mover = await sessionAs(owner);
    const transfer = mover.connection<{ result: string }[]>`
      select public.transfer_allocation(${cups}, ${owner.id}, ${editor.id}, 1) as result`;
    const moved = transfer.then(
      ([row]) => row.result,
      (error: Error & { code?: string }) => error.code,
    );
    await waitUntilBlocked(mover.pid);
    await writer.connection`update public.group_allocations set status = 'packed'
                             where item_id = ${cups} and user_id = ${editor.id}`;
    await writer.connection`commit`;
    writer.connection.release();

    expect(await moved).toBe("status_reset");
    await mover.connection`commit`;
    mover.connection.release();
    expect(await shareOf(cups, editor.id)).toMatchObject({
      quantity: 2,
      status: "not_ready",
    });
  });

  it("a batch Save waiting for a status writer is applied whole, without deadlock", async () => {
    const tripId = await sharedTrip("Batch Versus Status");
    const plates = await addItem(owner, tripId, "Plates", 6);
    await assign(owner, plates, owner.id, 3);
    await assign(owner, plates, editor.id, 1);

    const writer = await sessionAs(editor);
    await writer.connection`select 1 from public.group_allocations
                             where item_id = ${plates} and user_id = ${editor.id} for no key update`;
    const saver = await sessionAs(owner);
    const save = saver.connection<{ user_id: string }[]>`
      select user_id from public.set_allocations(${plates}, ${JSON.stringify([
        { user_id: owner.id, quantity: 1, expected_quantity: 3 },
        { user_id: editor.id, quantity: 4, expected_quantity: 1 },
      ])}::text::jsonb)`;
    const saved = save.then(
      (rows) => rows.map((row) => row.user_id),
      (error: Error & { code?: string }) => error.code,
    );
    await waitUntilBlocked(saver.pid);
    await writer.connection`update public.group_allocations set status = 'ready'
                             where item_id = ${plates} and user_id = ${editor.id}`;
    await writer.connection`commit`;
    writer.connection.release();

    expect(await saved).toEqual([editor.id]);
    await saver.connection`commit`;
    saver.connection.release();
    expect(await shares(plates)).toEqual(
      expect.arrayContaining([
        expect.objectContaining({ user_id: owner.id, quantity: 1 }),
        expect.objectContaining({
          user_id: editor.id,
          quantity: 4,
          status: "not_ready",
        }),
      ]),
    );
  });
});

describe("change signals", () => {
  const channels: RealtimeChannel[] = [];

  afterAll(async () => {
    await Promise.all(channels.map((channel) => channel.unsubscribe()));
  });

  async function watchTrip(account: Account, tripId: string) {
    const client = await realtimeClient(account.accessToken);
    const payloads: Record<string, unknown>[] = [];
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
          (payload) => payloads.push(payload.new as Record<string, unknown>),
        )
        .subscribe((status) => {
          if (status !== "CLOSED") resolve(status);
        });
    });
    channels.push(channel);
    return { payloads, state };
  }

  /** Bumps an unrelated counter until the watcher receives it, so later checks mean something. */
  async function untilFlowing(
    tripId: string,
    payloads: Record<string, unknown>[],
  ) {
    for (let attempt = 0; attempt < 60; attempt++) {
      await sql`update public.trip_signals set details_version = details_version + 1 where trip_id = ${tripId}`;
      await sleep(250);
      if (payloads.length > 0) {
        payloads.length = 0;
        return;
      }
    }
    throw new Error("Realtime never delivered a change signal");
  }

  it("equipment changes move only the equipment counter and carry no content", async () => {
    const tripId = await sharedTrip("Live Equipment");
    const watch = await watchTrip(editor, tripId);
    expect(watch.state).toBe("SUBSCRIBED");
    await untilFlowing(tripId, watch.payloads);

    const secretName = `Spare key box ${randomUUID().slice(0, 6)}`;
    const secretNote = `Behind the left wheel ${randomUUID().slice(0, 6)}`;
    const itemId = await addItem(owner, tripId, secretName, 2);
    await owner.client
      .from("group_items")
      .update({ notes: secretNote })
      .eq("id", itemId);
    await assign(owner, itemId, editor.id, 1);

    for (
      let attempt = 0;
      attempt < 20 && watch.payloads.length < 3;
      attempt++
    ) {
      await sleep(250);
    }
    expect(watch.payloads).toHaveLength(3);
    const versions = watch.payloads.map((p) => Number(p.equipment_version));
    expect(versions).toEqual([...versions].sort((a, b) => a - b));
    expect(new Set(watch.payloads.map((p) => p.tasks_version)).size).toBe(1);
    expect(new Set(watch.payloads.map((p) => p.members_version)).size).toBe(1);
    for (const payload of watch.payloads) {
      expect(Object.keys(payload).sort()).toEqual([
        "changed_at",
        "details_version",
        "equipment_version",
        "id",
        "members_version",
        "tasks_version",
        "trip_id",
      ]);
    }
    const everything = JSON.stringify(watch.payloads);
    for (const secret of [secretName, secretNote, itemId, editor.id]) {
      expect(everything).not.toContain(secret);
    }
  });

  it("a rolled-back change moves no counter; a committed one moves it once", async () => {
    const tripId = await sharedTrip("Rolled Back");
    const before = await counters(tripId);

    const undone = await sessionAs(editor);
    await undone.connection`insert into public.group_items (trip_id, name) values (${tripId}, 'Never saved')`;
    await undone.connection`rollback`;
    undone.connection.release();
    expect(await counters(tripId)).toEqual(before);

    const done = await sessionAs(editor);
    await done.connection`insert into public.group_items (trip_id, name) values (${tripId}, 'Saved')`;
    expect(await counters(tripId)).toEqual(before);
    await done.connection`commit`;
    done.connection.release();
    const after = await counters(tripId);
    expect(BigInt(after.equipment_version)).toBe(
      BigInt(before.equipment_version) + BigInt(1),
    );
    expect(after.tasks_version).toBe(before.tasks_version);
  });
});

describe("templates", () => {
  let templateId: string;

  beforeAll(async () => {
    // A private test template (letters only, as the slug format requires).
    const slug = `it_${randomUUID()
      .replace(/[^a-f]/g, "")
      .slice(0, 12)}`;
    const [template] = await sql<{ id: string }[]>`
      insert into public.equipment_templates (slug, position)
      values (${slug}, ${100000 + Math.floor(Math.random() * 100000)}) returning id`;
    templateId = template.id;
    await sql`insert into public.equipment_template_items
                (template_id, kind, name, category, default_quantity, position)
              values (${templateId}, 'group', 'Tent', 'shelter', 2, 1),
                     (${templateId}, 'group', 'Camp stove', 'cooking', 1, 2),
                     (${templateId}, 'personal', 'Sleeping bag', 'sleeping', 1, 3)`;
  });

  afterAll(async () => {
    await sql`delete from public.equipment_templates where id = ${templateId}`;
  });

  it("two participants applying a template at once add each item once", async () => {
    const tripId = await sharedTrip("Template Race");
    const apply = (account: Account) =>
      account.client.rpc("apply_template", {
        p_trip_id: tripId,
        p_template_id: templateId,
        p_include_group: true,
        p_include_personal: false,
      });
    const [first, second] = await Promise.all([apply(owner), apply(editor)]);
    expect(first.error).toBeNull();
    expect(second.error).toBeNull();
    const added = [first.data?.[0].added, second.data?.[0].added].sort();
    expect(added).toEqual([0, 2]);

    const { data } = await admin
      .from("group_items")
      .select("name")
      .eq("trip_id", tripId)
      .order("name");
    expect(data).toEqual([{ name: "Camp stove" }, { name: "Tent" }]);
  });

  it("personal items go only to the caller's own list, never the shared one (M6)", async () => {
    const tripId = await sharedTrip("Template Personal");
    const result = await owner.client.rpc("apply_template", {
      p_trip_id: tripId,
      p_template_id: templateId,
      p_include_group: true,
      p_include_personal: true,
    });
    expect(result.error).toBeNull();
    expect(result.data?.[0]).toEqual({
      added: 2,
      skipped: 0,
      personal_added: 1,
      personal_skipped: 0,
    });
    const { data: shared } = await admin
      .from("group_items")
      .select("name")
      .eq("trip_id", tripId)
      .order("name");
    expect(shared).toEqual([{ name: "Camp stove" }, { name: "Tent" }]);
    const personal = await sql<{ user_id: string; name: string }[]>`
      select user_id, name from public.personal_items where trip_id = ${tripId}`;
    expect(personal).toEqual([{ user_id: owner.id, name: "Sleeping bag" }]);
  });
});

describe("soak", () => {
  it("200 random operations from 5 clients keep every total within the requirement", async () => {
    const tripId = await sharedTrip("Soak Trip");
    const extras = await Promise.all(
      [1, 2, 3].map((n) => createAccount(`equipment-soak-${n}`)),
    );
    await Promise.all(extras.map((account) => addEditor(tripId, account)));
    const clients = [owner, editor, ...extras];
    const items = await Promise.all(
      ["Tent", "Stove", "Chairs"].map((name, n) =>
        addItem(owner, tripId, name, 3 + n),
      ),
    );
    const { data: task } = await owner.client
      .from("tasks")
      .insert({ trip_id: tripId, title: "Soak task" })
      .select("id")
      .single();

    const expected = new Set([
      "exceeds_remaining",
      "allocation_changed",
      "insufficient_source",
      "item_not_found",
      "not_a_participant",
      "required_below_assigned",
      "trip_not_found",
    ]);
    const ops: number[] = [0, 0, 0, 0, 0, 0, 0, 0];
    const unexpected: string[] = [];
    // mulberry32: a small seeded generator, so a failing mix can be replayed.
    let seed = 20261022;
    const random = (n: number) => {
      seed = (seed + 0x6d2b79f5) | 0;
      let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return (((t ^ (t >>> 14)) >>> 0) % 2 ** 32) % n;
    };
    // Each client's steps (item, person, kind) are drawn before anything runs, so the
    // mix is the same on every run. Only the interleaving varies, and with it the
    // values drawn inside a step and which writes are refused.
    const perClient = 40;
    const plans = clients.map(() =>
      Array.from({ length: perClient }, () => ({
        item: random(items.length),
        target: random(clients.length),
        kind: random(8),
      })),
    );

    async function operation(
      actor: Account,
      step: { item: number; target: number; kind: number },
    ) {
      const itemId = items[step.item];
      const target = clients[step.target];
      const current = await shares(itemId);
      const mine = current.find((s) => s.user_id === target.id);
      let error: { code?: string; message: string } | null = null;
      const kind = step.kind;
      ops[kind]++;
      switch (kind) {
        case 0:
        case 1: {
          // Claim or change a share, from a possibly stale read.
          const result = await actor.client.rpc("set_allocation", {
            p_item_id: itemId,
            p_user_id: target.id,
            p_quantity: random(4),
            p_expected_quantity: mine?.quantity ?? 0,
          });
          error = result.error;
          break;
        }
        case 2: {
          const other = clients[random(clients.length)];
          if (other.id === target.id) break;
          const result = await actor.client.rpc("set_allocations", {
            p_item_id: itemId,
            p_changes: [
              {
                user_id: target.id,
                quantity: random(3),
                expected_quantity: mine?.quantity ?? 0,
              },
              {
                user_id: other.id,
                quantity: random(3),
                expected_quantity:
                  current.find((s) => s.user_id === other.id)?.quantity ?? 0,
              },
            ],
          });
          error = result.error;
          break;
        }
        case 3: {
          const source = current[random(Math.max(current.length, 1))];
          if (!source || source.user_id === target.id) break;
          const result = await actor.client.rpc("transfer_allocation", {
            p_item_id: itemId,
            p_from: source.user_id,
            p_to: target.id,
            p_quantity: 1 + random(source.quantity),
          });
          error = result.error;
          break;
        }
        case 4: {
          if (!mine) break;
          const statuses = ["not_ready", "ready", "packed"] as const;
          const result = await actor.client
            .from("group_allocations")
            .update({ status: statuses[random(3)] })
            .eq("item_id", itemId)
            .eq("user_id", target.id)
            .eq("version", mine.version);
          error = result.error;
          break;
        }
        case 5: {
          const [row] = await sql<{ quantity_required: number }[]>`
            select quantity_required from public.group_items where id = ${itemId}`;
          if (!row) break;
          const result = await actor.client
            .from("group_items")
            .update({ quantity_required: 1 + random(6) })
            .eq("id", itemId)
            .eq("quantity_required", row.quantity_required)
            .select("id");
          error = result.error;
          break;
        }
        case 6: {
          const result = await actor.client
            .from("tasks")
            .update({ assignee_id: target.id })
            .eq("id", task!.id);
          error = result.error;
          break;
        }
        case 7: {
          // Membership churn: the Owner removes someone, who is added back.
          if (target.id === owner.id) break;
          const result = await owner.client.rpc("remove_member", {
            p_trip_id: tripId,
            p_user_id: target.id,
          });
          if (result.error && result.error.message !== "member_not_found") {
            error = result.error;
          }
          await admin
            .from("trip_members")
            .upsert(
              { trip_id: tripId, user_id: target.id, role: "editor" },
              { onConflict: "trip_id,user_id", ignoreDuplicates: true },
            );
          break;
        }
      }
      if (error) {
        const key = error.message;
        if (
          !expected.has(key) &&
          !(error.code === "23503" && key.includes("tasks_assignee"))
        ) {
          unexpected.push(`${error.code}: ${error.message}`);
        }
      }
    }

    await Promise.all(
      clients.map(async (actor, n) => {
        for (const step of plans[n]) await operation(actor, step);
      }),
    );

    // Every refusal was an expected one. Which refusals occur depends on timing, so the
    // soak does not require any; the named tests above provoke each one on purpose.
    expect(unexpected).toEqual([]);
    // The mix was real: every kind of operation ran (fixed by the plan).
    expect(ops.every((count) => count > 0)).toBe(true);
    const totals = await sql<
      { id: string; required: number; assigned: number }[]
    >`
      select i.id, i.quantity_required as required, coalesce(sum(a.quantity), 0)::int as assigned
        from public.group_items i left join public.group_allocations a on a.item_id = i.id
       where i.trip_id = ${tripId} group by i.id`;
    for (const total of totals) {
      expect(total.assigned).toBeLessThanOrEqual(total.required);
    }
    // Nobody is assigned a share without being a participant.
    const orphans = await sql`
      select a.id from public.group_allocations a
       where a.trip_id = ${tripId}
         and not exists (select 1 from public.trip_members m
                          where m.trip_id = a.trip_id and m.user_id = a.user_id)`;
    expect(orphans).toHaveLength(0);
  });
});
