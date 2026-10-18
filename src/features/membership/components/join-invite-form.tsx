"use client";

import { LoaderCircle } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useTranslations } from "next-intl";
import { useState, useTransition } from "react";
import { toast } from "sonner";

import { FormAlert } from "@/components/forms/form-alert";
import { Button } from "@/components/ui/button";

import { dismissInvite, joinTrip, type JoinState } from "../actions";

/**
 * "Join trip" / "Not now" for a signed-in visitor. Joining is an explicit POST
 * (never a page load), and the token never reaches this component: the server
 * reads it from the httpOnly cookie.
 */
export function JoinInviteForm() {
  const t = useTranslations("invite");
  const router = useRouter();
  const [status, setStatus] = useState<JoinState["status"]>("idle");
  const [isPending, startTransition] = useTransition();

  function join() {
    startTransition(async () => {
      let result: JoinState;
      try {
        result = await joinTrip();
      } catch {
        setStatus("error");
        return;
      }
      if (result.status === "joined" && result.tripId) {
        toast.success(t("joined"));
        router.replace(`/trips/${result.tripId}`);
        return;
      }
      setStatus(result.status);
    });
  }

  if (status === "invalid") {
    return (
      <div className="flex flex-col gap-4">
        <FormAlert variant="error">
          <span>
            <strong className="font-semibold">{t("invalid.title")}</strong>{" "}
            {t("invalid.body")}
          </span>
        </FormAlert>
        <Button asChild className="w-full">
          <Link href="/">{t("invalid.home")}</Link>
        </Button>
      </div>
    );
  }

  return (
    <div className="flex flex-col gap-4">
      {status === "rateLimited" ? (
        <FormAlert variant="error">{t("rateLimited")}</FormAlert>
      ) : null}
      {status === "error" ? (
        <FormAlert variant="error">{t("failed")}</FormAlert>
      ) : null}
      <Button
        type="button"
        className="w-full"
        onClick={join}
        disabled={isPending}
        aria-disabled={isPending}
      >
        {isPending ? (
          <>
            <LoaderCircle aria-hidden className="animate-spin" />
            {t("join.submitting")}
          </>
        ) : (
          t("join.submit")
        )}
      </Button>
      <form action={dismissInvite}>
        <Button
          type="submit"
          variant="outline"
          className="w-full"
          disabled={isPending}
        >
          {t("join.notNow")}
        </Button>
      </form>
    </div>
  );
}
