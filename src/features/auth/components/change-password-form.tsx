"use client";

import { useTranslations } from "next-intl";
import { useActionState } from "react";

import { FormAlert } from "@/components/forms/form-alert";
import { PasswordField } from "@/components/forms/password-field";
import { Button } from "@/components/ui/button";

import { type AuthFormState, changePassword } from "../actions";

const initialState: AuthFormState = { status: "idle" };

/** On success the user is signed out everywhere and sent to the sign-in page. */
export function ChangePasswordForm() {
  const t = useTranslations("auth");
  const tSettings = useTranslations("settings");
  const [state, formAction, isPending] = useActionState(
    changePassword,
    initialState,
  );
  const fieldError = (name: string) =>
    state.fieldErrors?.[name] && t(`validation.${state.fieldErrors[name]}`);

  return (
    <form action={formAction} className="flex flex-col gap-4" noValidate>
      <p className="text-sm text-muted-foreground">
        {tSettings("passwordHint")}
      </p>
      {state.errorKey ? (
        <FormAlert variant="error">{t(`errors.${state.errorKey}`)}</FormAlert>
      ) : null}
      <PasswordField
        label={t("currentPasswordLabel")}
        name="currentPassword"
        autoComplete="current-password"
        required
        error={fieldError("currentPassword")}
      />
      <PasswordField
        label={t("newPasswordLabel")}
        name="password"
        autoComplete="new-password"
        required
        minLength={8}
        hint={t("passwordHint")}
        error={fieldError("password")}
      />
      <PasswordField
        label={t("confirmPasswordLabel")}
        name="confirmPassword"
        autoComplete="new-password"
        required
        error={fieldError("confirmPassword")}
      />
      <Button
        type="submit"
        variant="outline"
        className="self-start"
        disabled={isPending}
      >
        {isPending
          ? tSettings("changingPassword")
          : tSettings("changePassword")}
      </Button>
    </form>
  );
}
