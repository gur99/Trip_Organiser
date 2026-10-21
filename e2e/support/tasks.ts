import { createClient } from "@supabase/supabase-js";

import { supabaseSecretKey, supabaseUrl } from "./env";
import { signedInClient } from "./invites";
import type { TestUser } from "./users";

/** Test-only admin client (secret key from .env.e2e.local). Bypasses RLS. */
function admin() {
  return createClient(supabaseUrl(), supabaseSecretKey(), {
    auth: { persistSession: false, autoRefreshToken: false },
  });
}

export interface SeedTask {
  title: string;
  description?: string;
  assigneeId?: string | null;
  dueDate?: string | null;
  status?: "todo" | "in_progress" | "completed";
}

/** Seeds tasks straight into the database (each change still signals the trip). */
export async function seedTasks(tripId: string, tasks: SeedTask[]) {
  const { data, error } = await admin()
    .from("tasks")
    .insert(
      tasks.map((task) => ({
        trip_id: tripId,
        title: task.title,
        description: task.description ?? null,
        assignee_id: task.assigneeId ?? null,
        due_date: task.dueDate ?? null,
        status: task.status ?? "todo",
      })),
    )
    .select("id, title");
  if (error) throw error;
  return Object.fromEntries(data.map((row) => [row.title, row.id]));
}

/** The task as stored, or null once it is deleted. */
export async function getTask(taskId: string) {
  const { data, error } = await admin()
    .from("tasks")
    .select(
      "title, description, assignee_id, due_date, status, completed_at, version",
    )
    .eq("id", taskId)
    .maybeSingle();
  if (error) throw error;
  return data;
}

/** A change made by someone else, outside any browser (for example while offline). */
export async function changeTask(
  taskId: string,
  changes: { status?: SeedTask["status"]; title?: string },
) {
  const { error } = await admin()
    .from("tasks")
    .update(changes)
    .eq("id", taskId);
  if (error) throw error;
}

/** The Owner removes a participant through the real RPC (which also tells them). */
export async function removeParticipant(
  owner: TestUser,
  tripId: string,
  userId: string,
) {
  const client = await signedInClient(owner);
  const { error } = await client.rpc("remove_member", {
    p_trip_id: tripId,
    p_user_id: userId,
  });
  if (error) throw error;
}

/** Today's calendar date in `timeZone`, offset by whole days (as the app computes it). */
export function dayInZone(timeZone: string, offsetDays = 0): string {
  const parts = Object.fromEntries(
    new Intl.DateTimeFormat("en-US", {
      timeZone,
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
    })
      .formatToParts(new Date())
      .map((part) => [part.type, part.value]),
  );
  const date = new Date(
    Date.UTC(Number(parts.year), Number(parts.month) - 1, Number(parts.day)),
  );
  date.setUTCDate(date.getUTCDate() + offsetDays);
  return date.toISOString().slice(0, 10);
}
