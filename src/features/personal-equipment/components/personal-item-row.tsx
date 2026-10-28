"use client";

import { ChevronRight, StickyNote } from "lucide-react";
import { useTranslations } from "next-intl";

import { type PillTone, StatusPill } from "@/components/ui/status-pill";
import {
  nextPersonalStatus,
  type PersonalStatus,
} from "@/domain/personal-progress";

import type { PersonalItem } from "../personal-equipment";

/** The same tones as group shares (D53): the label carries the meaning. */
export const PERSONAL_STATUS_TONES: Record<PersonalStatus, PillTone> = {
  not_ready: "neutral",
  ready: "primary",
  packed: "success",
};

/**
 * One item of the caller's checklist: the status pill at the start is its own
 * button that moves the status on (Not ready → Ready → Packed → Not ready), and the
 * rest of the row opens the item sheet.
 */
export function PersonalItemRow({
  item,
  onOpen,
  onCycle,
}: {
  item: PersonalItem;
  onOpen: () => void;
  onCycle: (status: PersonalStatus) => void;
}) {
  const t = useTranslations("personalEquipment");
  const tStatus = useTranslations("equipment.status");
  const next = nextPersonalStatus(item.status);

  return (
    <li data-testid="personal-item" className="flex items-center gap-1">
      {/* Status first, like a checklist; a fixed width keeps the names aligned. */}
      <button
        type="button"
        onClick={() => onCycle(next)}
        aria-label={t("row.statusButton", {
          item: item.name,
          status: tStatus(item.status),
          next: tStatus(next),
        })}
        className="inline-flex min-h-11 min-w-28 shrink-0 items-center rounded-full px-1 focus-ring"
      >
        <StatusPill tone={PERSONAL_STATUS_TONES[item.status]}>
          {tStatus(item.status)}
        </StatusPill>
      </button>
      <button
        type="button"
        data-personal-open={item.id}
        onClick={onOpen}
        className="flex min-h-11 min-w-0 flex-1 items-center gap-2 rounded-lg px-2 py-3 text-start focus-ring hover:bg-muted/60"
      >
        <span className="flex min-w-0 flex-1 flex-wrap items-center gap-x-2 gap-y-1">
          <span className="font-medium [overflow-wrap:anywhere]">
            <bdi>{item.name}</bdi>
          </span>
          {item.quantity > 1 ? (
            <bdi
              dir="ltr"
              className="text-sm font-semibold text-muted-foreground tabular-nums"
            >
              {t("row.quantity", { count: item.quantity })}
            </bdi>
          ) : null}
          {item.notes ? (
            <StickyNote
              aria-hidden
              className="size-4 shrink-0 text-muted-foreground"
            />
          ) : null}
        </span>
        <ChevronRight
          aria-hidden
          className="size-5 shrink-0 text-muted-foreground rtl:-scale-x-100"
        />
      </button>
    </li>
  );
}
