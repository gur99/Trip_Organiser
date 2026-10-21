/**
 * Task due dates and list sections (D45). A due date is a calendar day in the trip's
 * own time zone, so everyone sees the same overdue state whatever their device's
 * zone. Pure functions; "today" is always passed in (see todayInTimeZone).
 */
import { daysBetween, type IsoDate } from "./calendar-date";

export type TaskStatus = "todo" | "in_progress" | "completed";

export const TASK_STATUSES: readonly TaskStatus[] = [
  "todo",
  "in_progress",
  "completed",
];

/** Reopening a completed task returns it here (D45). */
export const REOPENED_STATUS: TaskStatus = "todo";

/** "Due soon" covers the two days after today (today itself is "due today"). */
export const DUE_SOON_DAYS = 2;

/**
 * - overdue: unfinished and due before today
 * - dueToday / dueSoon: unfinished and due today, or in the next two days
 * - later: unfinished and due after that
 * - none: no due date, or completed (finished tasks are never highlighted)
 */
export type DueState = "overdue" | "dueToday" | "dueSoon" | "later" | "none";

export interface DueTask {
  dueDate: IsoDate | null;
  status: TaskStatus;
}

export function taskDueState(task: DueTask, today: IsoDate): DueState {
  if (task.status === "completed" || task.dueDate === null) return "none";
  const days = daysBetween(today, task.dueDate);
  if (days < 0) return "overdue";
  if (days === 0) return "dueToday";
  if (days <= DUE_SOON_DAYS) return "dueSoon";
  return "later";
}

export type TaskView = "all" | "mine";

export interface ListTask extends DueTask {
  id: string;
  assigneeId: string | null;
  createdAt: string;
  completedAt: string | null;
}

export interface TaskSections<T> {
  overdue: T[];
  open: T[];
  completed: T[];
}

/** Earliest due date first, undated last, then oldest first (stable for equal keys). */
function byDueDate(a: ListTask, b: ListTask): number {
  if (a.dueDate !== b.dueDate) {
    if (a.dueDate === null) return 1;
    if (b.dueDate === null) return -1;
    return a.dueDate < b.dueDate ? -1 : 1;
  }
  return byCreation(a, b);
}

function byCreation(a: ListTask, b: ListTask): number {
  if (a.createdAt !== b.createdAt) return a.createdAt < b.createdAt ? -1 : 1;
  return a.id < b.id ? -1 : a.id > b.id ? 1 : 0;
}

/** Most recently completed first. */
function byCompletion(a: ListTask, b: ListTask): number {
  const left = a.completedAt ?? "";
  const right = b.completedAt ?? "";
  if (left !== right) return left < right ? 1 : -1;
  return byCreation(a, b);
}

/** Tasks in a view: everything, or only the caller's (unassigned tasks are not "mine"). */
export function tasksInView<T extends ListTask>(
  tasks: readonly T[],
  view: TaskView,
  userId: string,
): T[] {
  return view === "mine"
    ? tasks.filter((task) => task.assigneeId === userId)
    : [...tasks];
}

/** Splits a view's tasks into the Overdue, Open and Completed sections, each sorted. */
export function groupTasks<T extends ListTask>(
  tasks: readonly T[],
  today: IsoDate,
): TaskSections<T> {
  const sections: TaskSections<T> = { overdue: [], open: [], completed: [] };
  for (const task of tasks) {
    if (task.status === "completed") sections.completed.push(task);
    else if (taskDueState(task, today) === "overdue")
      sections.overdue.push(task);
    else sections.open.push(task);
  }
  sections.overdue.sort(byDueDate);
  sections.open.sort(byDueDate);
  sections.completed.sort(byCompletion);
  return sections;
}
