"use client";

import { useMutation, useQueryClient } from "@tanstack/react-query";
import { useTranslations } from "next-intl";
import { toast } from "sonner";

import type { TaskStatus } from "@/domain/task-due";
import { tripKeys } from "@/features/membership/participants";

import { setTaskStatus } from "./actions";
import type { TaskErrorKey } from "./errors";
import type { Task } from "./tasks";

const STATUS_MUTATION = ["tasks", "status"] as const;

/** A failed action, carried through TanStack Query's error channel. */
export class TaskActionError extends Error {
  constructor(readonly errorKey: TaskErrorKey) {
    super(errorKey);
  }
}

/** Replaces one task in the trip's cached list (or removes it with `null`). */
export function useUpdateCachedTask(tripId: string) {
  const queryClient = useQueryClient();
  return (taskId: string, next: Task | null) =>
    queryClient.setQueryData<Task[]>(tripKeys.tasks(tripId), (tasks) =>
      tasks?.flatMap((task) =>
        task.id === taskId ? (next ? [next] : []) : [task],
      ),
    );
}

/**
 * Completing and reopening is optimistic (the row moves at once). On failure only
 * that task is put back, and the list is refetched. While several toggles are in
 * flight the list is refetched once, after the last one, so an earlier answer can
 * never flicker a later toggle back.
 */
export function useSetTaskStatus(tripId: string) {
  const t = useTranslations("tasks");
  const queryClient = useQueryClient();
  const updateCached = useUpdateCachedTask(tripId);
  const key = tripKeys.tasks(tripId);

  return useMutation({
    mutationKey: [...STATUS_MUTATION, tripId],
    mutationFn: async ({
      task,
      status,
    }: {
      task: Task;
      status: TaskStatus;
    }) => {
      const result = await setTaskStatus(tripId, task.id, status);
      if (!result.ok) throw new TaskActionError(result.errorKey);
      return result.task;
    },
    onMutate: async ({ task, status }) => {
      await queryClient.cancelQueries({ queryKey: key });
      updateCached(task.id, {
        ...task,
        status,
        completedAt: status === "completed" ? new Date().toISOString() : null,
      });
      return { previous: task };
    },
    onSuccess: (saved) => {
      updateCached(saved.id, saved);
      toast.success(
        saved.status === "completed"
          ? t("toast.completed")
          : t("toast.reopened"),
      );
    },
    onError: (error, _variables, context) => {
      if (context) updateCached(context.previous.id, context.previous);
      const errorKey =
        error instanceof TaskActionError ? error.errorKey : "unexpected";
      toast.error(t(`errors.${errorKey}`));
    },
    onSettled: () => {
      if (
        queryClient.isMutating({ mutationKey: [...STATUS_MUTATION, tripId] }) <=
        1
      ) {
        void queryClient.invalidateQueries({ queryKey: key });
      }
    },
  });
}
