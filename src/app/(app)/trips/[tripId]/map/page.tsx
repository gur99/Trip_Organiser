import { Map as MapIcon } from "lucide-react";
import { getTranslations } from "next-intl/server";

import { SectionPlaceholder } from "@/features/trips/components/section-placeholder";

/** Placeholder until a later milestone (membership is guarded by the trip layout). */
export default async function TripMapPage() {
  const t = await getTranslations("trip");
  return (
    <SectionPlaceholder
      icon={MapIcon}
      title={t("sections.map")}
      body={t("placeholder.map")}
    />
  );
}
