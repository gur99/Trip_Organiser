"use client";

import { ListChecks, Users } from "lucide-react";
import { useTranslations } from "next-intl";
import { useId, useRef, useState } from "react";

import { EQUIPMENT_TABS, type EquipmentTab } from "@/domain/equipment-tabs";
import type { EquipmentFilter } from "@/domain/group-progress";
import type { Participant } from "@/features/membership/participants";
import { PersonalView } from "@/features/personal-equipment/components/personal-view";
import type { PersonalItem } from "@/features/personal-equipment/personal-equipment";
import { usePersonalItems } from "@/features/personal-equipment/use-personal-mutations";
import { cn } from "@/lib/utils";

import type { EquipmentTemplate, GroupItem } from "../equipment";
import { EquipmentView } from "./equipment-view";

const ICONS = { group: Users, mine: ListChecks } as const;

/**
 * The Equipment section's two lists (D54): Group (shared, the default) and Mine (the
 * caller's private checklist and the group items they bring). Real tabs with
 * automatic activation and arrow-key movement (mirrored in RTL); the choice is kept
 * in the URL (`?tab=mine`) so a reload or a shared link opens the same tab.
 */
export function EquipmentTabs({
  tripId,
  myUserId,
  locale,
  initialTab,
  initialFilter,
  initialItems,
  initialParticipants,
  initialPersonalItems,
  templates,
}: {
  tripId: string;
  myUserId: string;
  locale: string;
  initialTab: EquipmentTab;
  initialFilter: EquipmentFilter;
  initialItems: GroupItem[];
  initialParticipants: Participant[];
  initialPersonalItems: PersonalItem[];
  templates: EquipmentTemplate[];
}) {
  const t = useTranslations("equipment.tabs");
  const [tab, setTab] = useState<EquipmentTab>(initialTab);
  const tabs = useRef<Record<EquipmentTab, HTMLButtonElement | null>>({
    group: null,
    mine: null,
  });
  const id = useId();
  const { data: personalItems = initialPersonalItems } = usePersonalItems(
    tripId,
    myUserId,
    initialPersonalItems,
  );

  function choose(next: EquipmentTab, focus = false) {
    setTab(next);
    if (focus) tabs.current[next]?.focus();
    const url = new URL(window.location.href);
    if (next === "group") url.searchParams.delete("tab");
    else url.searchParams.set("tab", next);
    window.history.replaceState(null, "", url);
  }

  function onKeyDown(event: React.KeyboardEvent) {
    const rtl = getComputedStyle(event.currentTarget).direction === "rtl";
    const forward = rtl ? "ArrowLeft" : "ArrowRight";
    const back = rtl ? "ArrowRight" : "ArrowLeft";
    const index = EQUIPMENT_TABS.indexOf(tab);
    const last = EQUIPMENT_TABS.length - 1;
    const target =
      event.key === forward
        ? EQUIPMENT_TABS[index === last ? 0 : index + 1]
        : event.key === back
          ? EQUIPMENT_TABS[index === 0 ? last : index - 1]
          : event.key === "Home"
            ? EQUIPMENT_TABS[0]
            : event.key === "End"
              ? EQUIPMENT_TABS[last]
              : null;
    if (!target) return;
    event.preventDefault();
    choose(target, true);
  }

  return (
    <div className="flex w-full max-w-3xl flex-col gap-4">
      <div
        role="tablist"
        aria-label={t("label")}
        onKeyDown={onKeyDown}
        className="grid grid-cols-2 gap-1 rounded-xl bg-muted p-1"
      >
        {EQUIPMENT_TABS.map((option) => {
          const Icon = ICONS[option];
          const active = option === tab;
          return (
            <button
              key={option}
              ref={(element) => {
                tabs.current[option] = element;
              }}
              type="button"
              role="tab"
              id={`${id}-${option}-tab`}
              aria-selected={active}
              aria-controls={`${id}-${option}-panel`}
              tabIndex={active ? 0 : -1}
              onClick={() => choose(option)}
              className={cn(
                "flex min-h-11 items-center justify-center gap-2 rounded-lg px-3 text-sm focus-ring transition-colors",
                active
                  ? "bg-card font-semibold text-primary-strong shadow-xs"
                  : "font-medium text-muted-foreground hover:text-foreground",
              )}
            >
              <Icon aria-hidden className="size-4" />
              {t(option)}
            </button>
          );
        })}
      </div>

      {/* Each tab controls a real panel element; only the chosen one has content,
          so the hidden list's controls are never in the page twice. */}
      <div
        role="tabpanel"
        id={`${id}-group-panel`}
        aria-labelledby={`${id}-group-tab`}
        hidden={tab !== "group"}
      >
        {tab === "group" ? (
          <EquipmentView
            tripId={tripId}
            myUserId={myUserId}
            locale={locale}
            initialFilter={initialFilter}
            initialItems={initialItems}
            initialParticipants={initialParticipants}
            templates={templates}
            personalNames={personalItems.map((item) => item.name)}
          />
        ) : null}
      </div>
      <div
        role="tabpanel"
        id={`${id}-mine-panel`}
        aria-labelledby={`${id}-mine-tab`}
        hidden={tab !== "mine"}
      >
        {tab === "mine" ? (
          <PersonalView
            tripId={tripId}
            myUserId={myUserId}
            locale={locale}
            initialItems={initialPersonalItems}
            initialGroupItems={initialItems}
            templates={templates}
            onShowGroup={() => choose("group", true)}
          />
        ) : null}
      </div>
    </div>
  );
}
