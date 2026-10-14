import { MapPinOff } from "lucide-react";
import Link from "next/link";
import { useTranslations } from "next-intl";

import { buttonVariants } from "@/components/ui/button";
import { cn } from "@/lib/utils";

/**
 * Shown for any trip the user can't open: missing, deleted, or not theirs. The text
 * is identical in every case, so it never reveals whether a trip exists.
 */
export default function TripNotFound() {
  const t = useTranslations("trip.notFound");
  return (
    <section
      aria-labelledby="trip-not-found"
      className="mx-auto flex w-full max-w-3xl flex-col items-center gap-3 rounded-2xl border border-dashed px-6 py-12 text-center"
    >
      <MapPinOff aria-hidden className="size-10 text-primary" />
      <h1 id="trip-not-found" className="text-xl font-semibold">
        {t("title")}
      </h1>
      <p className="max-w-sm text-muted-foreground">{t("body")}</p>
      <Link href="/" className={cn(buttonVariants(), "mt-2")}>
        {t("back")}
      </Link>
    </section>
  );
}
