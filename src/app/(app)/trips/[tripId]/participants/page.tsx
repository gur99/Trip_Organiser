import { Users } from "lucide-react";
import { getTranslations } from "next-intl/server";

import { SectionPlaceholder } from "@/features/trips/components/section-placeholder";

/** Placeholder until a later milestone (membership is guarded by the trip layout). */
export default async function TripParticipantsPage() {
  const t = await getTranslations("trip");
  return (
    <SectionPlaceholder
      icon={Users}
      title={t("sections.participants")}
      body={t("placeholder.participants")}
    />
  );
}
