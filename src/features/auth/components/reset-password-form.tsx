"use client";

import { useTranslations } from "next-intl";
import { useActionState } from "react";

import { FormAlert } from "@/components/forms/form-alert";
import { FormField } from "@/components/forms/form-field";
import { Button } from "@/components/ui/button";

import { type AuthFormState, updatePassword } from "../actions";

const initialState: AuthFormState = { status: "idle" };

export function ResetPasswordForm() {
  const t = useTranslations("auth");
  const [state, formAction, isPending] = useActionState(
    updatePassword,
    initialState,
  );

  return (
    <div className="flex flex-col gap-4">
      {state.errorKey ? (
        <FormAlert variant="error">{t(`errors.${state.errorKey}`)}</FormAlert>
      ) : null}
      <form action={formAction} className="flex flex-col gap-4" noValidate>
        <FormField
          label={t("newPasswordLabel")}
          name="password"
          type="password"
          autoComplete="new-password"
          dir="ltr"
          required
          minLength={8}
          hint={t("passwordHint")}
          error={
            state.fieldErrors?.password &&
            t(`validation.${state.fieldErrors.password}`)
          }
        />
        <FormField
          label={t("confirmPasswordLabel")}
          name="confirmPassword"
          type="password"
          autoComplete="new-password"
          dir="ltr"
          required
          error={
            state.fieldErrors?.confirmPassword &&
            t(`validation.${state.fieldErrors.confirmPassword}`)
          }
        />
        <Button type="submit" size="lg" className="h-11" disabled={isPending}>
          {isPending ? t("reset.submitting") : t("reset.submit")}
        </Button>
      </form>
    </div>
  );
}
