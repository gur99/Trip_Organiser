/**
 * Shared trip tasks against the real API and Postgres (M4): real tokens for every
 * role, field-level last write wins under truly concurrent transactions (D46), the
 * assignee foreign key racing a removal, task writes racing permanent deletion, and
 * Realtime change signals that never carry task content.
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
let editor: Account;

beforeAll(async () => {
  [owner, editor] = await Promise.all([
    createAccount("tasks-owner"),
    createAccount("tasks-editor"),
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

async function addTask(
  account: Account,
  tripId: string,
  values: { title: string; assignee_id?: string | null; due_date?: string },
) {
  const { data, error } = await account.client
    .from("tasks")
    .insert({ trip_id: tripId, ...values })
    .select("id")
    .single();
  if (error) throw error;
  return data.id;
}

/** The task as stored (read directly, bypassing RLS). */
async function storedTask(taskId: string) {
  const { data } = await admin
    .from("tasks")
    .select("title, description, assignee_id, due_date, status, version")
    .eq("id", taskId)
    .maybeSingle();
  return data;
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

describe("tasks through the API", () => {
  it("every participant creates, edits, completes and deletes any task", async () => {
    const tripId = await sharedTrip("Desert Loop");
    const taskId = await addTask(owner, tripId, {
      title: "Book the jeep",
      assignee_id: owner.id,
    });

    const seen = await editor.client
      .from("tasks")
      .select("id, title, assignee_id")
      .eq("trip_id", tripId);
    expect(seen.data).toEqual([
      { id: taskId, title: "Book the jeep", assignee_id: owner.id },
    ]);

    const edited = await editor.client
      .from("tasks")
      .update({ title: "Book the 4x4 jeep", due_date: "2026-10-30" })
      .eq("id", taskId)
      .select("version");
    expect(edited.data).toEqual([{ version: 2 }]);

    const completed = await editor.client
      .from("tasks")
      .update({ status: "completed" })
      .eq("id", taskId)
      .select("status, completed_at");
    expect(completed.data?.[0].status).toBe("completed");
    expect(completed.data?.[0].completed_at).not.toBeNull();

    const reopened = await owner.client
      .from("tasks")
      .update({ status: "todo" })
      .eq("id", taskId)
      .select("completed_at");
    expect(reopened.data).toEqual([{ completed_at: null }]);

    const deleted = await editor.client
      .from("tasks")
      .delete()
      .eq("id", taskId)
      .select("id");
    expect(deleted.data).toEqual([{ id: taskId }]);
    expect(await storedTask(taskId)).toBeNull();
  });

  it("an outsider can neither read nor write, and learns nothing", async () => {
    const tripId = await sharedTrip("Private Plans");
    const taskId = await addTask(owner, tripId, { title: "Secret errand" });
    const outsider = await createAccount("tasks-outsider");

    const read = await outsider.client.from("tasks").select("id");
    expect(read.data).toEqual([]);
    const insert = await outsider.client
      .from("tasks")
      .insert({ trip_id: tripId, title: "Intruder" });
    expect(insert.error?.code).toBe("42501");
    const update = await outsider.client
      .from("tasks")
      .update({ title: "Defaced" })
      .eq("id", taskId)
      .select("id");
    expect(update.data).toEqual([]);
    const remove = await outsider.client
      .from("tasks")
      .delete()
      .eq("id", taskId)
      .select("id");
    expect(remove.data).toEqual([]);
    expect((await storedTask(taskId))?.title).toBe("Secret errand");
  });

  it("a revoked session is refused at once, even with a still-valid token", async () => {
    const tripId = await createTrip(owner, "Signed Out Everywhere");
    const member = await createAccount("tasks-revoked");
    await addEditor(tripId, member);
    const taskId = await addTask(owner, tripId, { title: "Pack snacks" });
    expect(
      (await member.client.from("tasks").select("id").eq("trip_id", tripId))
        .data,
    ).toHaveLength(1);

    await sql`delete from auth.sessions where id = ${member.sessionId}`;

    expect(
      (await member.client.from("tasks").select("id").eq("trip_id", tripId))
        .data,
    ).toEqual([]);
    const insert = await member.client
      .from("tasks")
      .insert({ trip_id: tripId, title: "After sign-out" });
    expect(insert.error?.code).toBe("42501");
    const update = await member.client
      .from("tasks")
      .update({ status: "completed" })
      .eq("id", taskId)
      .select("id");
    expect(update.data).toEqual([]);
  });

  it("only participants of the same trip can be assigned", async () => {
    const tripId = await sharedTrip("Assign Rules");
    const otherTrip = await createTrip(owner, "Elsewhere");
    const stranger = await createAccount("tasks-stranger");
    const otherMember = await createAccount("tasks-other-member");
    await addEditor(otherTrip, otherMember);

    for (const assignee of [stranger.id, otherMember.id]) {
      const { error } = await editor.client.from("tasks").insert({
        trip_id: tripId,
        title: "Wrong person",
        assignee_id: assignee,
      });
      expect(error?.code).toBe("23503");
    }
    const taskId = await addTask(editor, tripId, {
      title: "Right person",
      assignee_id: editor.id,
    });
    expect((await storedTask(taskId))?.assignee_id).toBe(editor.id);
  });

  it("parallel edits of different fields from two devices are all kept", async () => {
    const tripId = await sharedTrip("Parallel Fields");
    const taskId = await addTask(owner, tripId, { title: "Buy gas" });

    // Each device sends only the fields it changed (D46); the order is up to the
    // server, and neither may undo the other.
    await Promise.all([
      owner.client
        .from("tasks")
        .update({ title: "Buy gas canisters" })
        .eq("id", taskId),
      editor.client
        .from("tasks")
        .update({ due_date: "2026-10-29" })
        .eq("id", taskId),
      editor.client
        .from("tasks")
        .update({ assignee_id: editor.id })
        .eq("id", taskId),
      owner.client
        .from("tasks")
        .update({ description: "Two of them" })
        .eq("id", taskId),
    ]);

    expect(await storedTask(taskId)).toMatchObject({
      title: "Buy gas canisters",
      description: "Two of them",
      due_date: "2026-10-29",
      assignee_id: editor.id,
      version: 5,
    });
  });
});

describe("concurrent transactions", () => {
  it("edits to different fields both survive, whatever the timing", async () => {
    const tripId = await sharedTrip("Field Merge");
    const taskId = await addTask(owner, tripId, { title: "Check the tires" });

    const first = await sessionAs(owner);
    await first.connection`update public.tasks set title = 'Check all four tires' where id = ${taskId}`;

    const second = await sessionAs(editor);
    const blocked = pending(
      second.connection`update public.tasks set due_date = '2026-10-28' where id = ${taskId}`,
    );
    await waitUntilBlocked(second.pid);
    await first.connection`commit`;
    first.connection.release();

    expect(await blocked).toBeNull();
    await second.connection`commit`;
    second.connection.release();
    expect(await storedTask(taskId)).toMatchObject({
      title: "Check all four tires",
      due_date: "2026-10-28",
      version: 3,
    });
  });

  it("the same field resolves to the last commit, with no lock or error", async () => {
    const tripId = await sharedTrip("Same Field");
    const taskId = await addTask(owner, tripId, { title: "Original" });

    const first = await sessionAs(owner);
    await first.connection`update public.tasks set title = 'From the Owner' where id = ${taskId}`;
    const second = await sessionAs(editor);
    const blocked = pending(
      second.connection`update public.tasks set title = 'From the Editor' where id = ${taskId}`,
    );
    await waitUntilBlocked(second.pid);
    await first.connection`commit`;
    first.connection.release();

    expect(await blocked).toBeNull();
    await second.connection`commit`;
    second.connection.release();
    expect((await storedTask(taskId))?.title).toBe("From the Editor");
  });

  it("why only changed fields are sent: a whole-row write would undo the other edit", async () => {
    // The guard is the client and Server Action sending a patch of changed fields.
    // This shows what that prevents (and that the tests above would notice).
    const tripId = await sharedTrip("Whole Row");
    const taskId = await addTask(owner, tripId, { title: "Rent a stove" });

    const first = await sessionAs(owner);
    await first.connection`update public.tasks set title = 'Rent a camping stove' where id = ${taskId}`;
    const second = await sessionAs(editor);
    // A stale form re-sending every field, including the title it never touched.
    const blocked = pending(
      second.connection`update public.tasks set title = 'Rent a stove', due_date = '2026-10-27' where id = ${taskId}`,
    );
    await waitUntilBlocked(second.pid);
    await first.connection`commit`;
    first.connection.release();
    await blocked;
    await second.connection`commit`;
    second.connection.release();

    expect((await storedTask(taskId))?.title).toBe("Rent a stove");
  });

  it("an assignment that commits first is unassigned by a waiting removal", async () => {
    const tripId = await sharedTrip("Assign Then Remove");
    const leaving = await createAccount("tasks-leaving-1");
    await addEditor(tripId, leaving);
    const taskId = await addTask(owner, tripId, { title: "Fetch the keys" });

    const assigning = await sessionAs(editor);
    await assigning.connection`update public.tasks set assignee_id = ${leaving.id} where id = ${taskId}`;

    const removing = await sessionAs(owner);
    const removal = pending(
      removing.connection`select public.remove_member(${tripId}, ${leaving.id})`,
    );
    await waitUntilBlocked(removing.pid);
    await assigning.connection`commit`;
    assigning.connection.release();

    expect(await removal).toBeNull();
    await removing.connection`commit`;
    removing.connection.release();
    expect((await storedTask(taskId))?.assignee_id).toBeNull();
  });

  it("a removal that commits first makes a waiting assignment fail", async () => {
    const tripId = await sharedTrip("Remove Then Assign");
    const leaving = await createAccount("tasks-leaving-2");
    await addEditor(tripId, leaving);
    const taskId = await addTask(owner, tripId, { title: "Pick up the tent" });

    const removing = await sessionAs(owner);
    await removing.connection`select public.remove_member(${tripId}, ${leaving.id})`;

    const assigning = await sessionAs(editor);
    const assignment = pending(
      assigning.connection`update public.tasks set assignee_id = ${leaving.id} where id = ${taskId}`,
    );
    await waitUntilBlocked(assigning.pid);
    await removing.connection`commit`;
    removing.connection.release();

    expect((await assignment)?.code).toBe("23503");
    await assigning.connection`rollback`;
    assigning.connection.release();
    expect((await storedTask(taskId))?.assignee_id).toBeNull();
  });

  it("a deletion that starts first makes waiting task writes fail", async () => {
    const tripId = await sharedTrip("Closing Down");
    const taskId = await addTask(editor, tripId, { title: "Last errand" });

    const deleting = await sessionAs(owner);
    await deleting.connection`select public.begin_trip_deletion(${tripId}, 'Closing Down')`;

    const writing = await sessionAs(editor);
    const insert = pending(
      writing.connection`insert into public.tasks (trip_id, title) values (${tripId}, 'Too late')`,
    );
    await waitUntilBlocked(writing.pid);
    await deleting.connection`commit`;
    deleting.connection.release();

    const error = await insert;
    expect(error?.code).toBe("55000");
    expect(error?.message).toBe("trip_deletion_in_progress");
    await writing.connection`rollback`;
    writing.connection.release();

    // After the mark, edits and deletes are refused through the API too.
    const update = await editor.client
      .from("tasks")
      .update({ title: "Still too late" })
      .eq("id", taskId);
    expect(update.error?.message).toBe("trip_deletion_in_progress");
    const remove = await editor.client.from("tasks").delete().eq("id", taskId);
    expect(remove.error?.message).toBe("trip_deletion_in_progress");

    // Deletion itself finishes, removing the task with the trip.
    const finish = await owner.client.rpc("delete_trip", {
      p_trip_id: tripId,
      p_confirm_name: "Closing Down",
    });
    expect(finish.error).toBeNull();
    expect(await storedTask(taskId)).toBeNull();
  });

  it("a task write that commits first is removed by the deletion that waited", async () => {
    const tripId = await sharedTrip("Write Then Delete");

    const writing = await sessionAs(editor);
    const [{ id: taskId }] = await writing.connection<{ id: string }[]>`
      insert into public.tasks (trip_id, title) values (${tripId}, 'Just in time') returning id`;

    const deleting = await sessionAs(owner);
    const begin = pending(
      deleting.connection`select public.begin_trip_deletion(${tripId}, 'Write Then Delete')`,
    );
    await waitUntilBlocked(deleting.pid);
    await writing.connection`commit`;
    writing.connection.release();

    expect(await begin).toBeNull();
    await deleting.connection`commit`;
    deleting.connection.release();
    expect(await storedTask(taskId)).not.toBeNull();

    const finish = await owner.client.rpc("delete_trip", {
      p_trip_id: tripId,
      p_confirm_name: "Write Then Delete",
    });
    expect(finish.error).toBeNull();
    expect(await storedTask(taskId)).toBeNull();
  });
});

describe("realtime change signals", () => {
  const channels: RealtimeChannel[] = [];

  afterAll(async () => {
    await Promise.all(channels.map((channel) => channel.unsubscribe()));
  });

  /** Subscribes like TripLiveUpdates and records every signal payload. */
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

  it("task changes move only the tasks counter and carry no task content", async () => {
    const tripId = await sharedTrip("Live Tasks");
    const watch = await watchTrip(editor, tripId);
    expect(watch.state).toBe("SUBSCRIBED");
    await untilFlowing(tripId, watch.payloads);

    const secretTitle = `Hide the spare key ${randomUUID().slice(0, 6)}`;
    const secretNote = `Under the blue rock ${randomUUID().slice(0, 6)}`;
    const taskId = await addTask(owner, tripId, {
      title: secretTitle,
      assignee_id: editor.id,
    });
    await owner.client
      .from("tasks")
      .update({ description: secretNote, status: "completed" })
      .eq("id", taskId);
    await owner.client.from("tasks").delete().eq("id", taskId);

    for (
      let attempt = 0;
      attempt < 20 && watch.payloads.length < 3;
      attempt++
    ) {
      await sleep(250);
    }
    expect(watch.payloads).toHaveLength(3);
    const versions = watch.payloads.map((payload) => payload.tasks_version);
    expect(versions).toEqual([...versions].sort());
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
    for (const secret of [secretTitle, secretNote, taskId, editor.id]) {
      expect(everything).not.toContain(secret);
    }
  });

  it("an outsider cannot join the trip's channel to hear about tasks", async () => {
    const tripId = await sharedTrip("Closed Tasks Channel");
    const outsider = await createAccount("tasks-eavesdropper");
    const { state } = await watchTrip(outsider, tripId);
    expect(state).toBe("CHANNEL_ERROR");
  });
});
