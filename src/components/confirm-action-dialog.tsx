"use client";

import { LoaderCircle } from "lucide-react";
import { useState, useTransition } from "react";

import { FormAlert } from "@/components/forms/form-alert";
import {
  AlertDialog,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { Button } from "@/components/ui/button";

/** What a confirmed action reports; errorKey is turned into text by the caller. */
export type ConfirmResult = { ok: true } | { ok: false; errorKey: string };

/**
 * A confirmation for one action (removing a participant, deleting a task, …): an
 * accessible alert dialog (a bottom sheet on phones) that stays open while the
 * action runs and shows its error in place, so nothing happens by accident.
 */
export function ConfirmActionDialog({
  open,
  onOpenChange,
  title,
  description,
  extra,
  confirmLabel,
  pendingLabel,
  cancelLabel,
  errorMessage,
  destructive = false,
  action,
  onDone,
  returnFocus,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  title: React.ReactNode;
  description: React.ReactNode;
  extra?: React.ReactNode;
  confirmLabel: string;
  pendingLabel: string;
  destructive?: boolean;
  cancelLabel: string;
  /** The message for a failed action's errorKey ("unexpected" when it threw). */
  errorMessage: (errorKey: string) => string;
  action: () => Promise<ConfirmResult>;
  onDone: () => void;
  /**
   * Where focus goes when the dialog closes (dialogs opened from a menu have no
   * trigger to return to). Usually the button that opened it; when the action
   * removed that button, a nearby heading.
   */
  returnFocus?: () => HTMLElement | null;
}) {
  const [errorKey, setErrorKey] = useState<string>();
  const [isPending, startTransition] = useTransition();

  function confirm() {
    setErrorKey(undefined);
    startTransition(async () => {
      let result: ConfirmResult;
      try {
        result = await action();
      } catch {
        result = { ok: false, errorKey: "unexpected" };
      }
      if (result.ok) {
        onOpenChange(false);
        onDone();
      } else {
        setErrorKey(result.errorKey);
      }
    });
  }

  return (
    <AlertDialog
      open={open}
      onOpenChange={(next) => {
        if (isPending) return;
        if (!next) setErrorKey(undefined);
        onOpenChange(next);
      }}
    >
      <AlertDialogContent
        onCloseAutoFocus={(event) => {
          const target = returnFocus?.();
          if (!target) return;
          event.preventDefault();
          if (!target.matches("button, a, input, [tabindex]")) {
            target.setAttribute("tabindex", "-1");
          }
          target.focus();
        }}
      >
        <AlertDialogHeader>
          <AlertDialogTitle className={destructive ? "text-destructive" : ""}>
            {title}
          </AlertDialogTitle>
          <AlertDialogDescription className="text-start text-foreground">
            {description}
          </AlertDialogDescription>
        </AlertDialogHeader>
        {extra}
        {errorKey ? (
          <FormAlert variant="error">{errorMessage(errorKey)}</FormAlert>
        ) : null}
        <AlertDialogFooter>
          <AlertDialogCancel disabled={isPending}>
            {cancelLabel}
          </AlertDialogCancel>
          <Button
            type="button"
            variant={destructive ? "destructive" : "default"}
            disabled={isPending}
            onClick={confirm}
          >
            {isPending ? (
              <>
                <LoaderCircle aria-hidden className="animate-spin" />
                {pendingLabel}
              </>
            ) : (
              confirmLabel
            )}
          </Button>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
}
