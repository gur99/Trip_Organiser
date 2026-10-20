/**
 * Task reads shared by Server Components (initial render) and the client data layer
 * (refetches after a change signal). Every read goes through RLS with the caller's
 * own session; the functions take the Supabase client to use.
 */
import type { SupabaseClient } from "@supabase/supabase-js";

import type { ListTask } from "@/domain/task-due";
import type { Database } from "@/lib/supabase/database.types";

type Client = SupabaseClient<Database>;
type TaskRow = Pick<
  Database["public"]["Tables"]["tasks"]["Row"],
  | "id"
  | "trip_id"
  | "title"
  | "description"
  | "assignee_id"
  | "due_date"
  | "status"
  | "completed_at"
  | "created_at"
  | "version"
>;

export interface Task extends ListTask {
  tripId: string;
  title: string;
  description: string | null;
  version: number;
}

/** Explicit columns: created_by and the timestamps are not part of the UI. */
export const TASK_COLUMNS =
  "id, trip_id, title, description, assignee_id, due_date, status, completed_at, created_at, version";

export function toTask(row: TaskRow): Task {
  return {
    id: row.id,
    tripId: row.trip_id,
    title: row.title,
    description: row.description,
    assigneeId: row.assignee_id,
    dueDate: row.due_date,
    status: row.status,
    completedAt: row.completed_at,
    createdAt: row.created_at,
    version: row.version,
  };
}

/** Every task of the trip (unsorted; see groupTasks). Empty for non-members. */
export async function fetchTasks(
  supabase: Client,
  tripId: string,
): Promise<Task[]> {
  const { data, error } = await supabase
    .from("tasks")
    .select(TASK_COLUMNS)
    .eq("trip_id", tripId);
  if (error) throw error;
  return data.map(toTask);
}
