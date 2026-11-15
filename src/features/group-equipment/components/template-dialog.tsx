"use client";

import {
  ChevronLeft,
  ChevronRight,
  LoaderCircle,
  LockKeyhole,
  Users,
} from "lucide-react";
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
import { useRefreshPersonalItems } from "@/features/personal-equipment/use-personal-mutations";
import { cn } from "@/lib/utils";

import { applyTemplate } from "../actions";
import { categoryStyle } from "../category-style";
import type { EquipmentTemplate, TemplateItem } from "../equipment";
import type { EquipmentErrorKey } from "../errors";
import { useFocusAboveActions } from "../use-focus-above-actions";
import { useRefreshEquipment } from "../use-equipment-mutations";
import { SHEET_SCROLL, STICKY_FOOTER } from "./item-sheet";

/** The same comparison apply_template uses (trimmed, NFC, case-insensitive). */
const nameKey = (name: string) => name.normalize("NFC").trim().toLowerCase();

type Part = "group" | "personal";

/**
 * Starting from a template (D20, D52, D54): pick one, then review its items in two
 * clearly separate parts, group equipment (shared with everyone) and the caller's
 * personal items (only ever added to their own list). The part of the tab the
 * dialog was opened from starts selected; the other starts unselected and can be
 * switched on. Every item can be left out; items a list already has are shown and
 * skipped. Quantities are suggestions and nothing is assigned.
 */
export function TemplateDialog({
  open,
  onOpenChange,
  tripId,
  templates,
  startWith,
  existingGroupNames,
  existingPersonalNames,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  tripId: string;
  templates: EquipmentTemplate[];
  /** The part that starts selected: the tab the dialog was opened from. */
  startWith: Part;
  existingGroupNames: string[];
  /** The caller's own checklist only. */
  existingPersonalNames: string[];
}) {
  const t = useTranslations("equipment");
  const refreshGroup = useRefreshEquipment(tripId);
  const refreshPersonal = useRefreshPersonalItems(tripId);
  const keepFocusVisible = useFocusAboveActions<HTMLDivElement>();
  const [templateId, setTemplateId] = useState<string | null>(null);
  const [selected, setSelected] = useState<Record<Part, Set<string>>>({
    group: new Set(),
    personal: new Set(),
  });
  const [pending, setPending] = useState(false);
  const [errorKey, setErrorKey] = useState<EquipmentErrorKey>();

  const template = templates.find((candidate) => candidate.id === templateId);
  const existing: Record<Part, Set<string>> = {
    group: new Set(existingGroupNames.map(nameKey)),
    personal: new Set(existingPersonalNames.map(nameKey)),
  };
  const addable = (part: Part) =>
    (template?.[part] ?? []).filter(
      (item) => !existing[part].has(nameKey(item.name)),
    );
  const chosen = (part: Part) =>
    addable(part).filter((item) => selected[part].has(item.id));
  const chosenCount = chosen("group").length + chosen("personal").length;

  function reset() {
    setTemplateId(null);
    setSelected({ group: new Set(), personal: new Set() });
    setErrorKey(undefined);
  }

  function choose(next: EquipmentTemplate) {
    const all = (part: Part) =>
      new Set(
        next[part]
          .filter((item) => !existing[part].has(nameKey(item.name)))
          .map((item) => item.id),
      );
    setTemplateId(next.id);
    setErrorKey(undefined);
    setSelected({
      group: startWith === "group" ? all("group") : new Set(),
      personal: startWith === "personal" ? all("personal") : new Set(),
    });
  }

  function setPart(part: Part, ids: Set<string>) {
    setSelected((current) => ({ ...current, [part]: ids }));
  }

  function toggle(part: Part, id: string, on: boolean) {
    setSelected((current) => {
      const next = new Set(current[part]);
      if (on) next.add(id);
      else next.delete(id);
      return { ...current, [part]: next };
    });
  }

  async function apply() {
    if (!template || chosenCount === 0 || pending) return;
    const groupIds = chosen("group").map((item) => item.id);
    const personalIds = chosen("personal").map((item) => item.id);
    setPending(true);
    setErrorKey(undefined);
    try {
      const result = await applyTemplate(
        tripId,
        template.id,
        groupIds,
        personalIds,
      );
      if (result.ok) {
        if (groupIds.length > 0) {
          await refreshGroup();
          toast.success(
            t("toast.templateApplied", {
              added: result.added,
              skipped: result.skipped,
            }),
          );
        }
        if (personalIds.length > 0) {
          await refreshPersonal();
          toast.success(
            t("toast.templateAppliedPersonal", {
              added: result.personalAdded,
              skipped: result.personalSkipped,
            }),
          );
        }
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

  const parts: Part[] =
    startWith === "group" ? ["group", "personal"] : ["personal", "group"];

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
                        {t("templateDialog.itemCounts", {
                          group: candidate.group.length,
                          personal: candidate.personal.length,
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
            <>
              {parts.map((part) => (
                <TemplatePart
                  key={part}
                  part={part}
                  items={template[part]}
                  existing={existing[part]}
                  selected={selected[part]}
                  addableCount={addable(part).length}
                  chosenCount={chosen(part).length}
                  disabled={pending}
                  onAll={(on) =>
                    setPart(
                      part,
                      on
                        ? new Set(addable(part).map((item) => item.id))
                        : new Set(),
                    )
                  }
                  onToggle={(id, on) => toggle(part, id, on)}
                />
              ))}
              <p className="text-sm text-muted-foreground">
                {t("templateDialog.suggestions")}
              </p>
            </>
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
                disabled={pending || chosenCount === 0}
              >
                {pending ? (
                  <>
                    <LoaderCircle aria-hidden className="animate-spin" />
                    {t("templateDialog.applying")}
                  </>
                ) : (
                  t("templateDialog.apply", { count: chosenCount })
                )}
              </Button>
            ) : null}
          </DialogFooter>
        </div>
      </DialogContent>
    </Dialog>
  );
}

/** One part of the preview: a heading that says who sees it, then its items. */
function TemplatePart({
  part,
  items,
  existing,
  selected,
  addableCount,
  chosenCount,
  disabled,
  onAll,
  onToggle,
}: {
  part: Part;
  items: TemplateItem[];
  existing: Set<string>;
  selected: Set<string>;
  addableCount: number;
  chosenCount: number;
  disabled: boolean;
  onAll: (on: boolean) => void;
  onToggle: (id: string, on: boolean) => void;
}) {
  const t = useTranslations("equipment");
  const id = useId();
  if (items.length === 0) return null;
  const personal = part === "personal";
  const allState =
    chosenCount === 0
      ? false
      : chosenCount === addableCount
        ? true
        : "indeterminate";

  return (
    <section
      aria-labelledby={`${id}-title`}
      data-testid={`template-${part}`}
      className={cn(
        "flex flex-col gap-2 rounded-xl border p-3",
        personal && "border-primary/25 bg-primary-tint/40",
      )}
    >
      <div className="flex items-start gap-3">
        <IconSquare icon={personal ? LockKeyhole : Users} size="sm" />
        <div className="flex min-w-0 flex-col gap-0.5">
          <h3 id={`${id}-title`} className="font-semibold">
            {personal
              ? t("templateDialog.personalTitle")
              : t("templateDialog.groupTitle")}
          </h3>
          <p className="text-sm text-muted-foreground">
            {personal
              ? t("templateDialog.personalHint")
              : t("templateDialog.groupHint")}
          </p>
        </div>
      </div>
      {addableCount > 0 ? (
        <div className="flex items-center gap-1 border-b pb-1">
          <Checkbox
            id={`${id}-all`}
            checked={allState}
            disabled={disabled}
            onCheckedChange={(checked) => onAll(checked === true)}
          />
          <label
            htmlFor={`${id}-all`}
            className="flex-1 cursor-pointer py-2 font-semibold"
          >
            {personal
              ? t("templateDialog.includePersonal", {
                  count: chosenCount,
                  total: addableCount,
                })
              : t("templateDialog.includeGroup", {
                  count: chosenCount,
                  total: addableCount,
                })}
          </label>
        </div>
      ) : null}
      <ul className="flex flex-col">
        {items.map((item) => {
          const already = existing.has(nameKey(item.name));
          const itemId = `${id}-${item.id}`;
          const style = categoryStyle({ kind: "builtin", key: item.category });
          return (
            <li
              key={item.id}
              data-testid="template-item"
              className="flex items-center gap-1"
            >
              <Checkbox
                id={itemId}
                checked={!already && selected.has(item.id)}
                disabled={already || disabled}
                onCheckedChange={(checked) =>
                  onToggle(item.id, checked === true)
                }
              />
              <label
                htmlFor={itemId}
                className="flex min-w-0 flex-1 cursor-pointer items-center gap-3 py-2"
              >
                <IconSquare icon={style.icon} tone={style.tone} size="sm" />
                <span className="flex min-w-0 flex-col">
                  {/* Aligned to the page's start; the name keeps its own direction. */}
                  <span className="font-medium [overflow-wrap:anywhere]">
                    <bdi>{item.name}</bdi>
                  </span>
                  <span className="text-sm text-muted-foreground">
                    {already
                      ? personal
                        ? t("templateDialog.alreadyPersonal")
                        : t("templateDialog.already")
                      : personal
                        ? t("templateDialog.personalMeta", {
                            category: t(`categories.${item.category}`),
                            count: item.defaultQuantity,
                          })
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
    </section>
  );
}
