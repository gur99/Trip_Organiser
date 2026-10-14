import { ImagePlus, PencilLine, TriangleAlert } from "lucide-react";
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { getTranslations } from "next-intl/server";

import { FormAlert } from "@/components/forms/form-alert";
import { SectionCard } from "@/components/ui/card";
import { CoverManager } from "@/features/trips/components/cover-manager";
import { DeleteTripDialog } from "@/features/trips/components/delete-trip-dialog";
import { TripDetailsList } from "@/features/trips/components/trip-details-list";
import { TripForm } from "@/features/trips/components/trip-form";
import {
  getCoverUrls,
  getTripForMember,
  tripFormValues,
} from "@/features/trips/queries";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("trip.settings");
  return { title: t("title") };
}

/**
 * Owner: edit details, manage the cover, delete the trip. Editor: details are
 * read-only. The UI only reflects the rules; the database enforces them.
 */
export default async function TripSettingsPage({
  params,
}: PageProps<"/trips/[tripId]/settings">) {
  const trip = await getTripForMember((await params).tripId);
  if (!trip) notFound();
  const t = await getTranslations("trip.settings");
  const isOwner = trip.myRole === "owner";

  if (!isOwner) {
    return (
      <div className="flex max-w-2xl flex-col gap-6">
        <h2 className="sr-only">{t("title")}</h2>
        <SectionCard
          id="settings-details"
          title={t("detailsTitle")}
          icon={PencilLine}
          description={t("readOnly")}
        >
          <TripDetailsList trip={trip} />
        </SectionCard>
      </div>
    );
  }

  const coverUrl = (await getCoverUrls([trip], "cover"))[trip.id] ?? null;

  return (
    <div className="flex max-w-2xl flex-col gap-6">
      <h2 className="sr-only">{t("title")}</h2>
      {trip.deletionStarted ? (
        <FormAlert variant="warning" data-testid="deletion-pending">
          <p className="font-semibold">{t("deletionPendingTitle")}</p>
          <p>{t("deletionPendingBody")}</p>
        </FormAlert>
      ) : null}

      <SectionCard
        id="settings-details"
        title={t("detailsTitle")}
        icon={PencilLine}
      >
        <TripForm
          mode="edit"
          trip={{
            id: trip.id,
            version: trip.version,
            values: tripFormValues(trip),
          }}
        />
      </SectionCard>

      <SectionCard id="settings-cover" title={t("coverTitle")} icon={ImagePlus}>
        <CoverManager
          tripId={trip.id}
          tripName={trip.name}
          tripType={trip.tripType}
          coverUrl={coverUrl}
          disabled={trip.deletionStarted}
        />
      </SectionCard>

      <SectionCard
        id="settings-danger"
        title={t("dangerTitle")}
        icon={TriangleAlert}
        tone="danger"
        className="border-destructive/30 bg-destructive-tint shadow-none"
      >
        <p className="text-sm">{t("deleteIntro")}</p>
        <DeleteTripDialog
          tripId={trip.id}
          tripName={trip.name}
          otherParticipants={trip.participantCount - 1}
          triggerLabel={t("deleteButton")}
        />
      </SectionCard>
    </div>
  );
}
