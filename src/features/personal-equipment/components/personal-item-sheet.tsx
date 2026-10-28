"use client";

import {
  LoaderCircle,
  LockKeyhole,
  Trash2,
  TriangleAlert,
  X,
} from "lucide-react";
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
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { QuantityStepper } from "@/components/ui/quantity-stepper";
import { StatusPill } from "@/components/ui/status-pill";
import {
  EQUIPMENT_CATEGORIES,
  type ItemCategory,
} from "@/domain/equipment-categories";
import { mergeLatest } from "@/domain/field-changes";
import {
  PERSONAL_STATUSES,
  type PersonalStatus,
} from "@/domain/personal-progress";
import {
  SHEET_SCROLL,
  STICKY_FOOTER,
} from "@/features/group-equipment/components/item-sheet";
import {
  EQUIPMENT_LIMITS,
  type EquipmentValidationKey,
} from "@/features/group-equipment/schemas";
import { useFocusAboveActions } from "@/features/group-equipment/use-focus-above-actions";
import { cn } from "@/lib/utils";

import { deletePersonalItem, updatePersonalItem } from "../actions";
import type { PersonalErrorKey } from "../errors";
import type { PersonalItem } from "../personal-equipment";
import type { PersonalItemField, PersonalItemPatchInput } from "../schemas";
import { useUpdateCachedPersonalItem } from "../use-personal-mutations";
import { PERSONAL_STATUS_TONES } from "./personal-item-row";

/** The form as the inputs hold it ("" = none; "custom" = a custom label). */
interface Values extends Record<string, unknown> {
  name: string;
  category: string;
  customLabel: string;
  quantity: number;
  status: PersonalStatus;
  notes: string;
}

function valuesOf(item: PersonalItem): Values {
  return {
    name: item.name,
    category:
      item.category?.kind === "builtin"
        ? item.category.key
        : item.category?.kind === "custom"
          ? "custom"
          : "",
    customLabel: item.category?.kind === "custom" ? item.category.label : "",
    quantity: item.quantity,
    status: item.status,
    notes: item.notes ?? "",
  };
}

const categoryOf = (values: Values): ItemCategory =>
  values.category === ""
    ? null
    : values.category === "custom"
      ? { kind: "custom", label: values.customLabel }
      : {
          kind: "builtin",
          key: values.category as (typeof EQUIPMENT_CATEGORIES)[number],
        };

/**
 * One item of the caller's own checklist as a sheet (a bottom sheet on phones):
 * every detail and the status in one form, saved together (only the changed
 * fields, last write wins between the owner's devices, D53), and deletion. When a
 * refetch brings a newer version from another device, untouched fields follow it.
 */
export function PersonalItemSheet({
  tripId,
  latest,
  onClose,
  onDeleted,
}: {
  tripId: string;
  /** The item in the cached list now, or undefined once it is gone. */
  latest: PersonalItem | undefined;
  onClose: () => void;
  onDeleted: () => void;
}) {
  const t = useTranslations("personalEquipment");
  const tEquipment = useTranslations("equipment");
  const [opened] = useState(latest);
  const item = latest ?? opened;
  const updateCached = useUpdateCachedPersonalItem(tripId);
  const keepFocusVisible = useFocusAboveActions<HTMLDivElement>();
  const deleteButton = useRef<HTMLButtonElement>(null);
  const statusId = useId();
  const [base, setBase] = useState(() => (item ? valuesOf(item) : null));
  const [draft, setDraft] = useState(base);
  const [seenVersion, setSeenVersion] = useState(item?.version);
  const [fieldErrors, setFieldErrors] = useState<
    Partial<Record<PersonalItemField, EquipmentValidationKey>>
  >({});
  const [errorKey, setErrorKey] = useState<PersonalErrorKey>();
  const [pending, setPending] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);
  if (!item || !base || !draft) return null;
  const deleted = latest === undefined;

  // A newer saved version (another device): untouched fields follow it.
  if (item.version !== seenVersion) {
    const merged = mergeLatest(base, draft, valuesOf(item));
    setSeenVersion(item.version);
    setBase(merged.base);
    setDraft(merged.draft);
  }

  const set = <K extends keyof Values>(key: K, value: Values[K]) => {
    setDraft((current) => (current ? { ...current, [key]: value } : current));
    const field: PersonalItemField =
      key === "customLabel" ? "category" : (key as PersonalItemField);
    setFieldErrors((current) => ({ ...current, [field]: undefined }));
  };
  const fieldError = (field: PersonalItemField) =>
    fieldErrors[field]
      ? tEquipment(`validation.${fieldErrors[field]}`)
      : undefined;

  async function save(event: React.FormEvent) {
    event.preventDefault();
    if (pending || deleted || !base || !draft) return;
    const patch: PersonalItemPatchInput = {};
    if (draft.name !== base.name) patch.name = draft.name;
    if (
      draft.category !== base.category ||
      (draft.category === "custom" && draft.customLabel !== base.customLabel)
    ) {
      patch.category = categoryOf(draft);
    }
    if (draft.quantity !== base.quantity) patch.quantity = draft.quantity;
    if (draft.status !== base.status) patch.status = draft.status;
    if (draft.notes !== base.notes) patch.notes = draft.notes;
    if (Object.keys(patch).length === 0) {
      onClose();
      return;
    }
    if (patch.name !== undefined && draft.name.trim() === "") {
      setFieldErrors({ name: "nameRequired" });
      return;
    }
    setPending(true);
    setErrorKey(undefined);
    try {
      const result = await updatePersonalItem(tripId, item!.id, patch);
      if (result.ok) {
        updateCached(result.item.id, result.item);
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

  return (
    <Dialog
      open
      onOpenChange={(open) => {
        if (!open && !pending) onClose();
      }}
    >
      <DialogContent className={SHEET_SCROLL}>
        <div ref={keepFocusVisible} className="flex flex-col gap-4">
          <DialogHeader className="flex items-start justify-between gap-2">
            <div className="flex min-w-0 flex-col gap-1.5">
              <DialogTitle className="[overflow-wrap:anywhere]">
                <bdi>{item.name}</bdi>
              </DialogTitle>
              <div className="flex flex-wrap items-center gap-2">
                <StatusPill tone={PERSONAL_STATUS_TONES[item.status]}>
                  {tEquipment(`status.${item.status}`)}
                </StatusPill>
                <DialogDescription className="inline-flex items-center gap-1.5">
                  <LockKeyhole aria-hidden className="size-3.5 shrink-0" />
                  {t("sheet.description")}
                </DialogDescription>
              </div>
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

          <form onSubmit={save} noValidate className="flex flex-col gap-4">
            <FormField
              label={tEquipment("details.name")}
              value={draft.name}
              onChange={(event) => set("name", event.target.value)}
              dir="auto"
              maxLength={EQUIPMENT_LIMITS.name * 2}
              autoComplete="off"
              error={fieldError("name")}
            />

            <fieldset className="flex flex-col gap-2">
              <legend id={statusId} className="mb-2 text-sm font-medium">
                {t("sheet.status")}
              </legend>
              <div className="grid grid-cols-3 gap-1 rounded-xl bg-muted p-1">
                {PERSONAL_STATUSES.map((status) => (
                  <label
                    key={status}
                    className={cn(
                      "flex min-h-11 cursor-pointer items-center justify-center rounded-lg px-2 text-center text-sm transition-colors has-[:focus-visible]:ring-[3px] has-[:focus-visible]:ring-ring/50",
                      draft.status === status
                        ? "bg-card font-semibold text-primary-strong shadow-xs"
                        : "font-medium text-muted-foreground hover:text-foreground",
                    )}
                  >
                    <input
                      type="radio"
                      name={statusId}
                      value={status}
                      checked={draft.status === status}
                      onChange={() => set("status", status)}
                      className="sr-only"
                    />
                    {tEquipment(`status.${status}`)}
                  </label>
                ))}
              </div>
            </fieldset>

            <SelectField
              label={tEquipment("details.category")}
              value={draft.category}
              onChange={(event) => set("category", event.target.value)}
              error={
                draft.category === "custom" ? undefined : fieldError("category")
              }
            >
              <option value="">{tEquipment("categories.none")}</option>
              {EQUIPMENT_CATEGORIES.map((key) => (
                <option key={key} value={key}>
                  {tEquipment(`categories.${key}`)}
                </option>
              ))}
              <option value="custom">{tEquipment("details.custom")}</option>
            </SelectField>
            {draft.category === "custom" ? (
              <FormField
                label={tEquipment("details.customLabel")}
                value={draft.customLabel}
                onChange={(event) => set("customLabel", event.target.value)}
                dir="auto"
                maxLength={EQUIPMENT_LIMITS.customCategory * 2}
                autoComplete="off"
                error={fieldError("category")}
              />
            ) : null}
            <FieldShell
              label={t("sheet.quantity")}
              error={fieldError("quantity")}
            >
              {(control) => (
                <QuantityStepper
                  id={control.id}
                  aria-describedby={control["aria-describedby"]}
                  value={draft.quantity}
                  min={1}
                  max={EQUIPMENT_LIMITS.quantity}
                  onChange={(value) => set("quantity", value)}
                  label={t("sheet.quantity")}
                  decreaseLabel={t("quickAdd.decrease")}
                  increaseLabel={t("quickAdd.increase")}
                />
              )}
            </FieldShell>
            <TextareaField
              label={tEquipment("details.notes")}
              hint={tEquipment("details.notesHint")}
              value={draft.notes}
              onChange={(event) => set("notes", event.target.value)}
              dir="auto"
              rows={3}
              maxLength={EQUIPMENT_LIMITS.notes * 2}
              error={fieldError("notes")}
            />

            <Button
              ref={deleteButton}
              type="button"
              variant="ghost"
              className="self-start text-destructive hover:bg-destructive-tint"
              onClick={() => setConfirmDelete(true)}
              disabled={pending || deleted}
            >
              <Trash2 aria-hidden />
              {t("sheet.delete")}
            </Button>

            {errorKey ? (
              <FormAlert variant="error">{t(`errors.${errorKey}`)}</FormAlert>
            ) : null}
            <DialogFooter className={cn(STICKY_FOOTER, "gap-2 sm:justify-end")}>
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
            </DialogFooter>
          </form>
        </div>
      </DialogContent>

      <ConfirmActionDialog
        open={confirmDelete}
        onOpenChange={setConfirmDelete}
        destructive
        title={t.rich("deleteDialog.title", { ...richTags, name: item.name })}
        description={t("deleteDialog.body")}
        confirmLabel={t("deleteDialog.confirm")}
        pendingLabel={t("deleteDialog.pending")}
        cancelLabel={t("deleteDialog.cancel")}
        errorMessage={(key) => t(`errors.${key as PersonalErrorKey}`)}
        action={() => deletePersonalItem(tripId, item.id)}
        returnFocus={() => deleteButton.current}
        onDone={() => {
          updateCached(item.id, null);
          toast.success(t("toast.deleted"));
          onDeleted();
        }}
      />
    </Dialog>
  );
}
