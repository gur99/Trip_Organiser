"use client";

import { useTranslations } from "next-intl";
import { useActionState } from "react";

import { FormAlert } from "@/components/forms/form-alert";
import { PasswordField } from "@/components/forms/password-field";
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
        <PasswordField
          label={t("newPasswordLabel")}
          name="password"
          autoComplete="new-password"
          required
          minLength={8}
          hint={t("passwordHint")}
          error={
            state.fieldErrors?.password &&
            t(`validation.${state.fieldErrors.password}`)
          }
        />
        <PasswordField
          label={t("confirmPasswordLabel")}
          name="confirmPassword"
          autoComplete="new-password"
          required
          error={
            state.fieldErrors?.confirmPassword &&
            t(`validation.${state.fieldErrors.confirmPassword}`)
          }
        />
        <Button type="submit" disabled={isPending}>
          {isPending ? t("reset.submitting") : t("reset.submit")}
        </Button>
      </form>
    </div>
  );
}
