import type { LucideIcon } from "lucide-react";
import { useTranslations } from "next-intl";

/** Placeholder for workspace sections that later milestones build. */
export function SectionPlaceholder({
  icon: Icon,
  title,
  body,
}: {
  icon: LucideIcon;
  title: string;
  body: string;
}) {
  const t = useTranslations("trip.placeholder");
  return (
    <section
      aria-labelledby="section-title"
      className="flex flex-col items-center gap-3 rounded-2xl border border-dashed px-6 py-12 text-center"
    >
      <Icon aria-hidden className="size-10 text-primary" />
      <h2 id="section-title" className="text-lg font-medium">
        {title}
      </h2>
      <p className="font-medium text-primary">{t("title")}</p>
      <p className="max-w-sm text-muted-foreground">{body}</p>
    </section>
  );
}
