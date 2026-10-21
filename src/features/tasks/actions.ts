"use server";

import type { TaskStatus } from "@/domain/task-due";
import { tripIdSchema } from "@/features/trips/schemas";
import { endSessionIfRevoked, requireActiveUser } from "@/lib/auth/session";
import type { Database } from "@/lib/supabase/database.types";
import { createClient } from "@/lib/supabase/server";

import { type TaskErrorKey, taskWriteError } from "./errors";
import {
  type NewTaskInput,
  newTaskSchema,
  type TaskField,
  taskFieldErrors,
  taskIdSchema,
  type TaskPatchInput,
  taskPatchSchema,
  type TaskValidationKey,
} from "./schemas";
import { type Task, TASK_COLUMNS, toTask } from "./tasks";

/**
 * Task mutations (M4). Every participant may change every task of their trip; the
 * database enforces membership (RLS), the assignee rule (foreign key) and the
 * deletion guard. Callers keep their own input on failure; messages are translation
 * keys under `tasks.errors` / `tasks.validation`.
 */

type TaskFailure = {
  ok: false;
  errorKey: TaskErrorKey;
  fieldErrors?: Partial<Record<TaskField, TaskValidationKey>>;
};
export type TaskResult = { ok: true; task: Task } | TaskFailure;
export type TaskDeleteResult = { ok: true } | TaskFailure;

type TaskUpdate = Database["public"]["Tables"]["tasks"]["Update"];

/** A refused write: a revoked session ends here (cookies cleared, redirect). */
async function writeFailure(error: {
  code?: string;
  message?: string;
}): Promise<TaskFailure> {
  await endSessionIfRevoked();
  return { ok: false, ...taskWriteError(error) };
}

/**
 * Nothing matched the task id: the session ended (handled first), the caller is no
 * longer a participant, or the task was deleted by someone else.
 */
async function missingTask(tripId: string): Promise<TaskFailure> {
  await endSessionIfRevoked();
  const supabase = await createClient();
  const { data } = await supabase
    .from("trip_signals")
    .select("id")
    .eq("trip_id", tripId)
    .maybeSingle();
  return { ok: false, errorKey: data ? "taskNotFound" : "tripNotFound" };
}

/** Quick add (title, plus the caller as assignee when added from Mine; D45). */
export async function createTask(
  tripId: string,
  input: NewTaskInput,
): Promise<TaskResult> {
  await requireActiveUser();
  if (!tripIdSchema.safeParse(tripId).success) {
    return { ok: false, errorKey: "tripNotFound" };
  }
  const parsed = newTaskSchema.safeParse(input);
  if (!parsed.success) {
    return {
      ok: false,
      errorKey: "invalid",
      fieldErrors: taskFieldErrors(parsed.error),
    };
  }

  const supabase = await createClient();
  const { data, error } = await supabase
    .from("tasks")
    .insert({
      trip_id: tripId,
      title: parsed.data.title,
      assignee_id: parsed.data.assigneeId,
    })
    .select(TASK_COLUMNS)
    .single();
  if (error) return writeFailure(error);
  return { ok: true, task: toTask(data) };
}

/**
 * Saves only the fields the user changed (D46). One UPDATE touches just those
 * columns, so other people's concurrent edits to other fields are kept, and the
 * same field resolves to the last save. No version check, no lock.
 */
export async function updateTask(
  tripId: string,
  taskId: string,
  patch: TaskPatchInput,
): Promise<TaskResult> {
  await requireActiveUser();
  return applyUpdate(tripId, taskId, patch);
}

/** The row checkbox and the status tiles: completing, reopening (→ To do), In progress. */
export async function setTaskStatus(
  tripId: string,
  taskId: string,
  status: TaskStatus,
): Promise<TaskResult> {
  await requireActiveUser();
  return applyUpdate(tripId, taskId, { status });
}

/** Shared by updateTask and setTaskStatus (the caller has checked the session). */
async function applyUpdate(
  tripId: string,
  taskId: string,
  patch: TaskPatchInput,
): Promise<TaskResult> {
  if (
    !tripIdSchema.safeParse(tripId).success ||
    !taskIdSchema.safeParse(taskId).success
  ) {
    return { ok: false, errorKey: "taskNotFound" };
  }
  const parsed = taskPatchSchema.safeParse(patch);
  if (!parsed.success) {
    return {
      ok: false,
      errorKey: "invalid",
      fieldErrors: taskFieldErrors(parsed.error),
    };
  }

  const changes: TaskUpdate = {};
  const values = parsed.data;
  if (values.title !== undefined) changes.title = values.title;
  if (values.description !== undefined) {
    changes.description = values.description;
  }
  if (values.dueDate !== undefined) changes.due_date = values.dueDate;
  if (values.assigneeId !== undefined) changes.assignee_id = values.assigneeId;
  if (values.status !== undefined) changes.status = values.status;

  const supabase = await createClient();
  const { data, error } = await supabase
    .from("tasks")
    .update(changes)
    .eq("id", taskId)
    .eq("trip_id", tripId)
    .select(TASK_COLUMNS);
  if (error) return writeFailure(error);
  if (!data.length) return missingTask(tripId);
  return { ok: true, task: toTask(data[0]) };
}

/**
 * Deletes a task (any participant). A task someone else already deleted counts as
 * deleted; a trip the caller can no longer reach does not.
 */
export async function deleteTask(
  tripId: string,
  taskId: string,
): Promise<TaskDeleteResult> {
  await requireActiveUser();
  if (
    !tripIdSchema.safeParse(tripId).success ||
    !taskIdSchema.safeParse(taskId).success
  ) {
    return { ok: false, errorKey: "taskNotFound" };
  }
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("tasks")
    .delete()
    .eq("id", taskId)
    .eq("trip_id", tripId)
    .select("id");
  if (error) return writeFailure(error);
  if (!data.length) {
    const missing = await missingTask(tripId);
    return missing.errorKey === "taskNotFound" ? { ok: true } : missing;
  }
  return { ok: true };
}
