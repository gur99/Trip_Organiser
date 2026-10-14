import { ListChecks } from "lucide-react";
import { getTranslations } from "next-intl/server";

import { SectionPlaceholder } from "@/features/trips/components/section-placeholder";

/** Placeholder until a later milestone (membership is guarded by the trip layout). */
export default async function TripTasksPage() {
  const t = await getTranslations("trip");
  return (
    <SectionPlaceholder
      icon={ListChecks}
      title={t("sections.tasks")}
      body={t("placeholder.tasks")}
    />
  );
}
