"use client";

import { Mail, MailCheck } from "lucide-react";
import { useTranslations } from "next-intl";
import { useActionState } from "react";

import { FormAlert } from "@/components/forms/form-alert";
import { FormField } from "@/components/forms/form-field";
import { PasswordField } from "@/components/forms/password-field";
import { richTags } from "@/components/i18n/rich-text";
import { Button } from "@/components/ui/button";

import { type AuthFormState, signUp } from "../actions";

const initialState: AuthFormState = { status: "idle" };

export function SignUpForm() {
  const t = useTranslations("auth");
  const [state, formAction, isPending] = useActionState(signUp, initialState);

  if (state.status === "success") {
    return (
      <div
        role="status"
        className="flex flex-col items-center gap-3 py-4 text-center"
      >
        <span
          aria-hidden
          className="flex size-16 items-center justify-center rounded-full bg-primary-tint text-primary-strong"
        >
          <MailCheck className="size-8" strokeWidth={1.75} />
        </span>
        <h2 className="text-h2 font-semibold">{t("signUp.checkEmailTitle")}</h2>
        <p className="text-muted-foreground">
          {t.rich("signUp.checkEmailBody", {
            email: state.email ?? "",
            ...richTags,
          })}
        </p>
      </div>
    );
  }

  return (
    <div className="flex flex-col gap-4">
      {state.errorKey ? (
        <FormAlert variant="error">{t(`errors.${state.errorKey}`)}</FormAlert>
      ) : null}
      <form action={formAction} className="flex flex-col gap-4" noValidate>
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
          autoComplete="new-password"
          required
          minLength={8}
          hint={t("passwordHint")}
          error={
            state.fieldErrors?.password &&
            t(`validation.${state.fieldErrors.password}`)
          }
        />
        <Button type="submit" disabled={isPending}>
          {isPending ? t("signUp.submitting") : t("signUp.submit")}
        </Button>
      </form>
    </div>
  );
}
