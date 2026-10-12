"use client";

import { useTranslations } from "next-intl";
import { useActionState } from "react";

import { FormAlert } from "@/components/forms/form-alert";
import { FormField } from "@/components/forms/form-field";
import { Button } from "@/components/ui/button";

import { type ProfileFormState, updateDisplayName } from "../actions";

export function DisplayNameForm({ displayName }: { displayName: string }) {
  const t = useTranslations("settings");
  const tAuth = useTranslations("auth");
  const [state, formAction, isPending] = useActionState(updateDisplayName, {
    status: "idle",
    displayName,
  } satisfies ProfileFormState);

  return (
    <form action={formAction} className="flex flex-col gap-3" noValidate>
      <FormField
        label={t("displayNameLabel")}
        name="displayName"
        autoComplete="nickname"
        dir="auto"
        maxLength={80}
        required
        defaultValue={state.displayName}
        hint={t("displayNameHint")}
        error={
          state.fieldErrors?.displayName &&
          tAuth(`validation.${state.fieldErrors.displayName}`)
        }
      />
      <div className="flex items-center gap-3">
        <Button type="submit" disabled={isPending}>
          {isPending ? t("saving") : t("save")}
        </Button>
        {state.status === "success" && !isPending ? (
          <span role="status" className="text-sm text-muted-foreground">
            {t("saved")}
          </span>
        ) : null}
      </div>
      {state.errorKey ? (
        <FormAlert variant="error">{tAuth("errors.unexpected")}</FormAlert>
      ) : null}
    </form>
  );
}
