import type { LucideIcon } from "lucide-react";
import { useTranslations } from "next-intl";

import { EmptyState } from "@/components/ui/empty-state";
import { StatusPill } from "@/components/ui/status-pill";

/**
 * Placeholder for workspace sections that later milestones build. It says what
 * will appear here (design-guidelines §10), never only "coming soon".
 */
export function SectionPlaceholder({
  icon,
  title,
  body,
}: {
  icon: LucideIcon;
  title: string;
  body: string;
}) {
  const t = useTranslations("trip.placeholder");
  return (
    <section aria-labelledby="section-title">
      <EmptyState icon={icon} title={title} titleId="section-title">
        <StatusPill tone="primary" className="mx-auto mb-3">
          {t("title")}
        </StatusPill>
        <p>{body}</p>
      </EmptyState>
    </section>
  );
}
