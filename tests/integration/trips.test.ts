/**
 * Trip authorization with real tokens: the database (not the UI) rejects Editors
 * and non-members, and a revoked session loses access to trips immediately.
 */
import { randomUUID } from "node:crypto";

import { afterAll, beforeAll, describe, expect, it } from "vitest";

import {
  type Account,
  addEditor,
  admin,
  createAccount,
  createTrip,
  sql,
  uploadCover,
  webp,
} from "./helpers";

let owner: Account;
let editor: Account;
let outsider: Account;
let tripId: string;

beforeAll(async () => {
  [owner, editor, outsider] = await Promise.all([
    createAccount("trip-owner"),
    createAccount("trip-editor"),
    createAccount("trip-outsider"),
  ]);
  tripId = await createTrip(owner, "Authorization Trip");
  await addEditor(tripId, editor);
});

afterAll(async () => {
  await sql.end();
});

describe("trip access with real tokens", () => {
  it("lets the Owner and Editors read the trip, and nobody else", async () => {
    for (const member of [owner, editor]) {
      const { data } = await member.client
        .from("my_trips")
        .select("id, my_role, participant_count")
        .eq("id", tripId);
      expect(data).toHaveLength(1);
      expect(data![0].participant_count).toBe(2);
    }
    const { data } = await outsider.client
      .from("trips")
      .select("id")
      .eq("id", tripId);
    expect(data).toEqual([]);
  });

  it("rejects an Editor's edit in the database", async () => {
    const { data, error } = await editor.client
      .from("trips")
      .update({ name: "Edited by Editor" })
      .eq("id", tripId)
      .select("id");
    expect(error).toBeNull();
    expect(data).toEqual([]);
    const { data: trip } = await admin
      .from("trips")
      .select("name")
      .eq("id", tripId)
      .single();
    expect(trip!.name).toBe("Authorization Trip");
  });

  it("lets the Owner edit, with a version check", async () => {
    const { data } = await owner.client
      .from("trips")
      .update({ description: "Owner's notes" })
      .eq("id", tripId)
      .eq("version", 1)
      .select("version");
    expect(data).toEqual([{ version: 2 }]);
    const stale = await owner.client
      .from("trips")
      .update({ description: "Stale" })
      .eq("id", tripId)
      .eq("version", 1)
      .select("version");
    expect(stale.data).toEqual([]);
  });

  it("refuses direct inserts, deletes and membership writes", async () => {
    const insert = await owner.client.from("trips").insert({
      name: "Direct",
      start_date: "2026-01-01",
      end_date: "2026-01-02",
      timezone: "UTC",
    });
    expect(insert.error?.code).toBe("42501");
    const remove = await owner.client.from("trips").delete().eq("id", tripId);
    expect(remove.error?.code).toBe("42501");
    const join = await outsider.client
      .from("trip_members")
      .insert({ trip_id: tripId, user_id: outsider.id, role: "owner" });
    expect(join.error?.code).toBe("42501");
  });

  it("rejects deletion by an Editor or a non-member", async () => {
    const byEditor = await editor.client.rpc("begin_trip_deletion", {
      p_trip_id: tripId,
      p_confirm_name: "Authorization Trip",
    });
    expect(byEditor.error?.message).toBe("not_owner");
    const byOutsider = await outsider.client.rpc("begin_trip_deletion", {
      p_trip_id: tripId,
      p_confirm_name: "Authorization Trip",
    });
    expect(byOutsider.error?.message).toBe("trip_not_found");
  });

  it("lets only the Owner upload covers, and members read them", async () => {
    const byOwner = await uploadCover(owner, tripId);
    expect(byOwner.errors).toEqual([null, null]);
    const byEditor = await uploadCover(editor, tripId);
    expect(byEditor.errors.every(Boolean)).toBe(true);
    const byOutsider = await uploadCover(outsider, tripId);
    expect(byOutsider.errors.every(Boolean)).toBe(true);

    const read = await editor.client.storage
      .from("trip-covers")
      .createSignedUrl(`${byOwner.prefix}-cover.webp`, 60);
    expect(read.error).toBeNull();
    const notRead = await outsider.client.storage
      .from("trip-covers")
      .createSignedUrl(`${byOwner.prefix}-cover.webp`, 60);
    expect(notRead.error).not.toBeNull();
  });

  it("refuses SVG and other types the bucket does not allow", async () => {
    const { error } = await owner.client.storage
      .from("trip-covers")
      .upload(
        `${tripId}/${randomUUID()}-cover.webp`,
        new Blob(["<svg/>"], { type: "image/svg+xml" }),
        { contentType: "image/svg+xml" },
      );
    expect(error).not.toBeNull();
  });

  it("cuts off a revoked session from trips at once", async () => {
    const device = await createAccount("trip-revoked");
    const id = await createTrip(device, "Revoked Trip");
    // Password changed elsewhere: every session of the account is revoked.
    await admin.auth.admin.updateUserById(device.id, {
      password: "Changed-elsewhere-7!",
    });

    const read = await device.client.from("trips").select("id").eq("id", id);
    expect(read.data ?? []).toEqual([]);
    const edit = await device.client
      .from("trips")
      .update({ name: "Revoked edit" })
      .eq("id", id)
      .select("id");
    expect(edit.data ?? []).toEqual([]);
    const create = await device.client.rpc("create_trip", {
      p_name: "After revocation",
      p_start_date: "2026-01-01",
      p_end_date: "2026-01-01",
      p_timezone: "UTC",
    });
    expect(create.error).not.toBeNull();
    const upload = await device.client.storage
      .from("trip-covers")
      .upload(`${id}/${randomUUID()}-cover.webp`, webp(), {
        contentType: "image/webp",
      });
    expect(upload.error).not.toBeNull();
  });
});
