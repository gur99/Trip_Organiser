"use client";

import Link from "next/link";
import { useTranslations } from "next-intl";
import { useActionState } from "react";

import { FormAlert } from "@/components/forms/form-alert";
import { Button } from "@/components/ui/button";

import { type AuthFormState, verifyEmailLink } from "../actions";

const initialState: AuthFormState = { status: "idle" };

export function ConfirmLinkForm({
  tokenHash,
  type,
  next,
}: {
  tokenHash: string;
  type: string;
  next: string;
}) {
  const t = useTranslations("auth");
  const [state, formAction, isPending] = useActionState(
    verifyEmailLink,
    initialState,
  );

  return (
    <div className="flex flex-col gap-4">
      {state.errorKey ? (
        <FormAlert variant="error">
          {t(`errors.${state.errorKey}`)}{" "}
          <Link
            href={type === "recovery" ? "/forgot-password" : "/sign-in"}
            className="font-medium underline"
          >
            {type === "recovery"
              ? t("reset.requestNew")
              : t("forgot.backToSignIn")}
          </Link>
        </FormAlert>
      ) : null}
      <form action={formAction}>
        <input type="hidden" name="token_hash" value={tokenHash} />
        <input type="hidden" name="type" value={type} />
        <input type="hidden" name="next" value={next} />
        <Button
          type="submit"
          size="lg"
          className="h-11 w-full"
          disabled={isPending}
        >
          {isPending ? t("confirm.submitting") : t("confirm.submit")}
        </Button>
      </form>
    </div>
  );
}
