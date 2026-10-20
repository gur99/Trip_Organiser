"use client";

import { LoaderCircle, Trash2, TriangleAlert, X } from "lucide-react";
import { useTranslations } from "next-intl";
import { useId, useRef, useState } from "react";
import { toast } from "sonner";

import { ConfirmActionDialog } from "@/components/confirm-action-dialog";
import { FormAlert } from "@/components/forms/form-alert";
import {
  FieldShell,
  FormField,
  SelectField,
  TextareaField,
} from "@/components/forms/form-field";
import { richTags } from "@/components/i18n/rich-text";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { changedFields, mergeLatest } from "@/domain/field-changes";
import { TASK_STATUSES, type TaskStatus } from "@/domain/task-due";
import type { Participant } from "@/features/membership/participants";
import { cn } from "@/lib/utils";

import { deleteTask, updateTask } from "../actions";
import type { TaskErrorKey } from "../errors";
import {
  TASK_LIMITS,
  type TaskField,
  type TaskPatchInput,
  type TaskValidationKey,
} from "../schemas";
import type { Task } from "../tasks";
import { useUpdateCachedTask } from "../use-task-mutations";

/** The sheet's fields as the inputs hold them ("" = none). */
interface TaskValues extends Record<string, unknown> {
  title: string;
  description: string;
  status: TaskStatus;
  assigneeId: string;
  dueDate: string;
}

function valuesOf(task: Task): TaskValues {
  return {
    title: task.title,
    description: task.description ?? "",
    status: task.status,
    assigneeId: task.assigneeId ?? "",
    dueDate: task.dueDate ?? "",
  };
}

function toPatch(changes: Partial<TaskValues>): TaskPatchInput {
  const patch: TaskPatchInput = {};
  if (changes.title !== undefined) patch.title = changes.title;
  if (changes.description !== undefined) {
    patch.description = changes.description;
  }
  if (changes.status !== undefined) patch.status = changes.status;
  if (changes.assigneeId !== undefined) {
    patch.assigneeId = changes.assigneeId === "" ? null : changes.assigneeId;
  }
  if (changes.dueDate !== undefined) patch.dueDate = changes.dueDate;
  return patch;
}

/**
 * Task details as a sheet (a bottom sheet on phones). Saving sends only the fields
 * the user changed (D46): other people's edits to other fields are kept, and the
 * same field resolves to the last save. While it is open, fields the user has not
 * touched follow live changes. If the task is deleted elsewhere, saving is blocked
 * and the user's text stays so it can be copied.
 */
export function TaskSheet({
  tripId,
  task,
  latest,
  participants,
  myUserId,
  timezone,
  onClose,
}: {
  tripId: string;
  /** The task as it was when the sheet opened. */
  task: Task;
  /** The same task in the live list now, or undefined once it is deleted. */
  latest: Task | undefined;
  participants: Participant[];
  myUserId: string;
  timezone: string;
  onClose: () => void;
}) {
  const t = useTranslations("tasks");
  const updateCached = useUpdateCachedTask(tripId);
  const [base, setBase] = useState(() => valuesOf(task));
  const [draft, setDraft] = useState(() => valuesOf(task));
  const [seenVersion, setSeenVersion] = useState(task.version);
  const [fieldErrors, setFieldErrors] = useState<
    Partial<Record<TaskField, TaskValidationKey>>
  >({});
  const [errorKey, setErrorKey] = useState<TaskErrorKey>();
  const [pending, setPending] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const deleteButton = useRef<HTMLButtonElement>(null);
  const statusId = useId();

  // A newer saved version arrived: untouched fields follow it, edits stay.
  if (latest && latest.version !== seenVersion) {
    const merged = mergeLatest(base, draft, valuesOf(latest));
    setSeenVersion(latest.version);
    setBase(merged.base);
    setDraft(merged.draft);
  }

  const deleted = latest === undefined;
  const set = <K extends keyof TaskValues>(key: K, value: TaskValues[K]) => {
    setDraft((current) => ({ ...current, [key]: value }));
    setFieldErrors((current) => ({ ...current, [key]: undefined }));
  };
  const fieldError = (field: TaskField) =>
    fieldErrors[field] ? t(`validation.${fieldErrors[field]}`) : undefined;

  async function save(event: React.FormEvent) {
    event.preventDefault();
    if (pending || deleted) return;
    const changes = changedFields(base, draft);
    if (Object.keys(changes).length === 0) {
      onClose();
      return;
    }
    if (changes.title !== undefined && draft.title.trim() === "") {
      setFieldErrors({ title: "titleRequired" });
      return;
    }
    setPending(true);
    setErrorKey(undefined);
    try {
      const result = await updateTask(tripId, task.id, toPatch(changes));
      if (result.ok) {
        updateCached(task.id, result.task);
        toast.success(t("toast.saved"));
        onClose();
        return;
      }
      setFieldErrors(result.fieldErrors ?? {});
      if (!result.fieldErrors) setErrorKey(result.errorKey);
    } catch {
      setErrorKey("unexpected");
    } finally {
      setPending(false);
    }
  }

  const assigneeKnown =
    draft.assigneeId === "" ||
    participants.some((person) => person.userId === draft.assigneeId);

  return (
    <Dialog
      open
      onOpenChange={(open) => {
        if (!open && !pending) onClose();
      }}
    >
      <DialogContent>
        <form onSubmit={save} noValidate className="flex flex-col gap-4">
          <DialogHeader className="flex items-start justify-between gap-2">
            <div className="flex min-w-0 flex-col gap-1">
              <DialogTitle>{t("sheet.title")}</DialogTitle>
              <DialogDescription>{t("sheet.description")}</DialogDescription>
            </div>
            <Button
              type="button"
              variant="ghost"
              size="icon"
              className="-me-2 -mt-1 shrink-0"
              aria-label={t("sheet.close")}
              onClick={onClose}
              disabled={pending}
            >
              <X aria-hidden />
            </Button>
          </DialogHeader>

          {deleted ? (
            <div
              role="alert"
              className="flex items-start gap-2 rounded-xl border border-warning/25 bg-warning-tint p-4 text-sm text-warning"
            >
              <TriangleAlert aria-hidden className="mt-0.5 size-4 shrink-0" />
              <p>{t("sheet.deletedElsewhere")}</p>
            </div>
          ) : null}

          <FormField
            label={t("sheet.titleLabel")}
            value={draft.title}
            onChange={(event) => set("title", event.target.value)}
            dir="auto"
            maxLength={TASK_LIMITS.title * 2}
            autoComplete="off"
            error={fieldError("title")}
          />
          <TextareaField
            label={t("sheet.descriptionLabel")}
            hint={t("sheet.descriptionHint")}
            value={draft.description}
            onChange={(event) => set("description", event.target.value)}
            dir="auto"
            rows={3}
            maxLength={TASK_LIMITS.description * 2}
            error={fieldError("description")}
          />

          <fieldset className="flex flex-col gap-1.5">
            <legend id={statusId} className="mb-1.5 text-sm font-semibold">
              {t("sheet.statusLabel")}
            </legend>
            <div className="grid grid-cols-3 gap-2">
              {TASK_STATUSES.map((status) => (
                <label
                  key={status}
                  className={cn(
                    "relative flex min-h-11 cursor-pointer items-center justify-center rounded-lg border px-2 text-center text-sm font-semibold transition-colors has-focus-visible:outline-2 has-focus-visible:outline-offset-2 has-focus-visible:outline-ring",
                    draft.status === status
                      ? "border-2 border-primary bg-primary-tint text-primary-strong"
                      : "border-input bg-card hover:bg-muted",
                  )}
                >
                  <input
                    type="radio"
                    name="status"
                    value={status}
                    checked={draft.status === status}
                    onChange={() => set("status", status)}
                    className="sr-only"
                  />
                  {t(`status.${status}`)}
                </label>
              ))}
            </div>
          </fieldset>

          <SelectField
            label={t("sheet.assigneeLabel")}
            value={draft.assigneeId}
            onChange={(event) => set("assigneeId", event.target.value)}
            error={fieldError("assigneeId")}
          >
            <option value="">{t("sheet.unassigned")}</option>
            {participants.map((person) => (
              <option key={person.userId} value={person.userId}>
                {person.userId === myUserId
                  ? t("sheet.you", { name: person.displayName })
                  : person.displayName}
              </option>
            ))}
            {assigneeKnown ? null : (
              <option value={draft.assigneeId}>
                {t("sheet.formerParticipant")}
              </option>
            )}
          </SelectField>

          <FieldShell
            label={t("sheet.dueDateLabel")}
            hint={
              fieldError("dueDate")
                ? undefined
                : t.rich("sheet.dueDateHint", { ...richTags, timezone })
            }
            error={fieldError("dueDate")}
          >
            {(control) => (
              <div className="flex gap-2">
                <Input
                  {...control}
                  type="date"
                  value={draft.dueDate}
                  onChange={(event) => set("dueDate", event.target.value)}
                  className="min-w-0 flex-1"
                />
                {draft.dueDate ? (
                  <Button
                    type="button"
                    variant="outline"
                    className="shrink-0"
                    onClick={() => set("dueDate", "")}
                  >
                    {t("sheet.clearDueDate")}
                  </Button>
                ) : null}
              </div>
            )}
          </FieldShell>

          {errorKey ? (
            <FormAlert variant="error">{t(`errors.${errorKey}`)}</FormAlert>
          ) : null}

          <DialogFooter className="flex-col-reverse gap-2 sm:flex-row sm:items-center sm:justify-between">
            <Button
              ref={deleteButton}
              type="button"
              variant="ghost"
              className="text-destructive hover:bg-destructive-tint"
              onClick={() => setConfirmDelete(true)}
              disabled={pending || deleted}
            >
              <Trash2 aria-hidden />
              {t("sheet.delete")}
            </Button>
            <div className="flex flex-col-reverse gap-2 sm:flex-row">
              <Button
                type="button"
                variant="outline"
                onClick={onClose}
                disabled={pending}
              >
                {t("sheet.cancel")}
              </Button>
              <Button type="submit" disabled={pending || deleted}>
                {pending ? (
                  <>
                    <LoaderCircle aria-hidden className="animate-spin" />
                    {t("sheet.saving")}
                  </>
                ) : (
                  t("sheet.save")
                )}
              </Button>
            </div>
          </DialogFooter>
        </form>
      </DialogContent>

      <ConfirmActionDialog
        open={confirmDelete}
        onOpenChange={setConfirmDelete}
        destructive
        title={t.rich("deleteDialog.title", {
          ...richTags,
          title: latest?.title ?? task.title,
        })}
        description={t("deleteDialog.body")}
        confirmLabel={t("deleteDialog.confirm")}
        pendingLabel={t("deleteDialog.pending")}
        cancelLabel={t("deleteDialog.cancel")}
        errorMessage={(key) => t(`errors.${key as TaskErrorKey}`)}
        action={() => deleteTask(tripId, task.id)}
        returnFocus={() => deleteButton.current}
        onDone={() => {
          updateCached(task.id, null);
          toast.success(t("toast.deleted"));
          onClose();
        }}
      />
    </Dialog>
  );
}
