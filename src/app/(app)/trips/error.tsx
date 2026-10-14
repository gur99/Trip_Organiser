"use client";

import { useTranslations } from "next-intl";

import { Button } from "@/components/ui/button";

/** Unexpected errors inside a trip. Never shows the raw error to the user. */
export default function TripError({ retry }: { retry: () => void }) {
  const t = useTranslations("trip.error");
  return (
    <section
      role="alert"
      className="flex flex-col items-center gap-3 rounded-2xl border px-6 py-12 text-center"
    >
      <h1 className="text-xl font-semibold">{t("title")}</h1>
      <p className="text-muted-foreground">{t("body")}</p>
      <Button className="h-11 px-4" onClick={() => retry()}>
        {t("retry")}
      </Button>
    </section>
  );
}
