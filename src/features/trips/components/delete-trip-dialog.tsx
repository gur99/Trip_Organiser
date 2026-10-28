"use client";

import { Trash2 } from "lucide-react";
import { useRouter } from "next/navigation";
import { useTranslations } from "next-intl";
import { useState, useTransition } from "react";
import { toast } from "sonner";

import { FormAlert } from "@/components/forms/form-alert";
import { FormField } from "@/components/forms/form-field";
import { richTags } from "@/components/i18n/rich-text";
import {
  AlertDialog,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
  AlertDialogTrigger,
} from "@/components/ui/alert-dialog";
import { Button } from "@/components/ui/button";

import { deleteTrip } from "../actions";
import type { TripErrorKey } from "../errors";
import { normalizeText } from "../schemas";

/**
 * Permanent deletion (D10): a prominent warning, the trip name typed exactly
 * (case-sensitive, surrounding spaces ignored), then deletion with the Owner's own
 * session. The server and the database check the name again. Safe to retry.
 */
export function DeleteTripDialog({
  tripId,
  tripName,
  otherParticipants,
  groupItems,
  ownPersonalItems,
  triggerLabel,
}: {
  tripId: string;
  tripName: string;
  /** Participants other than the Owner. Never includes anyone's private items. */
  otherParticipants: number;
  /** The trip's shared group items. */
  groupItems: number;
  /**
   * The Owner's own checklist size. Other participants' private lists are deleted
   * too and are mentioned, but never counted (D16, D54).
   */
  ownPersonalItems: number;
  triggerLabel: string;
}) {
  const t = useTranslations("trip.delete");
  const tTrips = useTranslations("trips");
  const tHome = useTranslations("home");
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [typed, setTyped] = useState("");
  const [errorKey, setErrorKey] = useState<TripErrorKey | null>(null);
  const [isPending, startTransition] = useTransition();
  const matches = normalizeText(typed) === tripName;

  function confirm() {
    setErrorKey(null);
    startTransition(async () => {
      let outcome: Awaited<ReturnType<typeof deleteTrip>>;
      try {
        outcome = await deleteTrip(tripId, typed);
      } catch {
        // For example the response was lost; retrying is safe.
        setErrorKey("deleteFailed");
        return;
      }
      switch (outcome.status) {
        case "deleted":
          toast.success(tHome("deleted"));
          router.replace("/");
          return;
        case "notFound":
          toast(tHome("unavailable"));
          router.replace("/");
          return;
        case "nameMismatch":
          setErrorKey("nameMismatch");
          return;
        case "notOwner":
          setErrorKey("notOwner");
          return;
        case "failed":
          setErrorKey("deleteFailed");
          // Show that a deletion is pending (it blocks new covers until retried).
          router.refresh();
      }
    });
  }

  return (
    <AlertDialog
      open={open}
      onOpenChange={(next) => {
        if (isPending) return;
        setOpen(next);
        if (!next) {
          setTyped("");
          setErrorKey(null);
        }
      }}
    >
      <AlertDialogTrigger asChild>
        <Button variant="destructive" className="self-start">
          <Trash2 aria-hidden />
          {triggerLabel}
        </Button>
      </AlertDialogTrigger>
      <AlertDialogContent>
        <AlertDialogHeader className="place-items-start text-start">
          <AlertDialogTitle className="text-destructive">
            {t.rich("title", { ...richTags, name: tripName })}
          </AlertDialogTitle>
          <AlertDialogDescription className="text-start text-foreground">
            {t("body")}
          </AlertDialogDescription>
        </AlertDialogHeader>

        <div className="flex flex-col gap-4 text-sm">
          <div className="rounded-xl border border-destructive/25 bg-destructive-tint p-3">
            <p className="font-semibold">{t("lostTitle")}</p>
            <ul className="mt-1 list-disc ps-5">
              <li>{t("lostDetails")}</li>
              <li>{t("lostShared", { groupItems })}</li>
              <li>{t("lostMyChecklist", { count: ownPersonalItems })}</li>
              <li>{t("lostChecklists")}</li>
            </ul>
            <p className="mt-2 font-semibold">
              {t("participants", { count: otherParticipants })}
            </p>
          </div>

          <FormField
            label={t("confirmLabel")}
            hint={t.rich("confirmHint", { ...richTags, name: tripName })}
            value={typed}
            onChange={(event) => setTyped(event.target.value)}
            dir="auto"
            autoComplete="off"
            autoCapitalize="none"
            autoCorrect="off"
            spellCheck={false}
            disabled={isPending}
          />

          {errorKey ? (
            <FormAlert variant="error">
              {tTrips(`errors.${errorKey}`)}
            </FormAlert>
          ) : null}
        </div>

        <AlertDialogFooter>
          <AlertDialogCancel disabled={isPending}>
            {t("cancel")}
          </AlertDialogCancel>
          <Button
            type="button"
            variant="destructive"
            disabled={!matches || isPending}
            onClick={confirm}
          >
            {isPending ? t("deleting") : t("confirm")}
          </Button>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
}
