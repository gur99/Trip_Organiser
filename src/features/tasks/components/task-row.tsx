"use client";

import { CalendarClock, CircleAlert } from "lucide-react";
import { useFormatter, useTranslations } from "next-intl";

import { Checkbox } from "@/components/ui/checkbox";
import { StatusPill } from "@/components/ui/status-pill";
import { type IsoDate, isoDateToUtc } from "@/domain/calendar-date";
import { REOPENED_STATUS, taskDueState } from "@/domain/task-due";
import type { Participant } from "@/features/membership/participants";
import { UserAvatar } from "@/features/profile/components/user-avatar";
import { cn } from "@/lib/utils";

import type { Task } from "../tasks";
import { useSetTaskStatus } from "../use-task-mutations";

/**
 * A due date in the user's locale. It is a calendar day: formatted in UTC from
 * midnight UTC, so no time zone can shift it. The year is shown only when it is
 * not the current one (in the trip's time zone).
 */
export function useDueDateText() {
  const format = useFormatter();
  return (dueDate: IsoDate, today: IsoDate) => {
    const date = isoDateToUtc(dueDate);
    if (!date) return dueDate;
    return format.dateTime(date, {
      day: "numeric",
      month: "short",
      year: dueDate.slice(0, 4) === today.slice(0, 4) ? undefined : "numeric",
      timeZone: "UTC",
    });
  };
}

function DueLabel({ task, today }: { task: Task; today: IsoDate }) {
  const t = useTranslations("tasks.due");
  const dueDateText = useDueDateText();
  const state = taskDueState(task, today);
  if (!task.dueDate) return null;
  const date = dueDateText(task.dueDate, today);
  if (state === "overdue") {
    return (
      <span className="inline-flex items-center gap-1 font-semibold text-destructive">
        <CircleAlert aria-hidden className="size-4" />
        {t("overdue", { date })}
      </span>
    );
  }
  return (
    <span
      className={cn(
        "inline-flex items-center gap-1",
        state === "dueToday" || state === "dueSoon"
          ? "font-semibold text-warning"
          : "",
      )}
    >
      <CalendarClock aria-hidden className="size-4" />
      {state === "dueToday" ? t("today") : t("on", { date })}
    </span>
  );
}

/**
 * One task: a 44 px checkbox (completes it; unchecking reopens it as To do) and a
 * row button that opens the details sheet. Titles are user content (dir="auto").
 */
export function TaskRow({
  tripId,
  task,
  today,
  assignee,
  myUserId,
  onOpen,
  onToggle,
}: {
  tripId: string;
  task: Task;
  today: IsoDate;
  assignee: Participant | undefined;
  myUserId: string;
  onOpen: (task: Task) => void;
  /** Called just before the row may move to another section. */
  onToggle: (taskId: string) => void;
}) {
  const t = useTranslations("tasks");
  const setStatus = useSetTaskStatus(tripId);
  const completed = task.status === "completed";

  return (
    <li className="flex items-start gap-1 py-1" data-testid="task">
      <Checkbox
        checked={completed}
        data-task-checkbox={task.id}
        onCheckedChange={(checked) => {
          onToggle(task.id);
          setStatus.mutate({
            task,
            status: checked === true ? "completed" : REOPENED_STATUS,
          });
        }}
        aria-label={
          completed
            ? t("row.reopen", { title: task.title })
            : t("row.complete", { title: task.title })
        }
      />
      <button
        type="button"
        data-task-open={task.id}
        onClick={() => onOpen(task)}
        className="flex min-h-11 min-w-0 flex-1 flex-col items-start justify-center gap-1 rounded-lg px-2 py-2 text-start focus-ring hover:bg-muted/60"
      >
        <span
          dir="auto"
          className={cn(
            "font-medium [overflow-wrap:anywhere]",
            completed && "text-muted-foreground line-through",
          )}
        >
          {task.title}
        </span>
        <span className="flex flex-wrap items-center gap-x-3 gap-y-1 text-sm text-muted-foreground">
          {task.status === "in_progress" ? (
            <StatusPill tone="primary">{t("status.in_progress")}</StatusPill>
          ) : null}
          {completed ? null : <DueLabel task={task} today={today} />}
          {assignee ? (
            <span className="inline-flex min-w-0 items-center gap-1.5">
              <UserAvatar
                name={assignee.displayName}
                url={assignee.avatarUrl}
                className="size-6 [&_[data-slot=avatar-fallback]]:text-[0.625rem]"
              />
              <span dir="auto" className="[overflow-wrap:anywhere]">
                {assignee.userId === myUserId
                  ? t("row.you")
                  : assignee.displayName}
              </span>
            </span>
          ) : task.assigneeId ? null : (
            <span>{t("row.unassigned")}</span>
          )}
        </span>
      </button>
    </li>
  );
}
