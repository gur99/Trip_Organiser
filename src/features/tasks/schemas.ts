import { z } from "zod";

import { isIsoDate, MAX_ISO_DATE, MIN_ISO_DATE } from "@/domain/calendar-date";
import { TASK_STATUSES } from "@/domain/task-due";
import { normalizeText } from "@/features/trips/schemas";

/**
 * Task validation shared by the UI (UX) and the server actions (authoritative). The
 * database enforces the same rules again. Messages are translation keys under
 * `tasks.validation`. Text limits count code points, as Postgres char_length does.
 */
export const TASK_LIMITS = { title: 200, description: 2000 } as const;

export type TaskValidationKey =
  | "titleRequired"
  | "titleTooLong"
  | "descriptionTooLong"
  | "dueDateInvalid"
  | "assigneeInvalid"
  | "statusInvalid";

const codePoints = (value: string) => [...value].length;

export const taskIdSchema = z.uuid();

const title = z
  .string()
  .transform(normalizeText)
  .refine((value) => value.length > 0, { error: "titleRequired" })
  .refine((value) => codePoints(value) <= TASK_LIMITS.title, {
    error: "titleTooLong",
  });

/** Empty or missing → null (no description). */
const description = z
  .string()
  .nullable()
  .transform((value) => {
    const text = value === null ? "" : normalizeText(value);
    return text === "" ? null : text;
  })
  .refine(
    (value) => value === null || codePoints(value) <= TASK_LIMITS.description,
    { error: "descriptionTooLong" },
  );

/** A calendar day ("YYYY-MM-DD") in the trip's time zone; empty or null → no due date. */
const dueDate = z
  .string()
  .trim()
  .nullable()
  .transform((value) => (value === null || value === "" ? null : value))
  .refine(
    (value) =>
      value === null ||
      (isIsoDate(value) && value >= MIN_ISO_DATE && value <= MAX_ISO_DATE),
    { error: "dueDateInvalid" },
  );

/** A participant's user id, or null for Unassigned (the database checks membership). */
const assigneeId = z.uuid({ error: "assigneeInvalid" }).nullable();

export const taskStatusSchema = z.enum(TASK_STATUSES, {
  error: "statusInvalid",
});

/** Quick add: a title, and an assignee when added from the Mine view (D45). */
export const newTaskSchema = z.object({
  title,
  assigneeId: assigneeId.default(null),
});

export type NewTaskInput = z.input<typeof newTaskSchema>;

/**
 * A save from the details sheet: only the fields the user changed (D46). Unknown
 * fields are refused, and at least one field is required.
 */
export const taskPatchSchema = z
  .strictObject({
    title: title.optional(),
    description: description.optional(),
    dueDate: dueDate.optional(),
    assigneeId: assigneeId.optional(),
    status: taskStatusSchema.optional(),
  })
  .refine((patch) => Object.keys(patch).length > 0, { error: "empty" });

export type TaskPatchInput = z.input<typeof taskPatchSchema>;
export type TaskPatch = z.output<typeof taskPatchSchema>;
export type TaskField = keyof TaskPatch;

/** Field → validation key, from a Zod error (the first issue per field wins). */
export function taskFieldErrors(
  error: z.ZodError,
): Partial<Record<TaskField, TaskValidationKey>> {
  const result: Partial<Record<TaskField, TaskValidationKey>> = {};
  for (const issue of error.issues) {
    const field = issue.path[0];
    if (typeof field === "string" && !(field in result)) {
      result[field as TaskField] = issue.message as TaskValidationKey;
    }
  }
  return result;
}
