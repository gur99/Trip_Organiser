"use client";

import { useQuery } from "@tanstack/react-query";
import {
  ChevronDown,
  CircleCheckBig,
  ListChecks,
  PartyPopper,
  UserRound,
} from "lucide-react";
import { useTranslations } from "next-intl";
import { useId, useState } from "react";

import { SectionCard } from "@/components/ui/card";
import { EmptyState } from "@/components/ui/empty-state";
import type { IsoDate } from "@/domain/calendar-date";
import { groupTasks, type TaskView, tasksInView } from "@/domain/task-due";
import {
  fetchParticipants,
  type Participant,
  tripKeys,
} from "@/features/membership/participants";
import { createClient } from "@/lib/supabase/client";
import { cn } from "@/lib/utils";

import { fetchTasks, type Task } from "../tasks";
import { byData, useFocusKeeper } from "../use-focus-keeper";
import { useTripToday } from "../use-trip-today";
import { QuickAdd } from "./quick-add";
import { TaskRow } from "./task-row";
import { TaskSheet } from "./task-sheet";

/**
 * The trip's shared tasks (M4). Data comes from the client cache, seeded by the
 * server render and refetched through RLS when the trip's tasks signal moves, on
 * focus and on reconnect (D41). Every participant can change every task; the
 * database enforces membership, assignees and the deletion guard.
 */
export function TasksView({
  tripId,
  myUserId,
  timezone,
  serverToday,
  initialView,
  initialTasks,
  initialParticipants,
}: {
  tripId: string;
  myUserId: string;
  timezone: string;
  serverToday: IsoDate;
  initialView: TaskView;
  initialTasks: Task[];
  initialParticipants: Participant[];
}) {
  const t = useTranslations("tasks");
  const today = useTripToday(timezone, serverToday);
  const [view, setView] = useState<TaskView>(initialView);
  const [openTask, setOpenTask] = useState<Task | null>(null);
  const keepFocus = useFocusKeeper();
  const heading = () => document.getElementById("tasks-title");

  const { data: tasks = initialTasks } = useQuery({
    queryKey: tripKeys.tasks(tripId),
    queryFn: () => fetchTasks(createClient(), tripId),
    initialData: initialTasks,
  });
  const { data: participants = initialParticipants } = useQuery({
    queryKey: tripKeys.participants(tripId),
    queryFn: () => fetchParticipants(createClient(), tripId),
    initialData: initialParticipants,
  });
  const byId = new Map(participants.map((person) => [person.userId, person]));

  const mine = tasksInView(tasks, "mine", myUserId);
  const visible = view === "mine" ? mine : tasks;
  const sections = groupTasks(visible, today);
  const openCount = sections.overdue.length + sections.open.length;

  function chooseView(next: TaskView) {
    setView(next);
    // Kept in the URL so a reload or a shared link opens the same view.
    const url = new URL(window.location.href);
    if (next === "mine") url.searchParams.set("view", "mine");
    else url.searchParams.delete("view");
    window.history.replaceState(null, "", url);
  }

  /** A toggled row moves between sections: focus follows it, or its neighbours. */
  function beforeToggle(taskId: string) {
    const boxes = [
      ...document.querySelectorAll<HTMLElement>("[data-task-checkbox]"),
    ].filter((box) => box.checkVisibility());
    const index = boxes.findIndex((box) => box.dataset.taskCheckbox === taskId);
    const neighbours = [boxes[index + 1], boxes[index - 1]].flatMap((box) =>
      box?.dataset.taskCheckbox ? [box.dataset.taskCheckbox] : [],
    );
    keepFocus([
      byData("data-task-checkbox", taskId),
      ...neighbours.map((id) => byData("data-task-checkbox", id)),
      heading,
    ]);
  }

  /** Focus returns to the task's row (wherever it is now), or to the heading. */
  function closeSheet(taskId: string) {
    keepFocus([byData("data-task-open", taskId), heading]);
    setOpenTask(null);
  }

  const rowProps = {
    tripId,
    today,
    myUserId,
    onOpen: (task: Task) => setOpenTask(task),
    onToggle: beforeToggle,
  };
  const rows = (list: Task[]) =>
    list.map((task) => (
      <TaskRow
        key={task.id}
        {...rowProps}
        task={task}
        assignee={task.assigneeId ? byId.get(task.assigneeId) : undefined}
      />
    ));

  return (
    <div className="flex w-full max-w-3xl flex-col gap-4">
      <SectionCard
        id="tasks-title"
        title={t("title")}
        icon={ListChecks}
        description={t("summary", {
          open: openCount,
          overdue: sections.overdue.length,
        })}
      >
        <div role="group" aria-label={t("views.label")} className="flex gap-2">
          {(["all", "mine"] as const).map((option) => (
            <button
              key={option}
              type="button"
              aria-pressed={view === option}
              onClick={() => chooseView(option)}
              className={cn(
                "inline-flex min-h-11 items-center gap-2 rounded-full border px-4 text-sm font-semibold focus-ring transition-colors",
                view === option
                  ? "border-primary bg-primary text-primary-foreground"
                  : "border-input bg-card text-foreground hover:bg-muted",
              )}
            >
              {t(`views.${option}`)}
              <span
                className={cn(
                  "rounded-full px-2 py-0.5 text-caption tabular-nums",
                  view === option
                    ? "bg-primary-foreground/20"
                    : "bg-muted text-muted-foreground",
                )}
              >
                {option === "mine" ? mine.length : tasks.length}
              </span>
            </button>
          ))}
        </div>
        <QuickAdd
          tripId={tripId}
          assignToMe={view === "mine"}
          myUserId={myUserId}
        />
      </SectionCard>

      {visible.length === 0 ? (
        view === "mine" ? (
          <EmptyState icon={UserRound} title={t("empty.mineTitle")}>
            {t("empty.mineBody")}
          </EmptyState>
        ) : (
          <EmptyState icon={ListChecks} title={t("empty.title")}>
            {t("empty.body")}
          </EmptyState>
        )
      ) : (
        <>
          {sections.overdue.length > 0 ? (
            <TaskSection
              title={t("sections.overdue")}
              count={sections.overdue.length}
              tone="danger"
            >
              {rows(sections.overdue)}
            </TaskSection>
          ) : null}
          {openCount === 0 ? (
            <EmptyState
              icon={PartyPopper}
              title={t("empty.doneTitle")}
              headingLevel={3}
            >
              {t("empty.doneBody")}
            </EmptyState>
          ) : sections.open.length > 0 ? (
            <TaskSection
              title={t("sections.open")}
              count={sections.open.length}
            >
              {rows(sections.open)}
            </TaskSection>
          ) : null}
          {sections.completed.length > 0 ? (
            <CompletedSection count={sections.completed.length}>
              {rows(sections.completed)}
            </CompletedSection>
          ) : null}
        </>
      )}

      {openTask ? (
        <TaskSheet
          key={openTask.id}
          tripId={tripId}
          task={openTask}
          latest={tasks.find((task) => task.id === openTask.id)}
          participants={participants}
          myUserId={myUserId}
          timezone={timezone}
          onClose={() => closeSheet(openTask.id)}
        />
      ) : null}
    </div>
  );
}

function TaskSection({
  title,
  count,
  tone,
  children,
}: {
  title: string;
  count: number;
  tone?: "danger";
  children: React.ReactNode;
}) {
  const id = useId();
  return (
    <section
      aria-labelledby={id}
      className="rounded-2xl border bg-card p-3 shadow-soft md:p-4"
    >
      <h3
        id={id}
        className={cn(
          "flex items-center gap-2 px-2 pt-1 pb-2 font-semibold",
          tone === "danger" && "text-destructive",
        )}
      >
        {title}
        <span
          className={cn(
            "rounded-full px-2 py-0.5 text-caption tabular-nums",
            tone === "danger"
              ? "bg-destructive-tint text-destructive"
              : "bg-muted text-muted-foreground",
          )}
        >
          {count}
        </span>
      </h3>
      <ul className="flex flex-col divide-y">{children}</ul>
    </section>
  );
}

/** Completed tasks start collapsed (M4 spec); the toggle says how many there are. */
function CompletedSection({
  count,
  children,
}: {
  count: number;
  children: React.ReactNode;
}) {
  const t = useTranslations("tasks.sections");
  const [expanded, setExpanded] = useState(false);
  const listId = useId();
  return (
    <section
      aria-label={t("completed")}
      className="rounded-2xl border bg-card p-3 shadow-soft md:p-4"
    >
      <h3>
        <button
          type="button"
          aria-expanded={expanded}
          aria-controls={listId}
          onClick={() => setExpanded((value) => !value)}
          className="flex min-h-11 w-full items-center gap-2 rounded-lg px-2 text-start font-semibold focus-ring hover:bg-muted/60"
        >
          <CircleCheckBig aria-hidden className="size-5 text-success" />
          {t("completed")}
          <span className="rounded-full bg-muted px-2 py-0.5 text-caption text-muted-foreground tabular-nums">
            {count}
          </span>
          <ChevronDown
            aria-hidden
            className={cn(
              "ms-auto size-5 text-muted-foreground transition-transform",
              expanded && "rotate-180",
            )}
          />
        </button>
      </h3>
      <ul
        id={listId}
        hidden={!expanded}
        className="mt-1 flex flex-col divide-y"
      >
        {children}
      </ul>
    </section>
  );
}
