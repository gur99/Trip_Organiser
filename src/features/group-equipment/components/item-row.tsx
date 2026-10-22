"use client";

import { ChevronRight } from "lucide-react";
import { useTranslations } from "next-intl";

import { type PillTone, StatusPill } from "@/components/ui/status-pill";
import {
  type ItemState,
  itemProgress,
  itemState,
} from "@/domain/group-progress";
import type { Participant } from "@/features/membership/participants";
import { UserAvatar } from "@/features/profile/components/user-avatar";

import type { GroupItem } from "../equipment";

/** Each derived state has its own label; color only reinforces it. */
export const STATE_TONES: Record<ItemState, PillTone> = {
  unassigned: "warning",
  partial: "warning",
  not_ready: "neutral",
  ready: "primary",
  packed: "success",
};

/** "Tent · Needs 4 · 2 unassigned" or the item's state, plus who brings how many. */
export function ItemStatePill({ item }: { item: GroupItem }) {
  const t = useTranslations("equipment.state");
  const state = itemState(item);
  return (
    <StatusPill tone={STATE_TONES[state]}>
      {state === "partial"
        ? t("partial", { count: itemProgress(item).remaining })
        : t(state)}
    </StatusPill>
  );
}

/**
 * One item: a row button that opens the item sheet. Shows the name (user content,
 * dir="auto"), its state, the required quantity and each share with its holder.
 */
export function ItemRow({
  item,
  participants,
  myUserId,
  onOpen,
}: {
  item: GroupItem;
  participants: Participant[];
  myUserId: string;
  onOpen: () => void;
}) {
  const t = useTranslations("equipment");
  const byId = new Map(participants.map((person) => [person.userId, person]));

  return (
    <li data-testid="equipment-item">
      <button
        type="button"
        data-item-open={item.id}
        onClick={onOpen}
        className="flex min-h-11 w-full items-center gap-3 rounded-lg px-2 py-3 text-start focus-ring hover:bg-muted/60"
      >
        <span className="flex min-w-0 flex-1 flex-col gap-1.5">
          <span className="flex flex-wrap items-center gap-x-2 gap-y-1">
            <span className="font-medium [overflow-wrap:anywhere]">
              <bdi>{item.name}</bdi>
            </span>
            <ItemStatePill item={item} />
          </span>
          <span className="flex flex-wrap items-center gap-x-3 gap-y-1.5 text-sm text-muted-foreground">
            <span className="tabular-nums">
              {t("row.required", { count: item.quantityRequired })}
            </span>
            {item.allocations.length === 0 ? (
              <span>{t("row.nobody")}</span>
            ) : (
              item.allocations.map((share) => {
                const person = byId.get(share.userId);
                const name =
                  share.userId === myUserId
                    ? t("row.you")
                    : (person?.displayName ?? t("row.formerParticipant"));
                return (
                  <span
                    key={share.id}
                    className="inline-flex min-w-0 items-center gap-1.5"
                  >
                    <UserAvatar
                      name={person?.displayName ?? "?"}
                      url={person?.avatarUrl ?? null}
                      className="size-6 [&_[data-slot=avatar-fallback]]:text-[0.625rem]"
                    />
                    <span dir="auto" className="[overflow-wrap:anywhere]">
                      {name}
                    </span>
                    <bdi
                      dir="ltr"
                      className="font-semibold text-foreground tabular-nums"
                    >
                      ×{share.quantity}
                    </bdi>
                  </span>
                );
              })
            )}
          </span>
        </span>
        <ChevronRight
          aria-hidden
          className="size-5 shrink-0 text-muted-foreground rtl:-scale-x-100"
        />
      </button>
    </li>
  );
}
