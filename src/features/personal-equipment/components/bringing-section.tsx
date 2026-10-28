"use client";

import { Users } from "lucide-react";
import { useTranslations } from "next-intl";

import { Button } from "@/components/ui/button";
import { SectionCard } from "@/components/ui/card";
import { StatusPill } from "@/components/ui/status-pill";
import { nextStatus } from "@/domain/group-progress";
import { IconSquare } from "@/components/ui/icon-square";
import { categoryStyle } from "@/features/group-equipment/category-style";
import type { GroupItem } from "@/features/group-equipment/equipment";
import { useSetAllocationStatus } from "@/features/group-equipment/use-equipment-mutations";

import { PERSONAL_STATUS_TONES } from "./personal-item-row";

/**
 * "Group items I'm bringing": the caller's shares of the shared group equipment,
 * with their status. This is group data that every participant sees (the shared
 * group list, with its live updates), kept visibly apart from the private
 * checklist and its progress. Status changes are the Group tab's (optimistic,
 * version-checked).
 */
export function BringingSection({
  tripId,
  myUserId,
  groupItems,
  onShowGroup,
}: {
  tripId: string;
  myUserId: string;
  groupItems: GroupItem[];
  onShowGroup: () => void;
}) {
  const t = useTranslations("personalEquipment.bringing");
  const tStatus = useTranslations("equipment.status");
  const tRow = useTranslations("personalEquipment.row");
  const setStatus = useSetAllocationStatus(tripId);
  const mine = groupItems.flatMap((item) => {
    const share = item.allocations.find((s) => s.userId === myUserId);
    return share ? [{ item, share }] : [];
  });
  const packed = mine.filter(({ share }) => share.status === "packed").length;

  return (
    <SectionCard
      id="bringing-title"
      title={t("title")}
      icon={Users}
      description={t("description")}
    >
      {mine.length === 0 ? (
        <div className="flex flex-col items-start gap-3">
          <p className="text-sm text-muted-foreground">{t("empty")}</p>
          <Button type="button" variant="outline" onClick={onShowGroup}>
            {t("emptyAction")}
          </Button>
        </div>
      ) : (
        <>
          <p className="font-semibold tabular-nums">
            {t("count", { packed, count: mine.length })}
          </p>
          <ul className="flex flex-col divide-y">
            {mine.map(({ item, share }) => {
              const style = categoryStyle(item.category);
              const next = nextStatus(share.status);
              return (
                <li
                  key={share.id}
                  data-testid="bringing-item"
                  className="flex items-center gap-3 py-2"
                >
                  <IconSquare icon={style.icon} tone={style.tone} size="sm" />
                  <span className="flex min-w-0 flex-1 flex-col">
                    <span className="font-medium [overflow-wrap:anywhere]">
                      <bdi>{item.name}</bdi>
                    </span>
                    <span className="text-sm text-muted-foreground tabular-nums">
                      {t("share", {
                        count: share.quantity,
                        required: item.quantityRequired,
                      })}
                    </span>
                  </span>
                  <button
                    type="button"
                    onClick={() =>
                      setStatus.mutate({ allocation: share, status: next })
                    }
                    aria-label={tRow("statusButton", {
                      item: item.name,
                      status: tStatus(share.status),
                      next: tStatus(next),
                    })}
                    className="inline-flex min-h-11 shrink-0 items-center rounded-full px-1 focus-ring"
                  >
                    <StatusPill tone={PERSONAL_STATUS_TONES[share.status]}>
                      {tStatus(share.status)}
                    </StatusPill>
                  </button>
                </li>
              );
            })}
          </ul>
        </>
      )}
    </SectionCard>
  );
}
