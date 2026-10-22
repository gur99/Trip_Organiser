import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { getLocale, getTranslations } from "next-intl/server";

import {
  EQUIPMENT_FILTERS,
  type EquipmentFilter,
} from "@/domain/group-progress";
import { EquipmentView } from "@/features/group-equipment/components/equipment-view";
import { getEquipment, getTemplates } from "@/features/group-equipment/queries";
import { getParticipants } from "@/features/membership/queries";
import { getTripForMember } from "@/features/trips/queries";
import { getCurrentProfile } from "@/lib/auth/session";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("equipment");
  return { title: t("title") };
}

const isFilter = (value: unknown): value is EquipmentFilter =>
  EQUIPMENT_FILTERS.includes(value as EquipmentFilter);

/**
 * The trip's shared group equipment (M5). Membership is guarded by the trip layout;
 * the database enforces every rule. The server render seeds the client cache.
 * Personal equipment arrives with M6 on its own tab.
 */
export default async function TripEquipmentPage({
  params,
  searchParams,
}: PageProps<"/trips/[tripId]/equipment">) {
  const { tripId } = await params;
  const { filter } = await searchParams;
  const [trip, profile, locale] = await Promise.all([
    getTripForMember(tripId),
    getCurrentProfile(),
    getLocale(),
  ]);
  if (!trip || !profile) notFound();
  const [items, participants, templates] = await Promise.all([
    getEquipment(trip.id),
    getParticipants(trip.id),
    getTemplates(),
  ]);

  return (
    <EquipmentView
      tripId={trip.id}
      myUserId={profile.id}
      locale={locale}
      initialFilter={isFilter(filter) ? filter : "all"}
      initialItems={items}
      initialParticipants={participants}
      templates={templates}
    />
  );
}
