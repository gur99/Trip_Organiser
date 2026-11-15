"use client";

import { useQuery } from "@tanstack/react-query";
import { LayoutTemplate, ListChecks, LockKeyhole } from "lucide-react";
import { useTranslations } from "next-intl";
import { useState } from "react";

import { Button } from "@/components/ui/button";
import { SectionCard } from "@/components/ui/card";
import { EmptyState } from "@/components/ui/empty-state";
import { ProgressBar } from "@/components/ui/progress-bar";
import { personalProgress } from "@/domain/personal-progress";
import {
  CategorySection,
  sectionsOf,
} from "@/features/group-equipment/components/category-sections";
import { TemplateDialog } from "@/features/group-equipment/components/template-dialog";
import {
  type EquipmentTemplate,
  fetchEquipment,
  type GroupItem,
} from "@/features/group-equipment/equipment";
import { tripKeys } from "@/features/membership/participants";
import { byData, useFocusKeeper } from "@/features/tasks/use-focus-keeper";
import { createClient } from "@/lib/supabase/client";

import type { PersonalItem } from "../personal-equipment";
import {
  usePersonalItems,
  useSetPersonalStatus,
} from "../use-personal-mutations";
import { BringingSection } from "./bringing-section";
import { PersonalItemRow } from "./personal-item-row";
import { PersonalItemSheet } from "./personal-item-sheet";
import { PersonalQuickAdd } from "./personal-quick-add";

/**
 * The Mine tab (M6): the caller's private checklist (D16), never seen by anyone
 * else, then the group items they are bringing, kept apart with their own heading
 * and counts. The checklist has no Realtime (D17); it refetches on focus and after
 * every change.
 */
export function PersonalView({
  tripId,
  myUserId,
  locale,
  initialItems,
  initialGroupItems,
  templates,
  onShowGroup,
}: {
  tripId: string;
  myUserId: string;
  locale: string;
  initialItems: PersonalItem[];
  initialGroupItems: GroupItem[];
  templates: EquipmentTemplate[];
  onShowGroup: () => void;
}) {
  const t = useTranslations("personalEquipment");
  const tEquipment = useTranslations("equipment");
  const [openItemId, setOpenItemId] = useState<string | null>(null);
  const [templatesOpen, setTemplatesOpen] = useState(false);
  const keepFocus = useFocusKeeper();
  const setStatus = useSetPersonalStatus(tripId);
  const { data: items = initialItems } = usePersonalItems(
    tripId,
    myUserId,
    initialItems,
  );
  // The shared group list (same cache and live updates as the Group tab).
  const { data: groupItems = initialGroupItems } = useQuery({
    queryKey: tripKeys.equipment(tripId),
    queryFn: () => fetchEquipment(createClient(), tripId),
    initialData: initialGroupItems,
  });
  const progress = personalProgress(items);
  const sections = sectionsOf(items, locale);
  const openItem = openItemId
    ? items.find((item) => item.id === openItemId)
    : undefined;
  const heading = () => document.getElementById("checklist-title");

  function closeSheet(itemId: string) {
    keepFocus([byData("data-personal-open", itemId), heading]);
    setOpenItemId(null);
  }

  const templateButton = (className?: string) => (
    <Button
      type="button"
      variant="outline"
      className={className}
      onClick={() => setTemplatesOpen(true)}
    >
      <LayoutTemplate aria-hidden />
      {tEquipment("templateDialog.open")}
    </Button>
  );

  return (
    <div className="flex w-full max-w-3xl flex-col gap-4">
      <SectionCard
        id="checklist-title"
        title={t("title")}
        icon={ListChecks}
        description={t("summary", { count: items.length })}
        action={
          items.length > 0
            ? templateButton("hidden shrink-0 sm:inline-flex")
            : null
        }
      >
        <p
          data-testid="privacy-note"
          className="flex items-start gap-2 rounded-xl bg-primary-tint p-3 text-sm text-primary-strong"
        >
          <LockKeyhole aria-hidden className="mt-0.5 size-4 shrink-0" />
          <span>{t("privacy")}</span>
        </p>

        <div className="flex flex-col gap-2">
          <div className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-1">
            <p className="font-semibold tabular-nums">
              {progress.total === 0
                ? t("progress.none")
                : progress.complete
                  ? t("progress.allPacked", { count: progress.total })
                  : t("progress.label", {
                      packed: progress.packed,
                      total: progress.total,
                    })}
            </p>
            {progress.total === 0 ? null : (
              <p className="flex flex-wrap gap-x-3 text-sm text-muted-foreground tabular-nums">
                <span>{t("progress.ready", { count: progress.ready })}</span>
                <span>
                  {t("progress.notReady", { count: progress.notReady })}
                </span>
              </p>
            )}
          </div>
          {progress.total === 0 ? null : (
            <ProgressBar
              value={progress.packed / progress.total}
              label={t("progress.label", {
                packed: progress.packed,
                total: progress.total,
              })}
            />
          )}
        </div>

        <PersonalQuickAdd tripId={tripId} />
        {items.length > 0 ? templateButton("sm:hidden") : null}
      </SectionCard>

      {items.length === 0 ? (
        <EmptyState
          icon={ListChecks}
          title={t("empty.title")}
          action={
            <Button type="button" onClick={() => setTemplatesOpen(true)}>
              <LayoutTemplate aria-hidden />
              {tEquipment("templateDialog.open")}
            </Button>
          }
        >
          {t("empty.body")}
        </EmptyState>
      ) : (
        sections.map((section) => (
          <CategorySection key={section.key} category={section.category}>
            {section.items.map((item) => (
              <PersonalItemRow
                key={item.id}
                item={item}
                onOpen={() => setOpenItemId(item.id)}
                onCycle={(status) => setStatus.mutate({ item, status })}
              />
            ))}
          </CategorySection>
        ))
      )}

      <BringingSection
        tripId={tripId}
        myUserId={myUserId}
        groupItems={groupItems}
        onShowGroup={onShowGroup}
      />

      {openItemId ? (
        <PersonalItemSheet
          key={openItemId}
          tripId={tripId}
          latest={openItem}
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
        startWith="personal"
        existingGroupNames={groupItems.map((item) => item.name)}
        existingPersonalNames={items.map((item) => item.name)}
      />
    </div>
  );
}
