"use client";

import { Mail } from "lucide-react";
import Link from "next/link";
import { useTranslations } from "next-intl";
import { useActionState } from "react";

import { FormAlert } from "@/components/forms/form-alert";
import { FormField } from "@/components/forms/form-field";
import { PasswordField } from "@/components/forms/password-field";
import { Button } from "@/components/ui/button";

import { type AuthFormState, resendConfirmation, signIn } from "../actions";

const initialState: AuthFormState = { status: "idle" };

export function SignInForm({ next }: { next?: string }) {
  const t = useTranslations("auth");
  const [state, formAction, isPending] = useActionState(signIn, initialState);
  const [resendState, resendAction, isResending] = useActionState(
    resendConfirmation,
    initialState,
  );

  return (
    <div className="flex flex-col gap-4">
      {state.errorKey ? (
        <FormAlert variant="error">{t(`errors.${state.errorKey}`)}</FormAlert>
      ) : null}

      <form action={formAction} className="flex flex-col gap-4" noValidate>
        <input type="hidden" name="next" value={next ?? ""} />
        <FormField
          label={t("emailLabel")}
          icon={Mail}
          name="email"
          type="email"
          autoComplete="email"
          dir="ltr"
          required
          defaultValue={state.email}
          error={
            state.fieldErrors?.email &&
            t(`validation.${state.fieldErrors.email}`)
          }
        />
        <PasswordField
          label={t("passwordLabel")}
          name="password"
          autoComplete="current-password"
          required
          error={
            state.fieldErrors?.password &&
            t(`validation.${state.fieldErrors.password}`)
          }
        />
        <Link
          href="/forgot-password"
          className="self-start text-sm font-medium text-primary hover:underline"
        >
          {t("signIn.forgotPassword")}
        </Link>
        <Button type="submit" disabled={isPending}>
          {isPending ? t("signIn.submitting") : t("signIn.submit")}
        </Button>
      </form>

      {state.errorKey === "emailNotConfirmed" ? (
        <form action={resendAction} className="flex flex-col gap-2">
          <input type="hidden" name="email" value={state.email ?? ""} />
          <Button type="submit" variant="outline" disabled={isResending}>
            {t("unconfirmed.resend")}
          </Button>
          {resendState.status === "success" ? (
            <FormAlert variant="success">{t("unconfirmed.resent")}</FormAlert>
          ) : null}
          {resendState.errorKey ? (
            <FormAlert variant="error">
              {t(`errors.${resendState.errorKey}`)}
            </FormAlert>
          ) : null}
        </form>
      ) : null}
    </div>
  );
}
