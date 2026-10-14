import { ChevronLeft } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { getTranslations } from "next-intl/server";

import { TripForm } from "@/features/trips/components/trip-form";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("trips.new");
  return { title: t("title") };
}

export default async function NewTripPage() {
  const t = await getTranslations("trips.new");

  return (
    <div className="mx-auto flex w-full max-w-2xl flex-col gap-6">
      <div className="flex flex-col gap-2">
        <Link
          href="/"
          className="inline-flex min-h-11 items-center gap-1 self-start rounded-lg pe-2 text-sm font-medium text-muted-foreground focus-ring outline-none hover:text-foreground"
        >
          <ChevronLeft aria-hidden className="size-4 rtl:-scale-x-100" />
          {t("back")}
        </Link>
        <h1 className="text-h1 font-bold md:text-h1-lg">{t("title")}</h1>
        <p className="text-muted-foreground">{t("subtitle")}</p>
      </div>
      <TripForm mode="create" />
    </div>
  );
}
