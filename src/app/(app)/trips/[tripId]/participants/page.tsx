import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { getTranslations } from "next-intl/server";

import { ParticipantsView } from "@/features/membership/components/participants-view";
import {
  getActiveInvites,
  getParticipants,
} from "@/features/membership/queries";
import { getOwnPersonalItemCount } from "@/features/personal-equipment/queries";
import { getTripForMember } from "@/features/trips/queries";
import { getCurrentProfile } from "@/lib/auth/session";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("participants");
  return { title: t("title") };
}

/**
 * Who takes part, and (for the Owner) invitations and participant management.
 * Membership is guarded by the trip layout; the database enforces every action.
 */
export default async function TripParticipantsPage({
  params,
}: PageProps<"/trips/[tripId]/participants">) {
  const { tripId } = await params;
  const [trip, profile] = await Promise.all([
    getTripForMember(tripId),
    getCurrentProfile(),
  ]);
  if (!trip || !profile) notFound();
  const [participants, invites, ownPersonalItems] = await Promise.all([
    getParticipants(trip.id),
    trip.myRole === "owner" ? getActiveInvites(trip.id) : Promise.resolve([]),
    // Only the caller's own items, for their leave warning (D54).
    getOwnPersonalItemCount(trip.id, profile.id),
  ]);

  return (
    <ParticipantsView
      tripId={trip.id}
      myUserId={profile.id}
      initialParticipants={participants}
      initialInvites={invites}
      ownPersonalItems={ownPersonalItems}
    />
  );
}
