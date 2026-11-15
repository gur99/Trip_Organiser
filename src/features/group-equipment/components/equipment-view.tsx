"use client";

import { useQuery } from "@tanstack/react-query";
import { Backpack, CircleCheckBig, LayoutTemplate, Users } from "lucide-react";
import { useTranslations } from "next-intl";
import { useEffect, useId, useRef, useState } from "react";

import { Button } from "@/components/ui/button";
import { SectionCard } from "@/components/ui/card";
import { EmptyState } from "@/components/ui/empty-state";
import { ProgressBar } from "@/components/ui/progress-bar";
import {
  EQUIPMENT_FILTERS,
  type EquipmentFilter,
  groupProgress,
  matchesFilter,
} from "@/domain/group-progress";
import {
  fetchParticipants,
  type Participant,
  tripKeys,
} from "@/features/membership/participants";
import { byData, useFocusKeeper } from "@/features/tasks/use-focus-keeper";
import { createClient } from "@/lib/supabase/client";
import { cn } from "@/lib/utils";

import {
  type EquipmentTemplate,
  fetchEquipment,
  type GroupItem,
} from "../equipment";
import { CategorySection, sectionsOf } from "./category-sections";
import { ItemRow } from "./item-row";
import { ItemSheet } from "./item-sheet";
import { QuickAddItem } from "./quick-add-item";
import { TemplateDialog } from "./template-dialog";

/**
 * The trip's shared group equipment (M5). Data comes from the client cache, seeded
 * by the server render and refetched through RLS when the trip's equipment signal
 * moves, on focus and on reconnect (D41). Every participant manages every item; the
 * database enforces the quantities (D18) and membership.
 */
export function EquipmentView({
  tripId,
  myUserId,
  locale,
  initialFilter,
  initialItems,
  initialParticipants,
  templates,
  personalNames,
}: {
  tripId: string;
  myUserId: string;
  locale: string;
  initialFilter: EquipmentFilter;
  initialItems: GroupItem[];
  initialParticipants: Participant[];
  templates: EquipmentTemplate[];
  /** The caller's own checklist (for the template preview's personal part). */
  personalNames: string[];
}) {
  const t = useTranslations("equipment");
  // Coming back from the Mine tab remounts the list: the URL still holds the filter
  // (on the first render it is the same value the server used).
  const [filter, setFilter] = useState<EquipmentFilter>(() => {
    if (typeof window === "undefined") return initialFilter;
    const fromUrl = new URL(window.location.href).searchParams.get("filter");
    return EQUIPMENT_FILTERS.find((option) => option === fromUrl) ?? "all";
  });
  const [openItemId, setOpenItemId] = useState<string | null>(null);
  const [templatesOpen, setTemplatesOpen] = useState(false);
  const keepFocus = useFocusKeeper();
  const chips = useRef<HTMLDivElement>(null);
  const progressId = useId();
  const heading = () => document.getElementById("equipment-title");

  const { data: items = initialItems } = useQuery({
    queryKey: tripKeys.equipment(tripId),
    queryFn: () => fetchEquipment(createClient(), tripId),
    initialData: initialItems,
  });
  const { data: participants = initialParticipants } = useQuery({
    queryKey: tripKeys.participants(tripId),
    queryFn: () => fetchParticipants(createClient(), tripId),
    initialData: initialParticipants,
  });

  const progress = groupProgress(items);
  const counts = Object.fromEntries(
    EQUIPMENT_FILTERS.map((option) => [
      option,
      items.filter((item) => matchesFilter(item, option)).length,
    ]),
  ) as Record<EquipmentFilter, number>;
  const visible = items.filter((item) => matchesFilter(item, filter));
  const sections = sectionsOf(visible, locale);
  const openItem = openItemId
    ? items.find((item) => item.id === openItemId)
    : undefined;

  // On phones the chips scroll sideways: keep the chosen one in view (also when the
  // page opens with a filter from the URL). "nearest" scrolls only as far as
  // needed, in either direction (RTL too), and leaves the page itself alone.
  useEffect(() => {
    chips.current
      ?.querySelector<HTMLElement>('[aria-pressed="true"]')
      ?.scrollIntoView({ block: "nearest", inline: "nearest" });
  }, [filter]);

  function chooseFilter(next: EquipmentFilter) {
    setFilter(next);
    // Kept in the URL so a reload or a shared link opens the same list.
    const url = new URL(window.location.href);
    if (next === "all") url.searchParams.delete("filter");
    else url.searchParams.set("filter", next);
    window.history.replaceState(null, "", url);
  }

  /** Focus returns to the item's row (wherever it is now), or to the heading. */
  function closeSheet(itemId: string) {
    keepFocus([byData("data-item-open", itemId), heading]);
    setOpenItemId(null);
  }

  return (
    <div className="flex w-full max-w-3xl flex-col gap-4">
      <SectionCard
        id="equipment-title"
        title={t("title")}
        icon={Backpack}
        description={t("summary", { count: items.length })}
        action={
          items.length > 0 ? (
            <Button
              type="button"
              variant="outline"
              className="hidden shrink-0 sm:inline-flex"
              onClick={() => setTemplatesOpen(true)}
            >
              <LayoutTemplate aria-hidden />
              {t("templateDialog.open")}
            </Button>
          ) : null
        }
      >
        <div className="flex flex-col gap-2">
          <div className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-1">
            <p id={progressId} className="font-semibold tabular-nums">
              {progress.packedShare === null
                ? t("progress.none")
                : progress.complete
                  ? t("progress.allPacked", { count: progress.required })
                  : t("progress.label", {
                      packed: progress.packed,
                      required: progress.required,
                    })}
            </p>
            {progress.packedShare === null ? null : (
              <p className="flex flex-wrap gap-x-3 text-sm text-muted-foreground tabular-nums">
                <span>{t("progress.ready", { count: progress.ready })}</span>
                <span>
                  {t("progress.notReady", { count: progress.notReady })}
                </span>
                <span
                  className={cn(
                    progress.unassigned > 0 && "font-semibold text-warning",
                  )}
                >
                  {t("progress.unassigned", { count: progress.unassigned })}
                </span>
              </p>
            )}
          </div>
          {progress.packedShare === null ? null : (
            <ProgressBar
              value={progress.packedShare}
              label={t("progress.label", {
                packed: progress.packed,
                required: progress.required,
              })}
            />
          )}
        </div>

        {items.length > 0 ? (
          <div
            ref={chips}
            role="group"
            aria-label={t("filters.label")}
            className="-mx-1 flex gap-2 overflow-x-auto px-1 pb-1"
          >
            {EQUIPMENT_FILTERS.map((option) => (
              <button
                key={option}
                type="button"
                aria-pressed={filter === option}
                onClick={() => chooseFilter(option)}
                className={cn(
                  "inline-flex min-h-11 shrink-0 items-center gap-2 rounded-full border px-4 text-sm font-semibold focus-ring transition-colors",
                  filter === option
                    ? "border-primary bg-primary text-primary-foreground"
                    : "border-input bg-card text-foreground hover:bg-muted",
                )}
              >
                {t(`filters.${option}`)}
                <span
                  className={cn(
                    "rounded-full px-2 py-0.5 text-caption tabular-nums",
                    filter === option
                      ? "bg-primary-foreground/20"
                      : "bg-muted text-muted-foreground",
                  )}
                >
                  {counts[option]}
                </span>
              </button>
            ))}
          </div>
        ) : null}

        <QuickAddItem tripId={tripId} />

        {items.length > 0 ? (
          <Button
            type="button"
            variant="outline"
            className="sm:hidden"
            onClick={() => setTemplatesOpen(true)}
          >
            <LayoutTemplate aria-hidden />
            {t("templateDialog.open")}
          </Button>
        ) : null}
      </SectionCard>

      {items.length === 0 ? (
        <EmptyState
          icon={Backpack}
          title={t("empty.title")}
          action={
            <Button type="button" onClick={() => setTemplatesOpen(true)}>
              <LayoutTemplate aria-hidden />
              {t("templateDialog.open")}
            </Button>
          }
        >
          {t("empty.body")}
        </EmptyState>
      ) : visible.length === 0 ? (
        filter === "unassigned" ? (
          <EmptyState icon={Users} title={t("empty.unassignedTitle")}>
            {t("empty.unassignedBody")}
          </EmptyState>
        ) : (
          <EmptyState icon={CircleCheckBig} title={t("empty.notPackedTitle")}>
            {t("empty.notPackedBody")}
          </EmptyState>
        )
      ) : (
        sections.map((section) => (
          <CategorySection key={section.key} category={section.category}>
            {section.items.map((item) => (
              <ItemRow
                key={item.id}
                item={item}
                participants={participants}
                myUserId={myUserId}
                onOpen={() => setOpenItemId(item.id)}
              />
            ))}
          </CategorySection>
        ))
      )}

      {openItemId ? (
        <ItemSheet
          key={openItemId}
          tripId={tripId}
          latest={openItem}
          participants={participants}
          myUserId={myUserId}
          onClose={() => closeSheet(openItemId)}
          onDeleted={() => {
            keepFocus([heading]);
            setOpenItemId(null);
          }}
        />
      ) : null}

      <TemplateDialog
        open={templatesOpen}
        onOpenChange={setTemplatesOpen}
        tripId={tripId}
        templates={templates}
        startWith="group"
        existingGroupNames={items.map((item) => item.name)}
        existingPersonalNames={personalNames}
      />
    </div>
  );
}
