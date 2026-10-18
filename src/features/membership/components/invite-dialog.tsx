"use client";

import { useQueryClient } from "@tanstack/react-query";
import { Check, Copy, LoaderCircle, Share2, UserPlus } from "lucide-react";
import { useTranslations } from "next-intl";
import { useId, useState, useTransition } from "react";
import { toast } from "sonner";

import { FormAlert } from "@/components/forms/form-alert";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";

import { createInvite } from "../actions";
import type { MembershipErrorKey } from "../errors";
import { tripKeys } from "../participants";

/**
 * Owner: create a link and share or copy it. The link exists only in this dialog's
 * state while it is open (only its hash is stored); closing the dialog forgets it.
 */
export function InviteDialog({
  tripId,
  trigger,
}: {
  tripId: string;
  trigger?: React.ReactNode;
}) {
  const t = useTranslations("participants.invite");
  const tErrors = useTranslations("membership.errors");
  const queryClient = useQueryClient();
  const inputId = useId();
  const [open, setOpen] = useState(false);
  const [url, setUrl] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);
  const [errorKey, setErrorKey] = useState<MembershipErrorKey>();
  const [isPending, startTransition] = useTransition();
  const canShare = typeof navigator !== "undefined" && "share" in navigator;

  function reset() {
    setUrl(null);
    setCopied(false);
    setErrorKey(undefined);
  }

  function create() {
    setErrorKey(undefined);
    startTransition(async () => {
      try {
        const result = await createInvite(tripId);
        if (result.ok) {
          setUrl(result.url);
          void queryClient.invalidateQueries({
            queryKey: tripKeys.invites(tripId),
          });
        } else {
          setErrorKey(result.errorKey);
        }
      } catch {
        setErrorKey("unexpected");
      }
    });
  }

  async function copy() {
    if (!url) return;
    try {
      await navigator.clipboard.writeText(url);
      setCopied(true);
      toast.success(t("copied"));
    } catch {
      toast.error(t("copyFailed"));
    }
  }

  async function share() {
    if (!url) return;
    try {
      await navigator.share({
        title: t("shareTitle"),
        text: t("shareText"),
        url,
      });
    } catch {
      // Cancelled by the user, or unavailable: copying still works.
    }
  }

  return (
    <Dialog
      open={open}
      onOpenChange={(next) => {
        if (isPending) return;
        setOpen(next);
        if (!next) reset();
      }}
    >
      <DialogTrigger asChild>
        {trigger ?? (
          <Button type="button">
            <UserPlus aria-hidden />
            {t("open")}
          </Button>
        )}
      </DialogTrigger>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>{t("title")}</DialogTitle>
          <DialogDescription>{t("body")}</DialogDescription>
        </DialogHeader>

        {url ? (
          <div className="flex flex-col gap-3">
            <div className="flex flex-col gap-1.5">
              <Label htmlFor={inputId}>{t("linkLabel")}</Label>
              <Input
                id={inputId}
                value={url}
                readOnly
                dir="ltr"
                className="font-mono text-sm"
                onFocus={(event) => event.currentTarget.select()}
              />
            </div>
            <div className="flex flex-col gap-2 sm:flex-row">
              <Button type="button" onClick={copy} className="sm:flex-1">
                {copied ? <Check aria-hidden /> : <Copy aria-hidden />}
                {copied ? t("copied") : t("copy")}
              </Button>
              {canShare ? (
                <Button
                  type="button"
                  variant="outline"
                  onClick={share}
                  className="sm:flex-1"
                >
                  <Share2 aria-hidden />
                  {t("share")}
                </Button>
              ) : null}
            </div>
            <FormAlert variant="warning">{t("onceOnly")}</FormAlert>
          </div>
        ) : (
          <div className="flex flex-col gap-3">
            {errorKey ? (
              <FormAlert variant="error">{tErrors(errorKey)}</FormAlert>
            ) : null}
            <Button type="button" onClick={create} disabled={isPending}>
              {isPending ? (
                <>
                  <LoaderCircle aria-hidden className="animate-spin" />
                  {t("creating")}
                </>
              ) : (
                t("create")
              )}
            </Button>
          </div>
        )}

        <DialogFooter>
          <DialogClose asChild>
            <Button type="button" variant="outline" disabled={isPending}>
              {t("done")}
            </Button>
          </DialogClose>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
