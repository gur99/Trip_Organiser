import { describe, expect, it } from "vitest";

import { taskWriteError } from "./errors";
import {
  newTaskSchema,
  taskFieldErrors,
  taskPatchSchema,
  TASK_LIMITS,
} from "./schemas";

const fieldErrorsOf = (result: ReturnType<typeof taskPatchSchema.safeParse>) =>
  result.success ? {} : taskFieldErrors(result.error);

describe("newTaskSchema (quick add)", () => {
  it("normalizes the title and defaults to unassigned", () => {
    expect(newTaskSchema.parse({ title: "  Café run " })).toEqual({
      title: "Café run",
      assigneeId: null,
    });
  });

  it("accepts an assignee (quick add from Mine)", () => {
    const assigneeId = "7a000000-0000-4000-8000-00000000000a";
    expect(newTaskSchema.parse({ title: "Pack", assigneeId }).assigneeId).toBe(
      assigneeId,
    );
  });

  it("rejects an empty or too long title, counting code points", () => {
    const empty = newTaskSchema.safeParse({ title: "   " });
    expect(empty.success ? null : taskFieldErrors(empty.error)).toEqual({
      title: "titleRequired",
    });
    const tooLong = newTaskSchema.safeParse({
      title: "x".repeat(TASK_LIMITS.title + 1),
    });
    expect(tooLong.success ? null : taskFieldErrors(tooLong.error)).toEqual({
      title: "titleTooLong",
    });
    // 200 emoji are 400 UTF-16 units but 200 code points, as Postgres counts.
    expect(
      newTaskSchema.safeParse({ title: "🏕".repeat(TASK_LIMITS.title) }).success,
    ).toBe(true);
  });
});

describe("taskPatchSchema (details sheet saves)", () => {
  it("keeps only the fields that were sent", () => {
    expect(taskPatchSchema.parse({ dueDate: "2026-11-01" })).toEqual({
      dueDate: "2026-11-01",
    });
  });

  it("clears optional fields with empty values", () => {
    expect(
      taskPatchSchema.parse({
        description: "  ",
        dueDate: "",
        assigneeId: null,
      }),
    ).toEqual({ description: null, dueDate: null, assigneeId: null });
  });

  it("refuses an empty patch and unknown fields", () => {
    expect(taskPatchSchema.safeParse({}).success).toBe(false);
    expect(
      taskPatchSchema.safeParse({ title: "Ok", version: 3 } as never).success,
    ).toBe(false);
    expect(
      taskPatchSchema.safeParse({ completedAt: "2026-01-01" } as never).success,
    ).toBe(false);
  });

  it("validates each field", () => {
    expect(
      fieldErrorsOf(
        taskPatchSchema.safeParse({
          title: "",
          description: "x".repeat(TASK_LIMITS.description + 1),
          dueDate: "2026-02-30",
          assigneeId: "not-a-user",
          status: "done" as never,
        }),
      ),
    ).toEqual({
      title: "titleRequired",
      description: "descriptionTooLong",
      dueDate: "dueDateInvalid",
      assigneeId: "assigneeInvalid",
      status: "statusInvalid",
    });
  });

  it("accepts the three statuses", () => {
    for (const status of ["todo", "in_progress", "completed"] as const) {
      expect(taskPatchSchema.parse({ status })).toEqual({ status });
    }
  });
});

describe("taskWriteError", () => {
  it("maps database errors to translation keys, never raw text", () => {
    expect(
      taskWriteError({ code: "55000", message: "trip_deletion_in_progress" }),
    ).toEqual({ errorKey: "deletionInProgress" });
    expect(
      taskWriteError({
        code: "23503",
        message:
          'insert or update on table "tasks" violates foreign key constraint "tasks_assignee_is_participant"',
      }),
    ).toEqual({ errorKey: "assigneeNotParticipant" });
    expect(
      taskWriteError({
        code: "23514",
        message:
          'new row for relation "tasks" violates check constraint "tasks_title_length"',
      }),
    ).toEqual({ errorKey: "invalid", fieldErrors: { title: "titleTooLong" } });
    expect(
      taskWriteError({
        code: "42501",
        message: 'new row violates row-level security policy for table "tasks"',
      }),
    ).toEqual({ errorKey: "tripNotFound" });
    expect(taskWriteError({ code: "XX000", message: "boom" })).toEqual({
      errorKey: "unexpected",
    });
  });
});
