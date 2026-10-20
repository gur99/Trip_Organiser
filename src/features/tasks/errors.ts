import type { TaskField, TaskValidationKey } from "./schemas";

/** Translation keys under `tasks.errors`. */
export type TaskErrorKey =
  | "unexpected"
  | "tripNotFound"
  | "taskNotFound"
  | "assigneeNotParticipant"
  | "deletionInProgress"
  | "invalid";

/** Database constraint name → the field it belongs to (see the M4 migration). */
const CONSTRAINT_FIELDS: Record<
  string,
  { field: TaskField; key: TaskValidationKey }
> = {
  tasks_title_length: { field: "title", key: "titleTooLong" },
  tasks_description_length: {
    field: "description",
    key: "descriptionTooLong",
  },
  tasks_due_date_iso_range: { field: "dueDate", key: "dueDateInvalid" },
};

interface DatabaseError {
  code?: string;
  message?: string;
}

export type TaskWriteError =
  | { errorKey: TaskErrorKey }
  | {
      errorKey: "invalid";
      fieldErrors: Partial<Record<TaskField, TaskValidationKey>>;
    };

/**
 * Maps a Postgres/PostgREST error from a task write to a message key or a field
 * error. Raw database messages are never shown to users. A refused row-level policy
 * (42501) means the caller cannot reach the trip (no longer a member, or the session
 * ended; the caller checks the session first).
 */
export function taskWriteError(error: DatabaseError): TaskWriteError {
  const message = error.message ?? "";
  if (message.includes("trip_deletion_in_progress")) {
    return { errorKey: "deletionInProgress" };
  }
  if (
    error.code === "23503" &&
    message.includes("tasks_assignee_is_participant")
  ) {
    return { errorKey: "assigneeNotParticipant" };
  }
  if (error.code === "23514") {
    for (const [constraint, { field, key }] of Object.entries(
      CONSTRAINT_FIELDS,
    )) {
      if (message.includes(constraint)) {
        return { errorKey: "invalid", fieldErrors: { [field]: key } };
      }
    }
  }
  if (error.code === "42501") return { errorKey: "tripNotFound" };
  return { errorKey: "unexpected" };
}
