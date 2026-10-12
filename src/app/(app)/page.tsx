import { ChevronRight, Tent } from "lucide-react";
import Link from "next/link";
import { useTranslations } from "next-intl";

export default function HomePage() {
  const t = useTranslations("home");

  return (
    <section aria-labelledby="home-title" className="flex flex-col gap-6">
      <h1 id="home-title" className="text-2xl font-semibold">
        {t("title")}
      </h1>

      <div className="flex flex-col items-center gap-3 rounded-2xl border border-dashed px-6 py-12 text-center">
        <Tent aria-hidden className="size-10 text-primary" />
        <h2 className="text-lg font-medium">{t("emptyTitle")}</h2>
        <p className="max-w-sm text-muted-foreground">{t("emptyBody")}</p>
        <Link
          href="/settings"
          className="inline-flex min-h-11 items-center gap-1 rounded-lg px-3 font-medium text-primary outline-none hover:underline focus-visible:ring-3 focus-visible:ring-ring/50"
        >
          {t("languageLink")}
          {/* Directional icons mirror in RTL; maps, photos and coordinates never do. */}
          <ChevronRight
            aria-hidden
            data-testid="directional-icon"
            className="size-4 rtl:-scale-x-100"
          />
        </Link>
      </div>
    </section>
  );
}
