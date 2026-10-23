"use client";

import { ChevronLeft, ChevronRight, LoaderCircle, Users } from "lucide-react";
import { useTranslations } from "next-intl";
import { useId, useState } from "react";
import { toast } from "sonner";

import { FormAlert } from "@/components/forms/form-alert";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { IconSquare } from "@/components/ui/icon-square";
import { cn } from "@/lib/utils";

import { applyTemplate } from "../actions";
import { categoryStyle } from "../category-style";
import type { EquipmentTemplate } from "../equipment";
import type { EquipmentErrorKey } from "../errors";
import { useFocusAboveActions } from "../use-focus-above-actions";
import { useRefreshEquipment } from "../use-equipment-mutations";
import { SHEET_SCROLL, STICKY_FOOTER } from "./item-sheet";

/** The same comparison apply_template uses (trimmed, NFC, case-insensitive). */
const nameKey = (name: string) => name.normalize("NFC").trim().toLowerCase();

/**
 * Starting from a template (D20, D52): pick one, then review its group items. Every
 * item can be left out; items the list already has are shown and skipped. Quantities
 * are suggestions for about four people and nothing is assigned. The personal part
 * of templates arrives with M6 and is not shown here.
 */
export function TemplateDialog({
  open,
  onOpenChange,
  tripId,
  templates,
  existingNames,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  tripId: string;
  templates: EquipmentTemplate[];
  existingNames: string[];
}) {
  const t = useTranslations("equipment");
  const refresh = useRefreshEquipment(tripId);
  const keepFocusVisible = useFocusAboveActions<HTMLDivElement>();
  const [templateId, setTemplateId] = useState<string | null>(null);
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const [pending, setPending] = useState(false);
  const [errorKey, setErrorKey] = useState<EquipmentErrorKey>();
  const allId = useId();
  const listId = useId();

  const template = templates.find((candidate) => candidate.id === templateId);
  const existing = new Set(existingNames.map(nameKey));
  const addable = (template?.group ?? []).filter(
    (item) => !existing.has(nameKey(item.name)),
  );
  const chosen = addable.filter((item) => selected.has(item.id));

  function reset() {
    setTemplateId(null);
    setSelected(new Set());
    setErrorKey(undefined);
  }

  function choose(next: EquipmentTemplate) {
    setTemplateId(next.id);
    setErrorKey(undefined);
    setSelected(
      new Set(
        next.group
          .filter((item) => !existing.has(nameKey(item.name)))
          .map((item) => item.id),
      ),
    );
  }

  function toggle(id: string, on: boolean) {
    setSelected((current) => {
      const next = new Set(current);
      if (on) next.add(id);
      else next.delete(id);
      return next;
    });
  }

  async function apply() {
    if (!template || chosen.length === 0 || pending) return;
    setPending(true);
    setErrorKey(undefined);
    try {
      const result = await applyTemplate(
        tripId,
        template.id,
        chosen.map((item) => item.id),
      );
      if (result.ok) {
        await refresh();
        toast.success(
          t("toast.templateApplied", {
            added: result.added,
            skipped: result.skipped,
          }),
        );
        reset();
        onOpenChange(false);
        return;
      }
      setErrorKey(result.errorKey);
    } catch {
      setErrorKey("unexpected");
    } finally {
      setPending(false);
    }
  }

  const allState =
    chosen.length === 0
      ? false
      : chosen.length === addable.length
        ? true
        : "indeterminate";

  return (
    <Dialog
      open={open}
      onOpenChange={(next) => {
        if (pending) return;
        if (!next) reset();
        onOpenChange(next);
      }}
    >
      <DialogContent className={SHEET_SCROLL}>
        <div ref={keepFocusVisible} className="flex flex-col gap-4">
          {template ? (
            <Button
              type="button"
              variant="ghost"
              className="-ms-3 -mb-2 self-start"
              onClick={reset}
              disabled={pending}
            >
              <ChevronLeft aria-hidden className="rtl:-scale-x-100" />
              {t("templateDialog.back")}
            </Button>
          ) : null}
          <DialogHeader>
            <DialogTitle>
              {template
                ? t(`templates.${template.slug}` as "templates.camping")
                : t("templateDialog.title")}
            </DialogTitle>
            <DialogDescription>
              {template
                ? t("templateDialog.previewDescription")
                : t("templateDialog.description")}
            </DialogDescription>
          </DialogHeader>

          {!template ? (
            <ul className="flex flex-col gap-2">
              {templates.map((candidate) => (
                <li key={candidate.id}>
                  <button
                    type="button"
                    data-template={candidate.slug}
                    onClick={() => choose(candidate)}
                    className="flex min-h-14 w-full items-center gap-3 rounded-xl border bg-card px-4 py-3 text-start focus-ring hover:bg-muted/60"
                  >
                    <span className="flex min-w-0 flex-1 flex-col">
                      <span className="font-semibold">
                        {t(
                          `templates.${candidate.slug}` as "templates.camping",
                        )}
                      </span>
                      <span className="text-sm text-muted-foreground">
                        {t("templateDialog.itemCount", {
                          count: candidate.group.length,
                        })}
                      </span>
                    </span>
                    <ChevronRight
                      aria-hidden
                      className="size-5 shrink-0 text-muted-foreground rtl:-scale-x-100"
                    />
                  </button>
                </li>
              ))}
            </ul>
          ) : (
            <section
              aria-labelledby={`${listId}-title`}
              className="flex flex-col gap-2"
            >
              <div className="flex items-start gap-3">
                <IconSquare icon={Users} size="sm" />
                <div className="flex min-w-0 flex-col gap-0.5">
                  <h3 id={`${listId}-title`} className="font-semibold">
                    {t("templateDialog.groupTitle")}
                  </h3>
                  <p className="text-sm text-muted-foreground">
                    {t("templateDialog.groupHint")}
                  </p>
                </div>
              </div>
              {addable.length > 0 ? (
                <div className="flex items-center gap-1 border-b pb-1">
                  <Checkbox
                    id={allId}
                    checked={allState}
                    onCheckedChange={(checked) =>
                      setSelected(
                        checked === true
                          ? new Set(addable.map((item) => item.id))
                          : new Set(),
                      )
                    }
                  />
                  <label
                    htmlFor={allId}
                    className="flex-1 cursor-pointer py-2 font-semibold"
                  >
                    {t("templateDialog.includeGroup", {
                      count: chosen.length,
                      total: addable.length,
                    })}
                  </label>
                </div>
              ) : null}
              <ul className="flex max-h-[45vh] flex-col overflow-y-auto">
                {template.group.map((item) => {
                  const already = existing.has(nameKey(item.name));
                  const id = `${listId}-${item.id}`;
                  const style = categoryStyle({
                    kind: "builtin",
                    key: item.category,
                  });
                  return (
                    <li
                      key={item.id}
                      data-testid="template-item"
                      className="flex items-center gap-1"
                    >
                      <Checkbox
                        id={id}
                        checked={!already && selected.has(item.id)}
                        disabled={already || pending}
                        onCheckedChange={(checked) =>
                          toggle(item.id, checked === true)
                        }
                      />
                      <label
                        htmlFor={id}
                        className="flex min-w-0 flex-1 cursor-pointer items-center gap-3 py-2"
                      >
                        <IconSquare
                          icon={style.icon}
                          tone={style.tone}
                          size="sm"
                        />
                        <span className="flex min-w-0 flex-col">
                          {/* Aligned to the page's start; the name keeps its own direction. */}
                          <span className="font-medium [overflow-wrap:anywhere]">
                            <bdi>{item.name}</bdi>
                          </span>
                          <span className="text-sm text-muted-foreground">
                            {already
                              ? t("templateDialog.already")
                              : t("templateDialog.itemMeta", {
                                  category: t(`categories.${item.category}`),
                                  count: item.defaultQuantity,
                                })}
                          </span>
                        </span>
                      </label>
                    </li>
                  );
                })}
              </ul>
              <p className="text-sm text-muted-foreground">
                {t("templateDialog.suggestions")}
              </p>
            </section>
          )}

          {errorKey ? (
            <FormAlert variant="error">{t(`errors.${errorKey}`)}</FormAlert>
          ) : null}

          <DialogFooter className={cn(STICKY_FOOTER, "gap-2 sm:justify-end")}>
            <Button
              type="button"
              variant="outline"
              disabled={pending}
              onClick={() => {
                reset();
                onOpenChange(false);
              }}
            >
              {t("templateDialog.cancel")}
            </Button>
            {template ? (
              <Button
                type="button"
                onClick={apply}
                disabled={pending || chosen.length === 0}
              >
                {pending ? (
                  <>
                    <LoaderCircle aria-hidden className="animate-spin" />
                    {t("templateDialog.applying")}
                  </>
                ) : (
                  t("templateDialog.apply", { count: chosen.length })
                )}
              </Button>
            ) : null}
          </DialogFooter>
        </div>
      </DialogContent>
    </Dialog>
  );
}
