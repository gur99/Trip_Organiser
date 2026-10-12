"use client";

import { useLocale, useTranslations } from "next-intl";
import { useActionState } from "react";

import { FormAlert } from "@/components/forms/form-alert";
import { FormField } from "@/components/forms/form-field";
import { LanguageSwitcher } from "@/components/i18n/language-switcher";
import { Button } from "@/components/ui/button";

import { completeOnboarding, type ProfileFormState } from "../actions";

export function OnboardingForm({ displayName }: { displayName: string }) {
  const t = useTranslations("onboarding");
  const tSettings = useTranslations("settings");
  const tAuth = useTranslations("auth");
  const locale = useLocale();
  const [state, formAction, isPending] = useActionState(completeOnboarding, {
    status: "idle",
    displayName,
  } satisfies ProfileFormState);

  return (
    <div className="flex flex-col gap-5">
      <div className="flex flex-col gap-2">
        <span id="onboarding-language" className="text-sm font-medium">
          {t("languageLabel")}
        </span>
        {/* Applies immediately, so the rest of this screen is shown in the chosen language. */}
        <LanguageSwitcher className="self-start" />
        <p className="text-sm text-muted-foreground">{t("languageHint")}</p>
      </div>

      <form action={formAction} className="flex flex-col gap-4" noValidate>
        <input type="hidden" name="locale" value={locale} />
        <FormField
          label={tSettings("displayNameLabel")}
          name="displayName"
          autoComplete="nickname"
          dir="auto"
          maxLength={80}
          required
          defaultValue={state.displayName}
          hint={tSettings("displayNameHint")}
          error={
            state.fieldErrors?.displayName &&
            tAuth(`validation.${state.fieldErrors.displayName}`)
          }
        />
        {state.errorKey ? (
          <FormAlert variant="error">{tAuth("errors.unexpected")}</FormAlert>
        ) : null}
        <Button type="submit" size="lg" className="h-11" disabled={isPending}>
          {isPending ? t("submitting") : t("submit")}
        </Button>
      </form>
    </div>
  );
}
