"use client";

import { useQueryClient } from "@tanstack/react-query";
import {
  ArrowRightLeft,
  CircleUserRound,
  Ellipsis,
  LoaderCircle,
  Pencil,
  Trash2,
  TriangleAlert,
  UserMinus,
  UserPlus,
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
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { ProgressBar } from "@/components/ui/progress-bar";
import { QuantityStepper } from "@/components/ui/quantity-stepper";
import { StatusPill } from "@/components/ui/status-pill";
import {
  type AllocationChange,
  type AllocationDraft,
  bringTheRest,
  draftChanges,
  draftRemaining,
  draftTotal,
  removeShare,
  setDraftQuantity,
  statusResets,
  stepperMax,
} from "@/domain/allocation-draft";
import {
  EQUIPMENT_CATEGORIES,
  type ItemCategory,
} from "@/domain/equipment-categories";
import {
  type AllocationStatus,
  itemProgress,
  nextStatus,
  type ShareLike,
} from "@/domain/group-progress";
import { type Participant, tripKeys } from "@/features/membership/participants";
import { UserAvatar } from "@/features/profile/components/user-avatar";
import { cn } from "@/lib/utils";

import {
  type AllocationResult,
  deleteItem,
  saveAllocations,
  setAllocation,
  transferAllocation,
  updateItem,
} from "../actions";
import type { Allocation, GroupItem } from "../equipment";
import type { EquipmentErrorKey } from "../errors";
import {
  EQUIPMENT_LIMITS,
  type EquipmentValidationKey,
  type ItemField,
  type ItemPatchInput,
} from "../schemas";
import {
  useRefreshEquipment,
  useSetAllocationStatus,
  useUpdateCachedItem,
} from "../use-equipment-mutations";
import { useFocusAboveActions } from "../use-focus-above-actions";
import { ItemStatePill } from "./item-row";

/**
 * Sheet actions stay in view while a long sheet scrolls (many participants, or a
 * phone with the keyboard open): one compact, opaque row pinned to the bottom of the
 * sheet's scroll area. Sticky offsets count from inside the sheet's padding, so a
 * negative inset equal to that padding pins it flush and nothing peeks out below.
 * The sheet's scroll padding (SHEET_SCROLL) keeps a focused field above it. On the
 * narrowest phones the two buttons share the row and their labels may wrap.
 */
export const STICKY_FOOTER =
  "sticky -bottom-[calc(1.25rem+env(safe-area-inset-bottom))] z-10 -mx-5 -mb-[calc(1.25rem+env(safe-area-inset-bottom))] flex-row border-t bg-popover px-5 pt-3 pb-[calc(1.25rem+env(safe-area-inset-bottom))] sm:-bottom-6 sm:-mx-6 sm:-mb-6 sm:px-6 sm:pb-6 [&>button]:h-auto [&>button]:min-h-11 [&>button]:min-w-0 [&>button]:flex-1 [&>button]:py-2 [&>button]:whitespace-normal sm:[&>button]:flex-none";

/** Scrolling to a focused field leaves room for the sticky actions. */
export const SHEET_SCROLL = "scroll-pb-32";

const STATUS_TONES = {
  not_ready: "neutral",
  ready: "primary",
  packed: "success",
} as const;

const savedDraft = (item: GroupItem): AllocationDraft =>
  Object.fromEntries(item.allocations.map((s) => [s.userId, s.quantity]));

/**
 * One item as a sheet (a bottom sheet on phones): who brings how many, how ready each
 * share is, and the item's details. Assignment changes are a draft saved at once,
 * all or nothing (D50); status changes and quick actions save immediately. While it
 * is open, rows the user has not touched follow live changes; touched rows keep the
 * quantity the user saw, so a concurrent change is refused, never overwritten.
 */
export function ItemSheet({
  tripId,
  latest,
  participants,
  myUserId,
  onClose,
  onDeleted,
}: {
  tripId: string;
  /** The item in the live list now, or undefined once it is deleted. */
  latest: GroupItem | undefined;
  participants: Participant[];
  myUserId: string;
  onClose: () => void;
  onDeleted: () => void;
}) {
  const t = useTranslations("equipment");
  const [opened] = useState(latest);
  const item = latest ?? opened;
  const [mode, setMode] = useState<"shares" | "details">("shares");
  const [busy, setBusy] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const deleteButton = useRef<HTMLButtonElement>(null);
  const updateCached = useUpdateCachedItem(tripId);
  const keepFocusVisible = useFocusAboveActions<HTMLDivElement>();
  if (!item) return null;
  const deleted = latest === undefined;
  const prepared = item.allocations.some((s) => s.status !== "not_ready");

  return (
    <Dialog
      open
      onOpenChange={(open) => {
        if (!open && !busy) onClose();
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
                <ItemStatePill item={item} />
                <DialogDescription>
                  {mode === "shares"
                    ? t("sheet.description")
                    : t("details.description")}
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
              disabled={busy}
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

          {mode === "shares" ? (
            <SharesEditor
              tripId={tripId}
              item={item}
              deleted={deleted}
              participants={participants}
              myUserId={myUserId}
              onBusy={setBusy}
              onEditDetails={() => setMode("details")}
              deleteAction={
                <Button
                  ref={deleteButton}
                  type="button"
                  variant="ghost"
                  className="text-destructive hover:bg-destructive-tint"
                  onClick={() => setConfirmDelete(true)}
                  disabled={busy || deleted}
                >
                  <Trash2 aria-hidden />
                  {t("sheet.delete")}
                </Button>
              }
            />
          ) : (
            <DetailsEditor
              tripId={tripId}
              item={item}
              deleted={deleted}
              onBusy={setBusy}
              onDone={() => setMode("shares")}
            />
          )}
        </div>
      </DialogContent>

      <ConfirmActionDialog
        open={confirmDelete}
        onOpenChange={setConfirmDelete}
        destructive
        title={t.rich("deleteDialog.title", { ...richTags, name: item.name })}
        description={t("deleteDialog.body")}
        extra={
          prepared ? (
            <p className="text-sm font-semibold text-warning">
              {t("deleteDialog.prepared")}
            </p>
          ) : undefined
        }
        confirmLabel={t("deleteDialog.confirm")}
        pendingLabel={t("deleteDialog.pending")}
        cancelLabel={t("deleteDialog.cancel")}
        errorMessage={(key) => t(`errors.${key as EquipmentErrorKey}`)}
        action={() => deleteItem(tripId, item.id)}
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

/** Participants for the editor: me first, then by name; former holders last. */
function rowsFor(
  participants: Participant[],
  item: GroupItem,
  myUserId: string,
): { userId: string; person: Participant | undefined }[] {
  const people = [...participants].sort((a, b) =>
    a.userId === myUserId
      ? -1
      : b.userId === myUserId
        ? 1
        : a.displayName.localeCompare(b.displayName),
  );
  const known = new Set(people.map((person) => person.userId));
  return [
    ...people.map((person) => ({ userId: person.userId, person })),
    ...item.allocations
      .filter((share) => !known.has(share.userId))
      .map((share) => ({ userId: share.userId, person: undefined })),
  ];
}

function SharesEditor({
  tripId,
  item,
  deleted,
  participants,
  myUserId,
  onBusy,
  onEditDetails,
  deleteAction,
}: {
  tripId: string;
  item: GroupItem;
  deleted: boolean;
  participants: Participant[];
  myUserId: string;
  onBusy: (busy: boolean) => void;
  onEditDetails: () => void;
  /** Destructive, so last in the content rather than in the sticky actions. */
  deleteAction: React.ReactNode;
}) {
  const t = useTranslations("equipment");
  const queryClient = useQueryClient();
  const refresh = useRefreshEquipment(tripId);
  const setStatus = useSetAllocationStatus(tripId);
  const liveId = useId();

  // base: the shares the user is looking at; draft: what they want them to be.
  const [base, setBase] = useState(() => savedDraft(item));
  const [draft, setDraft] = useState(() => savedDraft(item));
  const [seen, setSeen] = useState(item.allocations);
  const [errorKey, setErrorKey] = useState<EquipmentErrorKey>();
  const [pending, setPending] = useState(false);
  const [moving, setMoving] = useState<Allocation | null>(null);
  const [removing, setRemoving] = useState<Allocation | null>(null);

  // Newer saved shares arrived: rows the user has not touched follow them.
  if (item.allocations !== seen) {
    const latest = savedDraft(item);
    const nextBase = { ...base };
    const nextDraft = { ...draft };
    for (const userId of new Set([
      ...Object.keys(latest),
      ...Object.keys(base),
      ...Object.keys(draft),
    ])) {
      if ((draft[userId] ?? 0) === (base[userId] ?? 0)) {
        nextBase[userId] = latest[userId] ?? 0;
        nextDraft[userId] = latest[userId] ?? 0;
      }
    }
    setSeen(item.allocations);
    setBase(nextBase);
    setDraft(nextDraft);
  }

  const required = item.quantityRequired;
  const saved = savedDraft(item);
  const baseShares: ShareLike[] = Object.entries(base)
    .filter(([, quantity]) => quantity > 0)
    .map(([userId, quantity]) => ({
      userId,
      quantity,
      status:
        item.allocations.find((share) => share.userId === userId)?.status ??
        "not_ready",
    }));
  const changes = draftChanges(baseShares, draft);
  const dirty = changes.length > 0;
  const resets = statusResets(baseShares, draft);
  const remaining = draftRemaining(required, draft);
  const assigned = draftTotal(draft);
  const savedRemaining = itemProgress(item).remaining;
  const rows = rowsFor(participants, item, myUserId);
  const nameOf = (userId: string) => {
    const person = participants.find((p) => p.userId === userId);
    return person?.displayName ?? t("row.formerParticipant");
  };
  const disabled = pending || deleted;

  function busy(value: boolean) {
    setPending(value);
    onBusy(value);
  }

  /** Reports a refused change; quantity refusals bring in the latest shares. */
  async function refused(key: EquipmentErrorKey) {
    setErrorKey(key);
    if (
      key === "allocationChanged" ||
      key === "exceedsRemaining" ||
      key === "insufficientSource" ||
      key === "notAParticipant"
    ) {
      await refresh();
      const fresh = queryClient
        .getQueryData<GroupItem[]>(tripKeys.equipment(tripId))
        ?.find((candidate) => candidate.id === item.id);
      // The user now sees the latest numbers; their own edits stay in the draft.
      if (fresh) setBase(savedDraft(fresh));
    }
  }

  function resetToast(statusReset: string[]) {
    for (const userId of statusReset) {
      toast(
        userId === myUserId
          ? t.rich("toast.statusResetMine", { ...richTags, item: item.name })
          : t.rich("toast.statusReset", {
              ...richTags,
              name: nameOf(userId),
              item: item.name,
            }),
      );
    }
  }

  async function run(action: () => Promise<AllocationResult>) {
    busy(true);
    setErrorKey(undefined);
    try {
      const result = await action();
      if (result.ok) {
        resetToast(result.statusReset);
        await refresh();
        return true;
      }
      await refused(result.errorKey);
    } catch {
      setErrorKey("unexpected");
    } finally {
      busy(false);
    }
    return false;
  }

  async function save(event: React.FormEvent) {
    event.preventDefault();
    if (!dirty || disabled) return;
    const ok = await run(() => saveAllocations(tripId, item.id, changes));
    if (ok) {
      setBase(draft);
      toast.success(t("toast.assigned"));
    }
  }

  async function quick(change: AllocationChange | null) {
    if (!change || dirty || disabled) return;
    if (await run(() => setAllocation(tripId, item.id, change))) {
      toast.success(t("toast.assigned"));
    }
  }

  return (
    <form onSubmit={save} noValidate className="flex flex-col gap-4">
      <div className="flex flex-col gap-2 rounded-xl bg-muted/60 p-3">
        <dl
          id={liveId}
          aria-live="polite"
          className="grid grid-cols-3 gap-2 text-center"
        >
          {(
            [
              ["required", required],
              ["assigned", assigned],
              ["remaining", Math.max(remaining, 0)],
            ] as const
          ).map(([key, value]) => (
            <div key={key} className="flex flex-col">
              <dt className="text-caption font-semibold text-muted-foreground">
                {t(`sheet.${key}`)}
              </dt>
              <dd
                className={cn(
                  "text-numeral font-bold tabular-nums",
                  key === "remaining" && value > 0 && "text-warning",
                )}
              >
                {value}
              </dd>
            </div>
          ))}
        </dl>
        <ProgressBar
          value={required === 0 ? null : Math.min(assigned / required, 1)}
          label={t("sheet.bar", { assigned, required })}
        />
      </div>

      <div className="flex flex-wrap gap-2">
        {savedRemaining > 0 ? (
          <Button
            type="button"
            variant="outline"
            disabled={dirty || disabled}
            onClick={() =>
              quick(bringTheRest(required, item.allocations, myUserId))
            }
          >
            <UserPlus aria-hidden />
            {t("sheet.bringRest", { count: savedRemaining })}
          </Button>
        ) : null}
        <Button
          type="button"
          variant="ghost"
          onClick={onEditDetails}
          disabled={disabled || dirty}
        >
          <Pencil aria-hidden />
          {t("sheet.editDetails")}
        </Button>
      </div>
      {dirty ? (
        <p className="-mt-2 text-sm text-muted-foreground">
          {t("sheet.quickActionsBlocked")}
        </p>
      ) : null}

      <fieldset className="flex flex-col gap-1">
        <legend className="mb-1 font-semibold">{t("sheet.sharesTitle")}</legend>
        <ul className="flex flex-col divide-y">
          {rows.map(({ userId, person }) => {
            const share = item.allocations.find((s) => s.userId === userId);
            const value = draft[userId] ?? 0;
            const touched = value !== (base[userId] ?? 0);
            const movedMeanwhile =
              touched && (saved[userId] ?? 0) !== (base[userId] ?? 0);
            const name =
              userId === myUserId
                ? t("sheet.you", { name: person?.displayName ?? "" })
                : (person?.displayName ?? t("row.formerParticipant"));
            const plain = person?.displayName ?? t("row.formerParticipant");
            return (
              <li
                key={userId}
                data-testid="share-row"
                className="flex flex-col gap-2 py-3"
              >
                <div className="flex items-center gap-2">
                  <span className="flex min-w-0 flex-1 items-center gap-2">
                    {person ? (
                      <UserAvatar
                        name={person.displayName}
                        url={person.avatarUrl}
                      />
                    ) : (
                      <CircleUserRound
                        aria-hidden
                        className="size-8 text-muted-foreground"
                      />
                    )}
                    <span
                      dir="auto"
                      className="min-w-0 font-medium [overflow-wrap:anywhere]"
                    >
                      {name}
                    </span>
                  </span>
                  <span className="flex shrink-0 items-center gap-1">
                    <QuantityStepper
                      value={value}
                      max={stepperMax(required, draft, userId)}
                      onChange={(next) =>
                        setDraft((current) =>
                          setDraftQuantity(required, current, userId, next),
                        )
                      }
                      disabled={disabled}
                      label={t("sheet.shareLabel", {
                        name: plain,
                        item: item.name,
                      })}
                      decreaseLabel={t("sheet.decrease", {
                        name: plain,
                        item: item.name,
                      })}
                      increaseLabel={t("sheet.increase", {
                        name: plain,
                        item: item.name,
                      })}
                    />
                    {share ? (
                      <DropdownMenu>
                        <DropdownMenuTrigger asChild>
                          <Button
                            type="button"
                            variant="ghost"
                            size="icon"
                            disabled={disabled || dirty}
                            aria-label={t("sheet.actions", { name: plain })}
                          >
                            <Ellipsis aria-hidden />
                          </Button>
                        </DropdownMenuTrigger>
                        <DropdownMenuContent>
                          {savedRemaining > 0 ? (
                            <DropdownMenuItem
                              onSelect={() =>
                                quick(
                                  bringTheRest(
                                    required,
                                    item.allocations,
                                    userId,
                                  ),
                                )
                              }
                            >
                              <UserPlus aria-hidden />
                              {userId === myUserId
                                ? t("sheet.bringRest", {
                                    count: savedRemaining,
                                  })
                                : t("sheet.assignRest", {
                                    count: savedRemaining,
                                    name: plain,
                                  })}
                            </DropdownMenuItem>
                          ) : null}
                          {rows.length > 1 ? (
                            <DropdownMenuItem onSelect={() => setMoving(share)}>
                              <ArrowRightLeft
                                aria-hidden
                                className="rtl:-scale-x-100"
                              />
                              {t("sheet.move")}
                            </DropdownMenuItem>
                          ) : null}
                          <DropdownMenuItem
                            variant="destructive"
                            onSelect={() =>
                              share.status === "not_ready"
                                ? quick(removeShare(item.allocations, userId))
                                : setRemoving(share)
                            }
                          >
                            <UserMinus aria-hidden />
                            {t("sheet.remove")}
                          </DropdownMenuItem>
                        </DropdownMenuContent>
                      </DropdownMenu>
                    ) : savedRemaining > 0 ? (
                      <Button
                        type="button"
                        variant="ghost"
                        size="icon"
                        disabled={disabled || dirty}
                        aria-label={
                          userId === myUserId
                            ? t("sheet.bringRest", { count: savedRemaining })
                            : t("sheet.assignRest", {
                                count: savedRemaining,
                                name: plain,
                              })
                        }
                        onClick={() =>
                          quick(
                            bringTheRest(required, item.allocations, userId),
                          )
                        }
                      >
                        <UserPlus aria-hidden />
                      </Button>
                    ) : (
                      <span aria-hidden className="size-11" />
                    )}
                  </span>
                </div>
                {share && !touched ? (
                  <StatusButton
                    share={share}
                    itemName={item.name}
                    holder={plain}
                    disabled={disabled}
                    onCycle={(status) =>
                      setStatus.mutate({ allocation: share, status })
                    }
                  />
                ) : null}
                {movedMeanwhile ? (
                  <p className="text-sm text-warning">
                    {t("sheet.changedTo", { count: saved[userId] ?? 0 })}
                  </p>
                ) : null}
              </li>
            );
          })}
        </ul>
      </fieldset>

      {resets.length > 0 ? (
        <div
          role="status"
          className="flex flex-col gap-1 rounded-xl border border-warning/25 bg-warning-tint p-3 text-sm text-warning"
        >
          {resets.map((share) => (
            <p key={share.userId} className="flex items-start gap-2">
              <TriangleAlert aria-hidden className="mt-0.5 size-4 shrink-0" />
              <span>
                {share.userId === myUserId
                  ? t.rich("sheet.resetWarningMine", {
                      ...richTags,
                      item: item.name,
                      count: share.quantity,
                      status: t(`status.${share.status}`),
                    })
                  : t.rich("sheet.resetWarning", {
                      ...richTags,
                      name: nameOf(share.userId),
                      item: item.name,
                      count: share.quantity,
                      status: t(`status.${share.status}`),
                    })}
              </span>
            </p>
          ))}
        </div>
      ) : null}

      {errorKey ? (
        <FormAlert variant="error">{t(`errors.${errorKey}`)}</FormAlert>
      ) : null}

      <div className="flex justify-start">{deleteAction}</div>

      <DialogFooter className={cn(STICKY_FOOTER, "gap-2 sm:justify-end")}>
        {dirty ? (
          <Button
            type="button"
            variant="outline"
            disabled={pending}
            onClick={() => {
              setDraft(base);
              setErrorKey(undefined);
            }}
          >
            {t("sheet.discard")}
          </Button>
        ) : null}
        <Button type="submit" disabled={!dirty || disabled}>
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

      {moving ? (
        <MoveDialog
          share={moving}
          itemName={item.name}
          holder={nameOf(moving.userId)}
          targets={rows
            .filter((row) => row.userId !== moving.userId && row.person)
            .map((row) => ({
              userId: row.userId,
              name:
                row.userId === myUserId
                  ? t("sheet.you", { name: row.person!.displayName })
                  : row.person!.displayName,
            }))}
          onClose={() => setMoving(null)}
          onMove={async (toUserId, quantity) => {
            const ok = await run(() =>
              transferAllocation(tripId, item.id, {
                fromUserId: moving.userId,
                toUserId,
                quantity,
              }),
            );
            if (ok) {
              toast.success(t("toast.moved"));
              setMoving(null);
            }
            return ok;
          }}
        />
      ) : null}

      <ConfirmActionDialog
        open={removing !== null}
        onOpenChange={(open) => {
          if (!open) setRemoving(null);
        }}
        destructive
        title={t.rich("removeDialog.title", {
          ...richTags,
          name: removing ? nameOf(removing.userId) : "",
        })}
        description={t.rich("removeDialog.body", {
          ...richTags,
          count: removing?.quantity ?? 0,
          item: item.name,
          status: removing ? t(`status.${removing.status}`) : "",
        })}
        confirmLabel={t("removeDialog.confirm")}
        pendingLabel={t("removeDialog.pending")}
        cancelLabel={t("removeDialog.cancel")}
        errorMessage={(key) => t(`errors.${key as EquipmentErrorKey}`)}
        action={async () => {
          const change = removing
            ? removeShare(item.allocations, removing.userId)
            : null;
          if (!change) return { ok: true };
          const result = await setAllocation(tripId, item.id, change);
          if (!result.ok) return result;
          await refresh();
          return { ok: true };
        }}
        onDone={() => {
          setRemoving(null);
          toast.success(t("toast.assigned"));
        }}
      />
    </form>
  );
}

/** A share's preparation status; tapping moves it on (Not ready → Ready → Packed). */
function StatusButton({
  share,
  itemName,
  holder,
  disabled,
  onCycle,
}: {
  share: Allocation;
  itemName: string;
  holder: string;
  disabled: boolean;
  onCycle: (status: AllocationStatus) => void;
}) {
  const t = useTranslations("equipment");
  const next = nextStatus(share.status);
  return (
    <div className="flex items-center gap-2 ps-10">
      <button
        type="button"
        disabled={disabled}
        onClick={() => onCycle(next)}
        aria-label={t("sheet.statusButton", {
          name: holder,
          item: itemName,
          status: t(`status.${share.status}`),
          next: t(`status.${next}`),
        })}
        className="inline-flex min-h-11 items-center gap-2 rounded-full focus-ring disabled:opacity-50"
      >
        <StatusPill tone={STATUS_TONES[share.status]}>
          {t(`status.${share.status}`)}
        </StatusPill>
        <span className="text-sm text-muted-foreground">
          {t("sheet.statusNext", { next: t(`status.${next}`) })}
        </span>
      </button>
    </div>
  );
}

function MoveDialog({
  share,
  itemName,
  holder,
  targets,
  onClose,
  onMove,
}: {
  share: Allocation;
  itemName: string;
  holder: string;
  targets: { userId: string; name: string }[];
  onClose: () => void;
  onMove: (toUserId: string, quantity: number) => Promise<boolean>;
}) {
  const t = useTranslations("equipment");
  const [to, setTo] = useState(targets[0]?.userId ?? "");
  const [quantity, setQuantity] = useState(1);
  const [pending, setPending] = useState(false);
  return (
    <Dialog
      open
      onOpenChange={(open) => {
        if (!open && !pending) onClose();
      }}
    >
      <DialogContent>
        <form
          noValidate
          className="flex flex-col gap-4"
          onSubmit={async (event) => {
            event.preventDefault();
            if (!to || pending) return;
            setPending(true);
            const ok = await onMove(to, quantity);
            if (!ok) setPending(false);
          }}
        >
          <DialogHeader>
            <DialogTitle>
              {t.rich("move.title", {
                ...richTags,
                name: holder,
                item: itemName,
              })}
            </DialogTitle>
            <DialogDescription>{t("move.description")}</DialogDescription>
          </DialogHeader>
          <SelectField
            label={t("move.to")}
            value={to}
            onChange={(event) => setTo(event.target.value)}
          >
            {targets.map((target) => (
              <option key={target.userId} value={target.userId}>
                {target.name}
              </option>
            ))}
          </SelectField>
          <FieldShell label={t("move.quantity")}>
            {(control) => (
              <QuantityStepper
                id={control.id}
                aria-describedby={control["aria-describedby"]}
                value={quantity}
                min={1}
                max={share.quantity}
                onChange={setQuantity}
                label={t("move.quantity")}
                decreaseLabel={t("quickAdd.decrease")}
                increaseLabel={t("quickAdd.increase")}
              />
            )}
          </FieldShell>
          <DialogFooter className="flex-col-reverse gap-2 sm:flex-row sm:justify-end">
            <Button
              type="button"
              variant="outline"
              onClick={onClose}
              disabled={pending}
            >
              {t("move.cancel")}
            </Button>
            <Button type="submit" disabled={pending || !to}>
              {pending ? (
                <>
                  <LoaderCircle aria-hidden className="animate-spin" />
                  {t("move.pending")}
                </>
              ) : (
                t("move.confirm")
              )}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

/** The details form as the inputs hold them ("" = none; "custom" = a custom label). */
interface DetailValues extends Record<string, unknown> {
  name: string;
  category: string;
  customLabel: string;
  quantity: number;
  notes: string;
}

function valuesOf(item: GroupItem): DetailValues {
  return {
    name: item.name,
    category:
      item.category?.kind === "builtin"
        ? item.category.key
        : item.category?.kind === "custom"
          ? "custom"
          : "",
    customLabel: item.category?.kind === "custom" ? item.category.label : "",
    quantity: item.quantityRequired,
    notes: item.notes ?? "",
  };
}

const categoryOf = (values: DetailValues): ItemCategory =>
  values.category === ""
    ? null
    : values.category === "custom"
      ? { kind: "custom", label: values.customLabel }
      : {
          kind: "builtin",
          key: values.category as (typeof EQUIPMENT_CATEGORIES)[number],
        };

function DetailsEditor({
  tripId,
  item,
  deleted,
  onBusy,
  onDone,
}: {
  tripId: string;
  item: GroupItem;
  deleted: boolean;
  onBusy: (busy: boolean) => void;
  onDone: () => void;
}) {
  const t = useTranslations("equipment");
  const updateCached = useUpdateCachedItem(tripId);
  const [base, setBase] = useState(() => valuesOf(item));
  const [draft, setDraft] = useState(() => valuesOf(item));
  const [seenVersion, setSeenVersion] = useState(item.version);
  const [fieldErrors, setFieldErrors] = useState<
    Partial<Record<ItemField, EquipmentValidationKey>>
  >({});
  const [errorKey, setErrorKey] = useState<EquipmentErrorKey>();
  const [pending, setPending] = useState(false);

  // A newer saved version: untouched fields follow it (D49). A touched required
  // quantity keeps the value the user saw, so its save stays compare-and-set.
  if (item.version !== seenVersion) {
    const latest = valuesOf(item);
    const next = { ...base };
    const nextDraft = { ...draft };
    for (const key of Object.keys(latest) as (keyof DetailValues)[]) {
      const touched = !Object.is(draft[key], base[key]);
      if (!touched) nextDraft[key] = latest[key] as never;
      if (!touched || key !== "quantity") next[key] = latest[key] as never;
    }
    setSeenVersion(item.version);
    setBase(next);
    setDraft(nextDraft);
  }

  const assigned = itemProgress(item).assigned;
  const set = <K extends keyof DetailValues>(
    key: K,
    value: DetailValues[K],
  ) => {
    setDraft((current) => ({ ...current, [key]: value }));
    const field: ItemField =
      key === "customLabel"
        ? "category"
        : key === "quantity"
          ? "quantityRequired"
          : (key as ItemField);
    setFieldErrors((current) => ({ ...current, [field]: undefined }));
  };
  const fieldError = (field: ItemField) =>
    fieldErrors[field] ? t(`validation.${fieldErrors[field]}`) : undefined;

  async function save(event: React.FormEvent) {
    event.preventDefault();
    if (pending || deleted) return;
    const patch: ItemPatchInput = {};
    if (draft.name !== base.name) patch.name = draft.name;
    if (
      draft.category !== base.category ||
      (draft.category === "custom" && draft.customLabel !== base.customLabel)
    ) {
      patch.category = categoryOf(draft);
    }
    if (draft.notes !== base.notes) patch.notes = draft.notes;
    if (draft.quantity !== base.quantity) {
      patch.quantityRequired = {
        value: draft.quantity,
        expected: base.quantity,
      };
    }
    if (Object.keys(patch).length === 0) {
      onDone();
      return;
    }
    if (patch.name !== undefined && draft.name.trim() === "") {
      setFieldErrors({ name: "nameRequired" });
      return;
    }
    setPending(true);
    onBusy(true);
    setErrorKey(undefined);
    try {
      const result = await updateItem(tripId, item.id, patch);
      if (result.ok) {
        updateCached(item.id, result.item);
        toast.success(t("toast.saved"));
        onDone();
        return;
      }
      setFieldErrors(result.fieldErrors ?? {});
      if (!result.fieldErrors) setErrorKey(result.errorKey);
      if (result.errorKey === "quantityChanged") {
        // Show the new value; the user's own number stays in the field.
        setBase((current) => ({ ...current, quantity: item.quantityRequired }));
      }
    } catch {
      setErrorKey("unexpected");
    } finally {
      setPending(false);
      onBusy(false);
    }
  }

  return (
    <form onSubmit={save} noValidate className="flex flex-col gap-4">
      <FormField
        label={t("details.name")}
        value={draft.name}
        onChange={(event) => set("name", event.target.value)}
        dir="auto"
        maxLength={EQUIPMENT_LIMITS.name * 2}
        autoComplete="off"
        error={fieldError("name")}
      />
      <SelectField
        label={t("details.category")}
        value={draft.category}
        onChange={(event) => set("category", event.target.value)}
        error={draft.category === "custom" ? undefined : fieldError("category")}
      >
        <option value="">{t("categories.none")}</option>
        {EQUIPMENT_CATEGORIES.map((key) => (
          <option key={key} value={key}>
            {t(`categories.${key}`)}
          </option>
        ))}
        <option value="custom">{t("details.custom")}</option>
      </SelectField>
      {draft.category === "custom" ? (
        <FormField
          label={t("details.customLabel")}
          value={draft.customLabel}
          onChange={(event) => set("customLabel", event.target.value)}
          dir="auto"
          maxLength={EQUIPMENT_LIMITS.customCategory * 2}
          autoComplete="off"
          error={fieldError("category")}
        />
      ) : null}
      <FieldShell
        label={t("details.quantity")}
        hint={
          fieldError("quantityRequired")
            ? undefined
            : t("details.quantityHint", { assigned })
        }
        error={fieldError("quantityRequired")}
      >
        {(control) => (
          <QuantityStepper
            id={control.id}
            aria-describedby={control["aria-describedby"]}
            value={draft.quantity}
            min={Math.max(1, assigned)}
            max={EQUIPMENT_LIMITS.quantity}
            onChange={(value) => set("quantity", value)}
            label={t("details.quantity")}
            decreaseLabel={t("quickAdd.decrease")}
            increaseLabel={t("quickAdd.increase")}
          />
        )}
      </FieldShell>
      <TextareaField
        label={t("details.notes")}
        hint={t("details.notesHint")}
        value={draft.notes}
        onChange={(event) => set("notes", event.target.value)}
        dir="auto"
        rows={3}
        maxLength={EQUIPMENT_LIMITS.notes * 2}
        error={fieldError("notes")}
      />
      {errorKey ? (
        <FormAlert variant="error">
          {errorKey === "quantityChanged"
            ? t("errors.quantityChanged")
            : t(`errors.${errorKey}`)}
        </FormAlert>
      ) : null}
      <DialogFooter className={cn(STICKY_FOOTER, "gap-2 sm:justify-end")}>
        <Button
          type="button"
          variant="outline"
          onClick={onDone}
          disabled={pending}
        >
          {t("details.cancel")}
        </Button>
        <Button type="submit" disabled={pending || deleted}>
          {pending ? (
            <>
              <LoaderCircle aria-hidden className="animate-spin" />
              {t("details.saving")}
            </>
          ) : (
            t("details.save")
          )}
        </Button>
      </DialogFooter>
    </form>
  );
}
