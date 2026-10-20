"use client";

import { useTranslations } from "next-intl";

import { ConfirmActionDialog as ConfirmDialog } from "@/components/confirm-action-dialog";

import type { MembershipResult } from "../actions";

/** The shared confirmation dialog with membership's labels and error messages. */
export function ConfirmActionDialog(
  props: Omit<
    React.ComponentProps<typeof ConfirmDialog>,
    "cancelLabel" | "errorMessage" | "action"
  > & { action: () => Promise<MembershipResult> },
) {
  const t = useTranslations("participants");
  const tErrors = useTranslations("membership.errors");
  return (
    <ConfirmDialog
      {...props}
      cancelLabel={t("cancel")}
      errorMessage={(key) =>
        tErrors(key as Extract<MembershipResult, { ok: false }>["errorKey"])
      }
    />
  );
}
