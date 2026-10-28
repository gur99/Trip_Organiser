import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { getLocale, getTranslations } from "next-intl/server";

import {
  EQUIPMENT_FILTERS,
  type EquipmentFilter,
} from "@/domain/group-progress";
import { EQUIPMENT_TABS, type EquipmentTab } from "@/domain/equipment-tabs";
import { EquipmentTabs } from "@/features/group-equipment/components/equipment-tabs";
import { getEquipment, getTemplates } from "@/features/group-equipment/queries";
import { getParticipants } from "@/features/membership/queries";
import { getPersonalItems } from "@/features/personal-equipment/queries";
import { getTripForMember } from "@/features/trips/queries";
import { getCurrentProfile } from "@/lib/auth/session";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("equipment");
  return { title: t("title") };
}

const isFilter = (value: unknown): value is EquipmentFilter =>
  EQUIPMENT_FILTERS.includes(value as EquipmentFilter);
const isTab = (value: unknown): value is EquipmentTab =>
  EQUIPMENT_TABS.includes(value as EquipmentTab);

/**
 * The trip's equipment: the shared group list (M5, the default tab) and the caller's
 * private checklist (M6, the Mine tab, D54). Membership is guarded by the trip
 * layout; the database enforces every rule. The server render seeds the client
 * cache; the personal list is read with the caller's own session and holds only
 * their items (D16).
 */
export default async function TripEquipmentPage({
  params,
  searchParams,
}: PageProps<"/trips/[tripId]/equipment">) {
  const { tripId } = await params;
  const { filter, tab } = await searchParams;
  const [trip, profile, locale] = await Promise.all([
    getTripForMember(tripId),
    getCurrentProfile(),
    getLocale(),
  ]);
  if (!trip || !profile) notFound();
  const [items, participants, templates, personalItems] = await Promise.all([
    getEquipment(trip.id),
    getParticipants(trip.id),
    getTemplates(),
    getPersonalItems(trip.id, profile.id),
  ]);

  return (
    <EquipmentTabs
      tripId={trip.id}
      myUserId={profile.id}
      locale={locale}
      initialTab={isTab(tab) ? tab : "group"}
      initialFilter={isFilter(filter) ? filter : "all"}
      initialItems={items}
      initialParticipants={participants}
      initialPersonalItems={personalItems}
      templates={templates}
    />
  );
}
