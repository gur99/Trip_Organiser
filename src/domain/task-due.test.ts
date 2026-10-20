import { describe, expect, it } from "vitest";

import {
  DUE_SOON_DAYS,
  groupTasks,
  type ListTask,
  taskDueState,
  tasksInView,
} from "./task-due";
import { todayInTimeZone } from "./trip-status";

const at = (iso: string) => new Date(iso);

describe("taskDueState", () => {
  const today = "2026-11-10";
  it.each([
    ["2026-11-09", "overdue"],
    ["2025-12-31", "overdue"],
    ["2026-11-10", "dueToday"],
    ["2026-11-11", "dueSoon"],
    ["2026-11-12", "dueSoon"],
    ["2026-11-13", "later"],
    ["2027-01-01", "later"],
  ] as const)("a task due %s is %s", (dueDate, expected) => {
    expect(taskDueState({ dueDate, status: "todo" }, today)).toBe(expected);
    expect(taskDueState({ dueDate, status: "in_progress" }, today)).toBe(
      expected,
    );
  });

  it("due soon covers today and the next two days (D45)", () => {
    expect(DUE_SOON_DAYS).toBe(2);
  });

  it("never highlights completed or undated tasks", () => {
    expect(
      taskDueState({ dueDate: "2026-11-01", status: "completed" }, today),
    ).toBe("none");
    expect(taskDueState({ dueDate: null, status: "todo" }, today)).toBe("none");
  });

  it("works across month and year ends and leap days", () => {
    expect(
      taskDueState({ dueDate: "2027-01-01", status: "todo" }, "2026-12-31"),
    ).toBe("dueSoon");
    expect(
      taskDueState({ dueDate: "2028-03-01", status: "todo" }, "2028-02-28"),
    ).toBe("dueSoon");
    expect(
      taskDueState({ dueDate: "2028-02-29", status: "todo" }, "2028-03-01"),
    ).toBe("overdue");
  });
});

describe("overdue in the trip's time zone", () => {
  const task = { dueDate: "2026-11-01", status: "todo" } as const;

  it("the same instant is overdue for a trip in Kiritimati and not yet due in Pago Pago", () => {
    const now = at("2026-11-01T10:00:00Z");
    // Kiritimati (+14) is already on 2 November; Pago Pago (−11) still on 31 October.
    expect(taskDueState(task, todayInTimeZone("Pacific/Kiritimati", now))).toBe(
      "overdue",
    );
    expect(taskDueState(task, todayInTimeZone("Pacific/Pago_Pago", now))).toBe(
      "dueSoon",
    );
    expect(taskDueState(task, todayInTimeZone("UTC", now))).toBe("dueToday");
  });

  it("turns overdue exactly at the trip's local midnight, not the device's", () => {
    // Kathmandu is +05:45: 2 November starts at 18:15 UTC on 1 November.
    const zone = "Asia/Kathmandu";
    expect(
      taskDueState(task, todayInTimeZone(zone, at("2026-11-01T18:14:59Z"))),
    ).toBe("dueToday");
    expect(
      taskDueState(task, todayInTimeZone(zone, at("2026-11-01T18:15:00Z"))),
    ).toBe("overdue");
  });

  it("is unaffected by a DST change on the due date", () => {
    // Jerusalem leaves DST on 25 October 2026 (+03 → +02); the day is 25 hours long.
    const zone = "Asia/Jerusalem";
    const due = { dueDate: "2026-10-25", status: "todo" } as const;
    expect(
      taskDueState(due, todayInTimeZone(zone, at("2026-10-25T21:59:59Z"))),
    ).toBe("dueToday");
    expect(
      taskDueState(due, todayInTimeZone(zone, at("2026-10-25T22:00:00Z"))),
    ).toBe("overdue");
    // New York starts DST on 8 March 2026 (a 23-hour day).
    const spring = { dueDate: "2026-03-10", status: "todo" } as const;
    expect(
      taskDueState(
        spring,
        todayInTimeZone("America/New_York", at("2026-03-08T05:00:00Z")),
      ),
    ).toBe("dueSoon");
    expect(
      taskDueState(
        spring,
        todayInTimeZone("America/New_York", at("2026-03-08T04:59:59Z")),
      ),
    ).toBe("later");
  });

  it("handles a 30-minute DST shift (Lord Howe Island)", () => {
    const zone = "Australia/Lord_Howe";
    expect(
      taskDueState(task, todayInTimeZone(zone, at("2026-11-01T12:59:59Z"))),
    ).toBe("dueToday");
    expect(
      taskDueState(task, todayInTimeZone(zone, at("2026-11-01T13:00:00Z"))),
    ).toBe("overdue");
  });
});

describe("tasksInView and groupTasks", () => {
  const me = "me";
  let sequence = 0;
  const task = (overrides: Partial<ListTask>): ListTask => {
    sequence += 1;
    return {
      id: `t${String(sequence).padStart(2, "0")}`,
      dueDate: null,
      status: "todo",
      assigneeId: null,
      createdAt: `2026-10-01T10:00:${String(sequence).padStart(2, "0")}Z`,
      completedAt: null,
      ...overrides,
    };
  };
  const today = "2026-11-10";

  const undatedOld = task({});
  const dueLater = task({ dueDate: "2026-11-20", assigneeId: me });
  const dueToday = task({ dueDate: "2026-11-10", status: "in_progress" });
  const overdueLate = task({ dueDate: "2026-11-09", assigneeId: me });
  const overdueEarly = task({ dueDate: "2026-11-01" });
  const undatedNew = task({});
  const doneFirst = task({
    status: "completed",
    dueDate: "2026-11-01",
    completedAt: "2026-11-02T09:00:00Z",
    assigneeId: me,
  });
  const doneLast = task({
    status: "completed",
    completedAt: "2026-11-05T09:00:00Z",
  });
  const all = [
    doneFirst,
    undatedNew,
    dueLater,
    overdueLate,
    doneLast,
    undatedOld,
    dueToday,
    overdueEarly,
  ];

  it("splits into Overdue, Open and Completed, each sorted", () => {
    expect(groupTasks(all, today)).toEqual({
      overdue: [overdueEarly, overdueLate],
      open: [dueToday, dueLater, undatedOld, undatedNew],
      completed: [doneLast, doneFirst],
    });
  });

  it("a completed task with a past due date is not overdue", () => {
    expect(groupTasks([doneFirst], today).overdue).toEqual([]);
  });

  it("Mine holds only the caller's tasks; unassigned tasks appear only in All", () => {
    expect(tasksInView(all, "mine", me)).toEqual([
      doneFirst,
      dueLater,
      overdueLate,
    ]);
    expect(tasksInView(all, "all", me)).toHaveLength(all.length);
  });

  it("does not reorder the input", () => {
    const input = [...all];
    groupTasks(input, today);
    expect(input).toEqual(all);
  });
});
