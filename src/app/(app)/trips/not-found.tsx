import { MapPinOff } from "lucide-react";
import Link from "next/link";
import { useTranslations } from "next-intl";

import { buttonVariants } from "@/components/ui/button";
import { EmptyState } from "@/components/ui/empty-state";

/**
 * Shown for any trip the user can't open: missing, deleted, or not theirs. The text
 * is identical in every case, so it never reveals whether a trip exists.
 */
export default function TripNotFound() {
  const t = useTranslations("trip.notFound");
  return (
    <section
      aria-labelledby="trip-not-found"
      className="mx-auto w-full max-w-2xl"
    >
      <EmptyState
        icon={MapPinOff}
        title={t("title")}
        titleId="trip-not-found"
        headingLevel={1}
        action={
          <Link href="/" className={buttonVariants()}>
            {t("back")}
          </Link>
        }
      >
        {t("body")}
      </EmptyState>
    </section>
  );
}
