"use client";

import { CloudAlert } from "lucide-react";
import { useTranslations } from "next-intl";

import { Button } from "@/components/ui/button";
import { EmptyState } from "@/components/ui/empty-state";

/** Unexpected errors inside a trip. Never shows the raw error to the user. */
export default function TripError({ retry }: { retry: () => void }) {
  const t = useTranslations("trip.error");
  return (
    <section role="alert" className="mx-auto w-full max-w-2xl">
      <EmptyState
        icon={CloudAlert}
        title={t("title")}
        headingLevel={1}
        action={<Button onClick={() => retry()}>{t("retry")}</Button>}
      >
        {t("body")}
      </EmptyState>
    </section>
  );
}
