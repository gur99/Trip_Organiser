"use client";

import { useQueryClient } from "@tanstack/react-query";
import { CircleAlert, LoaderCircle, Plus } from "lucide-react";
import { useTranslations } from "next-intl";
import { useId, useRef, useState } from "react";
import { toast } from "sonner";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { tripKeys } from "@/features/membership/participants";

import { createTask } from "../actions";
import { TASK_LIMITS } from "../schemas";
import type { Task } from "../tasks";

/**
 * The quick-add row: type a title, press Enter. Focus stays in the field for the
 * next task, and the text is kept if saving fails. From the Mine view the new task
 * is assigned to the current user; from All it starts unassigned (D45).
 */
export function QuickAdd({
  tripId,
  assignToMe,
  myUserId,
}: {
  tripId: string;
  assignToMe: boolean;
  myUserId: string;
}) {
  const t = useTranslations("tasks");
  const queryClient = useQueryClient();
  const id = useId();
  const input = useRef<HTMLInputElement>(null);
  const [title, setTitle] = useState("");
  const [error, setError] = useState<string>();
  const [pending, setPending] = useState(false);

  async function submit(event: React.FormEvent) {
    event.preventDefault();
    if (pending) return;
    if (title.trim() === "") {
      setError(t("validation.titleRequired"));
      input.current?.focus();
      return;
    }
    setPending(true);
    setError(undefined);
    try {
      const result = await createTask(tripId, {
        title,
        assigneeId: assignToMe ? myUserId : null,
      });
      if (result.ok) {
        queryClient.setQueryData<Task[]>(tripKeys.tasks(tripId), (tasks) =>
          tasks?.some((task) => task.id === result.task.id)
            ? tasks
            : [...(tasks ?? []), result.task],
        );
        void queryClient.invalidateQueries({
          queryKey: tripKeys.tasks(tripId),
        });
        setTitle("");
        toast.success(t("toast.added"));
      } else {
        setError(
          result.fieldErrors?.title
            ? t(`validation.${result.fieldErrors.title}`)
            : t(`errors.${result.errorKey}`),
        );
      }
    } catch {
      setError(t("errors.unexpected"));
    } finally {
      setPending(false);
      input.current?.focus();
    }
  }

  const hintId = `${id}-hint`;
  const errorId = `${id}-error`;
  return (
    <form onSubmit={submit} noValidate className="flex flex-col gap-1.5">
      <label htmlFor={id} className="sr-only">
        {t("quickAdd.label")}
      </label>
      <div className="flex gap-2">
        <Input
          ref={input}
          id={id}
          dir="auto"
          value={title}
          onChange={(event) => setTitle(event.target.value)}
          placeholder={
            assignToMe
              ? t("quickAdd.placeholderMine")
              : t("quickAdd.placeholder")
          }
          maxLength={TASK_LIMITS.title * 2}
          autoComplete="off"
          enterKeyHint="done"
          aria-invalid={error ? true : undefined}
          aria-describedby={
            [assignToMe && hintId, error && errorId]
              .filter(Boolean)
              .join(" ") || undefined
          }
          className="min-w-0 flex-1"
        />
        <Button type="submit" disabled={pending} className="shrink-0">
          {pending ? (
            <LoaderCircle aria-hidden className="animate-spin" />
          ) : (
            <Plus aria-hidden />
          )}
          {pending ? t("quickAdd.adding") : t("quickAdd.submit")}
        </Button>
      </div>
      {assignToMe ? (
        <p id={hintId} className="text-sm text-muted-foreground">
          {t("quickAdd.hintMine")}
        </p>
      ) : null}
      {error ? (
        <p
          id={errorId}
          role="alert"
          className="flex items-start gap-1.5 text-sm text-destructive"
        >
          <CircleAlert aria-hidden className="mt-0.5 size-4 shrink-0" />
          <span>{error}</span>
        </p>
      ) : null}
    </form>
  );
}
