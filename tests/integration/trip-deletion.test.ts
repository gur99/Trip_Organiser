/**
 * Permanent trip deletion against real Postgres + Storage, with the Owner's own
 * session: the failure matrix, idempotent retries, and the guarantee that cover
 * uploads can never race with deletion and leave orphaned files.
 */
import { randomUUID } from "node:crypto";

import { afterAll, beforeAll, describe, expect, it } from "vitest";

import {
  deleteTripWithFiles,
  supabaseDeletionPorts,
  type TripDeletionPorts,
} from "@/features/trips/delete-trip";

import {
  type Account,
  addEditor,
  admin,
  coverObjectCount,
  createAccount,
  createTrip,
  sql,
  tripExists,
  uploadCover,
  waitUntilBlocked,
} from "./helpers";

let owner: Account;
let editor: Account;

beforeAll(async () => {
  [owner, editor] = await Promise.all([
    createAccount("delete-owner"),
    createAccount("delete-editor"),
  ]);
});

afterAll(async () => {
  await sql.end();
});

const ports = () => supabaseDeletionPorts(owner.client);

/** A trip with an Editor and two uploaded covers (four files). */
async function tripWithCovers(name: string) {
  const tripId = await createTrip(owner, name);
  await addEditor(tripId, editor);
  for (let i = 0; i < 2; i++) {
    const { errors } = await uploadCover(owner, tripId);
    expect(errors).toEqual([null, null]);
  }
  expect(await coverObjectCount(tripId)).toBe(4);
  return tripId;
}

describe("deleting a trip", () => {
  it("removes every file and every row", async () => {
    const tripId = await tripWithCovers("Complete Delete");
    expect(
      await deleteTripWithFiles(ports(), tripId, "Complete Delete"),
    ).toEqual({ status: "deleted" });
    expect(await tripExists(tripId)).toBe(false);
    expect(await coverObjectCount(tripId)).toBe(0);
    const { data: members } = await admin
      .from("trip_members")
      .select("user_id")
      .eq("trip_id", tripId);
    expect(members).toEqual([]);
    // Other participants lose access.
    const { data } = await editor.client
      .from("my_trips")
      .select("id")
      .eq("id", tripId);
    expect(data).toEqual([]);
  });

  it("requires the exact name and changes nothing otherwise", async () => {
    const tripId = await tripWithCovers("Exact Name");
    for (const wrong of ["Exact", "exact name", ""]) {
      expect(await deleteTripWithFiles(ports(), tripId, wrong)).toEqual({
        status: "nameMismatch",
      });
    }
    expect(await tripExists(tripId)).toBe(true);
    expect(await coverObjectCount(tripId)).toBe(4);
    expect(
      await deleteTripWithFiles(
        supabaseDeletionPorts(editor.client),
        tripId,
        "Exact Name",
      ),
    ).toEqual({ status: "notOwner" });
    expect(await coverObjectCount(tripId)).toBe(4);
    expect(await deleteTripWithFiles(ports(), tripId, " Exact Name ")).toEqual({
      status: "deleted",
    });
  });

  it("storage failure: trip data intact, and a retry finishes the job", async () => {
    const tripId = await tripWithCovers("Storage Fails");
    const failing: TripDeletionPorts = {
      ...ports(),
      removeFiles: async () => null,
    };
    expect(await deleteTripWithFiles(failing, tripId, "Storage Fails")).toEqual(
      {
        status: "failed",
        stage: "files",
      },
    );
    expect(await tripExists(tripId)).toBe(true);
    const { data: members } = await admin
      .from("trip_members")
      .select("user_id")
      .eq("trip_id", tripId);
    expect(members).toHaveLength(2);

    // While the deletion is unfinished, no new cover can be added.
    const { errors } = await uploadCover(owner, tripId);
    expect(errors.every(Boolean)).toBe(true);

    expect(await deleteTripWithFiles(ports(), tripId, "Storage Fails")).toEqual(
      {
        status: "deleted",
      },
    );
    expect(await tripExists(tripId)).toBe(false);
    expect(await coverObjectCount(tripId)).toBe(0);
  });

  it("database failure after storage succeeded: trip intact, and a retry finishes", async () => {
    const tripId = await tripWithCovers("Database Fails");
    const failing: TripDeletionPorts = {
      ...ports(),
      deleteTrip: async () => ({ code: "08006", message: "connection lost" }),
    };
    expect(
      await deleteTripWithFiles(failing, tripId, "Database Fails"),
    ).toEqual({
      status: "failed",
      stage: "database",
    });
    expect(await tripExists(tripId)).toBe(true);
    expect(await coverObjectCount(tripId)).toBe(0);

    expect(
      await deleteTripWithFiles(ports(), tripId, "Database Fails"),
    ).toEqual({
      status: "deleted",
    });
    expect(await tripExists(tripId)).toBe(false);
  });

  it("is idempotent: running it twice reports not found the second time", async () => {
    const tripId = await tripWithCovers("Twice");
    expect(await deleteTripWithFiles(ports(), tripId, "Twice")).toEqual({
      status: "deleted",
    });
    expect(await deleteTripWithFiles(ports(), tripId, "Twice")).toEqual({
      status: "notFound",
    });
    expect(await coverObjectCount(tripId)).toBe(0);
  });
});

describe("deletion and concurrent cover uploads", () => {
  /** Opens a transaction that acts as `account` (as PostgREST does for its token). */
  async function sessionAs(account: Account) {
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
   * The Storage API inserts the object row with an admin role after the file has
   * been received (RLS was checked earlier, in a separate transaction). This
   * reproduces that final insert.
   */
  async function storageInsert(tripId: string) {
    const connection = await sql.reserve();
    await connection`begin`;
    const [{ pid }] = await connection<
      { pid: number }[]
    >`select pg_backend_pid() as pid`;
    const name = `${tripId}/${randomUUID()}-cover.webp`;
    const insert = connection`
      insert into storage.objects (bucket_id, name, owner_id)
      values ('trip-covers', ${name}, ${owner.id})`.then(
      () => null,
      (error: Error) => error,
    );
    return { connection, pid, insert };
  }

  it("an upload in flight holds deletion back until its file is visible to the sweep", async () => {
    const tripId = await createTrip(owner, "Upload First");
    const upload = await storageInsert(tripId);
    expect(await upload.insert).toBeNull(); // row inserted, transaction still open

    const deletion = await sessionAs(owner);
    const starting = deletion.connection`
      select public.begin_trip_deletion(${tripId}, 'Upload First')`.then(
      () => null,
      (error: Error) => error,
    );
    // Deletion cannot start while the upload's transaction holds the trip row.
    await waitUntilBlocked(deletion.pid);

    await upload.connection`commit`;
    upload.connection.release();
    expect(await starting).toBeNull();
    await deletion.connection`commit`;
    deletion.connection.release();

    // The committed file is seen and removed; the trip is then deleted.
    expect(await coverObjectCount(tripId)).toBe(1);
    expect(await deleteTripWithFiles(ports(), tripId, "Upload First")).toEqual({
      status: "deleted",
    });
    expect(await coverObjectCount(tripId)).toBe(0);
    expect(await tripExists(tripId)).toBe(false);
  });

  it("once deletion has started, an upload in flight is refused", async () => {
    const tripId = await createTrip(owner, "Deletion First");
    const deletion = await sessionAs(owner);
    await deletion.connection`
      select public.begin_trip_deletion(${tripId}, 'Deletion First')`;

    const upload = await storageInsert(tripId);
    // The upload waits for the deletion's lock on the trip row...
    await waitUntilBlocked(upload.pid);
    await deletion.connection`commit`;
    deletion.connection.release();

    // ...and is refused as soon as the deletion has committed.
    const error = await upload.insert;
    expect(error?.message).toBe("trip_not_accepting_files");
    await upload.connection`rollback`;
    upload.connection.release();

    expect(
      await deleteTripWithFiles(ports(), tripId, "Deletion First"),
    ).toEqual({ status: "deleted" });
    expect(await coverObjectCount(tripId)).toBe(0);
  });

  // End-to-end invariant through the real Storage API. Small uploads pass Storage's
  // RLS pre-check and final insert within milliseconds, so this alone rarely hits
  // the race; the two deterministic tests above prove the lock ordering.
  it("real uploads racing a real deletion never leave files behind", async () => {
    for (let round = 0; round < 3; round++) {
      const name = `Race ${round}`;
      const tripId = await createTrip(owner, name);
      const uploads = Array.from({ length: 6 }, () =>
        uploadCover(owner, tripId),
      );
      const deletion = deleteTripWithFiles(ports(), tripId, name);
      const [outcome] = await Promise.all([deletion, ...uploads]);

      // Whatever the interleaving: the trip is gone and so is every file.
      expect(outcome).toEqual({ status: "deleted" });
      expect(await tripExists(tripId)).toBe(false);
      expect(await coverObjectCount(tripId)).toBe(0);
    }
  });
});
